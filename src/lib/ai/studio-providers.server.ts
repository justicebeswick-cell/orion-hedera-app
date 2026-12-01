import {
  GatewayError,
  streamChatCompletion,
  streamMessage,
  streamResponse,
} from "@lovable.dev/ai-gateway";
import type { UIMessage, UIMessageStreamWriter } from "ai";
import type { StudioModelId } from "@/lib/studio-models";

export type ToolDef = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
};

export type SplitToolResult = { __studioSplit: true; ui: unknown; model: unknown };
export type ToolRunner = (name: string, args: Record<string, unknown>) => Promise<unknown | SplitToolResult>;

function isSplitToolResult(value: unknown): value is SplitToolResult {
  return Boolean(value && typeof value === "object" && "__studioSplit" in value && (value as SplitToolResult).__studioSplit === true);
}

export type RunParams = {
  model: StudioModelId;
  system: string;
  messages: UIMessage[];
  tools: ToolDef[];
  runTool: ToolRunner;
  writer: UIMessageStreamWriter;
  signal: AbortSignal;
};

type SimpleMsg = { role: "user" | "assistant"; text: string; images: { mediaType: string; url: string }[] };

const MAX_STEPS = 8;

function extractHistory(messages: UIMessage[]): SimpleMsg[] {
  const out: SimpleMsg[] = [];
  for (const m of messages) {
    if (m.role !== "user" && m.role !== "assistant") continue;
    const texts: string[] = [];
    const images: { mediaType: string; url: string }[] = [];
    for (const p of m.parts ?? []) {
      if (p.type === "text" && p.text) texts.push(p.text);
      else if (p.type === "file" && p.mediaType?.startsWith("image/") && p.url) {
        images.push({ mediaType: p.mediaType, url: p.url });
      }
    }
    const text = texts.join("\n").trim();
    if (text || images.length) out.push({ role: m.role, text, images });
  }
  return out;
}

function safeJsonParse(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

async function executeAndEmitTool(
  writer: UIMessageStreamWriter,
  runTool: ToolRunner,
  callId: string,
  name: string,
  input: Record<string, unknown>,
): Promise<string> {
  writer.write({ type: "tool-input-available", toolCallId: callId, toolName: name, input, dynamic: true });
  try {
    const output = await runTool(name, input);
    if (isSplitToolResult(output)) {
      writer.write({ type: "tool-output-available", toolCallId: callId, output: output.ui, dynamic: true });
      return JSON.stringify(output.model);
    }
    writer.write({ type: "tool-output-available", toolCallId: callId, output, dynamic: true });
    return JSON.stringify(output);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Tool error";
    writer.write({ type: "tool-output-error", toolCallId: callId, errorText: msg, dynamic: true });
    return JSON.stringify({ error: msg });
  }
}

async function runOpenAIResponses(p: RunParams & { model: "openai/gpt-6.2-sol" | "openai/gpt-6.2-astra" }) {
  const history = extractHistory(p.messages);
  const input: unknown[] = history.map((m) =>
    m.role === "assistant"
      ? { role: "assistant", content: [{ type: "output_text", text: m.text || " " }] }
      : m.images.length
        ? {
            role: "user",
            content: [
              ...(m.text ? [{ type: "input_text", text: m.text }] : []),
              ...m.images.map((img) => ({ type: "input_image", image_url: img.url, detail: "auto" })),
            ],
          }
        : { role: "user", content: m.text },
  );

  const tools = p.tools.map((t) => ({
    type: "function" as const,
    name: t.name,
    description: t.description,
    parameters: t.parameters,
    strict: false,
  }));

  for (let step = 0; step < MAX_STEPS; step++) {
    const stream = await streamResponse(
      {
        model: p.model,
        instructions: p.system,
        input: input as never,
        ...(tools.length ? { tools: tools as never } : {}),
        reasoning: { effort: p.model === "openai/gpt-6.2-astra" ? "high" : "medium", summary: "auto" },
      },
      { signal: p.signal },
    );

    let textId = "";
    let reasonId = "";
    const calls = new Map<string, { callId: string; name: string; args: string }>();

    for await (const ev of stream) {
      const e = ev as Record<string, unknown>;
      const type = String(e["type"] ?? "");
      if (type === "response.output_text.delta" && typeof e["delta"] === "string") {
        if (!textId) { textId = crypto.randomUUID(); p.writer.write({ type: "text-start", id: textId }); }
        p.writer.write({ type: "text-delta", id: textId, delta: e["delta"] });
      } else if (type === "response.reasoning_summary_text.delta" && typeof e["delta"] === "string") {
        if (!reasonId) { reasonId = crypto.randomUUID(); p.writer.write({ type: "reasoning-start", id: reasonId }); }
        p.writer.write({ type: "reasoning-delta", id: reasonId, delta: e["delta"] });
      } else if (type === "response.output_item.added") {
        const item = e["item"] as Record<string, unknown> | undefined;
        if (item?.["type"] === "function_call" && typeof item["id"] === "string") {
          calls.set(item["id"], {
            callId: String(item["call_id"] ?? item["id"]),
            name: String(item["name"] ?? ""),
            args: typeof item["arguments"] === "string" ? item["arguments"] : "",
          });
        }
      } else if (type === "response.function_call_arguments.delta" && typeof e["item_id"] === "string") {
        const c = calls.get(e["item_id"]);
        if (c && typeof e["delta"] === "string") c.args += e["delta"];
      } else if (type === "response.function_call_arguments.done" && typeof e["item_id"] === "string") {
        const c = calls.get(e["item_id"]);
        if (c && typeof e["arguments"] === "string") c.args = e["arguments"];
      }
    }

    if (reasonId) p.writer.write({ type: "reasoning-end", id: reasonId });
    if (textId) p.writer.write({ type: "text-end", id: textId });
    if (!calls.size) break;

    for (const c of calls.values()) {
      input.push({ type: "function_call", call_id: c.callId, name: c.name, arguments: c.args || "{}" });
      const output = await executeAndEmitTool(p.writer, p.runTool, c.callId, c.name, safeJsonParse(c.args));
      input.push({ type: "function_call_output", call_id: c.callId, output });
    }
  }
}

async function runAnthropicMessages(p: RunParams & { model: "anthropic/claude-opus-5-5" | "anthropic/claude-sonnet-5-5" }) {
  const history = extractHistory(p.messages);
  const messages: unknown[] = history.map((m) => {
    if (m.role === "assistant") return { role: "assistant", content: m.text || " " };
    if (!m.images.length) return { role: "user", content: m.text };
    const blocks: unknown[] = [];
    for (const img of m.images) {
      const match = /^data:([^;]+);base64,(.+)$/.exec(img.url);
      if (match?.[1] && match[2]) {
        blocks.push({ type: "image", source: { type: "base64", media_type: match[1], data: match[2] } });
      } else {
        blocks.push({ type: "image", source: { type: "url", url: img.url } });
      }
    }
    if (m.text) blocks.push({ type: "text", text: m.text });
    return { role: "user", content: blocks };
  });

  const tools = p.tools.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: t.parameters,
  }));

  for (let step = 0; step < MAX_STEPS; step++) {
    const stream = await streamMessage(
      {
        model: p.model,
        max_tokens: 16384,
        system: p.system,
        messages: messages as never,
        ...(tools.length ? { tools: tools as never } : {}),
      },
      { signal: p.signal },
    );

    let textId = "";
    let reasonId = "";
    let assistantText = "";
    const blocks = new Map<number, { type: string; id: string; name: string; json: string }>();

    for await (const ev of stream) {
      const e = ev as Record<string, unknown>;
      const type = String(e["type"] ?? "");
      if (type === "content_block_start") {
        const idx = Number(e["index"] ?? 0);
        const cb = e["content_block"] as Record<string, unknown> | undefined;
        if (cb?.["type"] === "tool_use") {
          blocks.set(idx, { type: "tool_use", id: String(cb["id"] ?? crypto.randomUUID()), name: String(cb["name"] ?? ""), json: "" });
        }
      } else if (type === "content_block_delta") {
        const idx = Number(e["index"] ?? 0);
        const delta = e["delta"] as Record<string, unknown> | undefined;
        if (delta?.["type"] === "text_delta" && typeof delta["text"] === "string") {
          if (!textId) { textId = crypto.randomUUID(); p.writer.write({ type: "text-start", id: textId }); }
          assistantText += delta["text"];
          p.writer.write({ type: "text-delta", id: textId, delta: delta["text"] });
        } else if (delta?.["type"] === "thinking_delta" && typeof delta["thinking"] === "string") {
          if (!reasonId) { reasonId = crypto.randomUUID(); p.writer.write({ type: "reasoning-start", id: reasonId }); }
          p.writer.write({ type: "reasoning-delta", id: reasonId, delta: delta["thinking"] });
        } else if (delta?.["type"] === "input_json_delta" && typeof delta["partial_json"] === "string") {
          const b = blocks.get(idx);
          if (b) b.json += delta["partial_json"];
        }
      }
    }

    if (reasonId) p.writer.write({ type: "reasoning-end", id: reasonId });
    if (textId) p.writer.write({ type: "text-end", id: textId });
    const toolUses = [...blocks.values()].filter((b) => b.type === "tool_use");
    if (!toolUses.length) break;

    messages.push({
      role: "assistant",
      content: [
        ...(assistantText ? [{ type: "text", text: assistantText }] : []),
        ...toolUses.map((t) => ({ type: "tool_use", id: t.id, name: t.name, input: safeJsonParse(t.json) })),
      ],
    });
    const results: unknown[] = [];
    for (const t of toolUses) {
      const output = await executeAndEmitTool(p.writer, p.runTool, t.id, t.name, safeJsonParse(t.json));
      results.push({ type: "tool_result", tool_use_id: t.id, content: output });
    }
    messages.push({ role: "user", content: results });
  }
}

async function runChatCompletionsLoop(
  p: RunParams,
  openStream: (messages: unknown[], tools: unknown[]) => AsyncIterable<Record<string, unknown>>,
) {
  const history = extractHistory(p.messages);
  const messages: unknown[] = [
    { role: "system", content: p.system },
    ...history.map((m) =>
      m.role === "assistant"
        ? { role: "assistant", content: m.text || " " }
        : m.images.length
          ? {
              role: "user",
              content: [
                ...(m.text ? [{ type: "text", text: m.text }] : []),
                ...m.images.map((img) => ({ type: "image_url", image_url: { url: img.url } })),
              ],
            }
          : { role: "user", content: m.text },
    ),
  ];

  const tools = p.tools.map((t) => ({
    type: "function",
    function: { name: t.name, description: t.description, parameters: t.parameters },
  }));

  for (let step = 0; step < MAX_STEPS; step++) {
    let textId = "";
    let assistantText = "";
    const calls = new Map<number, { id: string; name: string; args: string }>();

    for await (const chunk of openStream(messages, tools)) {
      const choices = chunk["choices"] as Array<Record<string, unknown>> | undefined;
      const delta = choices?.[0]?.["delta"] as Record<string, unknown> | undefined;
      if (!delta) continue;
      if (typeof delta["content"] === "string" && delta["content"]) {
        if (!textId) { textId = crypto.randomUUID(); p.writer.write({ type: "text-start", id: textId }); }
        assistantText += delta["content"];
        p.writer.write({ type: "text-delta", id: textId, delta: delta["content"] });
      }
      const tcs = delta["tool_calls"] as Array<Record<string, unknown>> | undefined;
      if (tcs) {
        for (const tc of tcs) {
          const idx = Number(tc["index"] ?? 0);
          const prev = calls.get(idx) ?? { id: "", name: "", args: "" };
          const fn = tc["function"] as Record<string, unknown> | undefined;
          if (typeof tc["id"] === "string" && tc["id"]) prev.id = tc["id"];
          if (typeof fn?.["name"] === "string" && fn["name"]) prev.name += fn["name"];
          if (typeof fn?.["arguments"] === "string" && fn["arguments"]) prev.args += fn["arguments"];
          calls.set(idx, prev);
        }
      }
    }

    if (textId) p.writer.write({ type: "text-end", id: textId });
    if (!calls.size) break;

    const ordered = [...calls.values()].map((c) => ({ ...c, id: c.id || crypto.randomUUID() }));
    messages.push({
      role: "assistant",
      content: assistantText || null,
      tool_calls: ordered.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: c.args || "{}" } })),
    });
    for (const c of ordered) {
      const output = await executeAndEmitTool(p.writer, p.runTool, c.id, c.name, safeJsonParse(c.args));
      messages.push({ role: "tool", tool_call_id: c.id, content: output });
    }
  }
}

async function* streamXaiGrok(messages: unknown[], tools: unknown[], apiKey: string, signal: AbortSignal) {
  const res = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "grok-4", messages, ...(tools.length ? { tools } : {}), stream: true }),
    signal,
  });
  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Grok request failed (${res.status})${detail ? `: ${detail.slice(0, 160)}` : ""}`);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    for (const line of buf.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const data = trimmed.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      try { yield JSON.parse(data) as Record<string, unknown>; } catch { /* ignore partial frame */ }
    }
    const lastNl = buf.lastIndexOf("\n");
    buf = lastNl >= 0 ? buf.slice(lastNl + 1) : buf;
  }
}

export async function runStudioModel(p: RunParams) {
  try {
    if (p.model === "openai/gpt-6.2-sol" || p.model === "openai/gpt-6.2-astra") {
      await runOpenAIResponses({ ...p, model: p.model });
      return;
    }
    if (p.model === "anthropic/claude-opus-5-5" || p.model === "anthropic/claude-sonnet-5-5") {
      await runAnthropicMessages({ ...p, model: p.model });
      return;
    }
    if (p.model === "google/gemini-4-carbon" || p.model === "google/gemini-4-neon") {
      const geminiModel = p.model;
      await runChatCompletionsLoop(p, async function* (messages, tools) {
        const stream = await streamChatCompletion(
          {
            model: geminiModel,
            messages: messages as never,
            ...(tools.length ? { tools: tools as never } : {}),
          },
          { signal: p.signal },
        );
        for await (const ev of stream) yield ev as unknown as Record<string, unknown>;
      });
      return;
    }
    if (p.model === "xai/grok-4") {
      const xaiKey = process.env["XAI_API_KEY"];
      if (!xaiKey) {
        const id = crypto.randomUUID();
        p.writer.write({ type: "text-start", id });
        p.writer.write({
          type: "text-delta",
          id,
          delta: "Grok 4 needs an xAI API key (`XAI_API_KEY`) configured in Project Settings → Secrets. Switch to **GPT-6.2**, **Claude 5.5**, or **Gemini 4** above to chat right away with no key needed.",
        });
        p.writer.write({ type: "text-end", id });
        return;
      }
      await runChatCompletionsLoop(p, (messages, tools) => streamXaiGrok(messages, tools, xaiKey, p.signal));
    }
  } catch (err) {
    if (err instanceof GatewayError) {
      throw new Error(err.message || "AI service could not complete this request.");
    }
    throw err;
  }
}