import { apiUrl } from "@/lib/api-base";
import { containsWalletSecret, partsContainWalletSecret, SECRET_WARNING } from "@/lib/studio-secrets";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, isToolUIPart, getToolName, type UIMessage } from "ai";
import { useEffect, useMemo, useState, useRef } from "react";
import { ArrowLeft, Camera, Copy, Check, ImagePlus, Download, Plus } from "lucide-react";
import { Shell, SignButton, AurionLogo } from "@/components/aurion";
import { Conversation, ConversationContent, ConversationEmptyState, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse, MessageActions, MessageAction } from "@/components/ai-elements/message";
import { PromptInput, PromptInputTextarea, PromptInputFooter, PromptInputSubmit, usePromptInputAttachments } from "@/components/ai-elements/prompt-input";
import { MAX_FILE_BYTES, STUDIO_FILE_ACCEPT, prepareFilesAsync } from "@/lib/studio-files";
import { hasPendingAttachments, takePendingAttachments } from "@/lib/studio-pending";
import { X, FileText } from "lucide-react";
import { Tool, ToolHeader, ToolContent, ToolInput, ToolOutput } from "@/components/ai-elements/tool";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { getThread, hydrateThreadImages, saveThread, readImages, saveImage, type SavedImage } from "@/lib/studio-threads";
import {
  DEFAULT_STUDIO_MODEL,
  getSavedStudioModel,
  getStudioModel,
  isStudioModelId,
  saveStudioModel,
  type StudioModelId,
} from "@/lib/studio-models";
import { ProviderMark, StudioModelPicker } from "@/components/studio-model-picker";
import { Button } from "@/components/ui/button";
import { GenerationCanvas, saveToPhone } from "@/components/generation-canvas";
import { readContacts } from "@/lib/contacts";
import { HASHSCAN } from "@/lib/hedera";
import { getAgent, agentStatus, agentHash, actionMessage, type Agent, type AgentStatus } from "@/lib/agents";
import { Bot, ShieldCheck, ShieldAlert } from "lucide-react";

export const Route = createFileRoute("/studio/$threadId")({
  validateSearch: (s: Record<string, unknown>) => ({
    q: typeof s["q"] === "string" ? (s["q"] as string) : undefined,
    agent: typeof s["agent"] === "string" ? (s["agent"] as string) : undefined,
    model: isStudioModelId(s["model"]) ? s["model"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Studio chat — Orion" },
      { name: "description", content: "Chat with Orion's AI about your Hedera wallet." },
      { property: "og:title", content: "Orion Studio chat" },
      { property: "og:description", content: "Ask, draft, write and create." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ThreadPage,
});

function ThreadPage() {
  const { threadId } = Route.useParams();
  const { agent: agentId, model: searchModel } = Route.useSearch();
  const nav = useNavigate();
  const [initial, setInitial] = useState<UIMessage[] | null>(null);
  const [agent, setAgent] = useState<Agent | null>(null);
  const [status, setStatus] = useState<AgentStatus>("unregistered");
  const [modelId, setModelId] = useState<StudioModelId>(searchModel ?? DEFAULT_STUDIO_MODEL);
  useEffect(() => {
    const t = getThread(threadId);
    setInitial(hydrateThreadImages(t?.messages ?? []));
    setModelId(searchModel ?? t?.modelId ?? getSavedStudioModel());
    const a = getAgent(agentId ?? t?.agentId ?? "");
    setAgent(a);
    if (a) agentStatus(a).then(setStatus);
  }, [threadId, agentId, searchModel]);

  const chooseModel = (id: StudioModelId) => {
    setModelId(id);
    saveStudioModel(id);
  };

  return (
    <Shell title="Studio" className="studio-screen studio-thread-screen">
      <div className="mb-3 flex items-center justify-between gap-2">
        <Link to="/studio" aria-label="All chats" className="studio-pill inline-flex size-8 items-center justify-center rounded-full text-foreground transition hover:opacity-90">
          <ArrowLeft className="size-4" />
        </Link>
        <StudioModelPicker value={modelId} onChange={chooseModel} compact />
        <button
          type="button"
          aria-label="New chat"
          onClick={() => nav({ to: "/studio/$threadId", params: { threadId: crypto.randomUUID() }, search: { q: undefined, agent: undefined, model: modelId } })}
          className="studio-pill inline-flex size-8 items-center justify-center rounded-full text-foreground transition hover:opacity-90"
        >
          <Plus className="size-4" />
        </button>
      </div>
      {agent && <AgentBadge agent={agent} status={status} />}
      {initial && <ChatWindow key={threadId} threadId={threadId} initial={initial} agent={agent} agentOk={status === "verified"} modelId={modelId} />}
    </Shell>
  );
}

const startersSent = new Set<string>();
const TOOL_TITLES: Record<string, string> = {
  get_wallet_overview: "Reading your wallet",
  get_recent_activity: "Reading your activity",
  draft_send: "Drafting a send",
  generate_image: "Creating image",
};

function AgentBadge({ agent, status }: { agent: Agent; status: AgentStatus }) {
  return (
    <div className="card-surface mb-3 flex items-center gap-3 p-3">
      <Bot className="text-signal" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{agent.name}</p>
        {status === "verified" && <a className="flex items-center gap-1 text-xs text-success" target="_blank" rel="noreferrer" href={`${HASHSCAN}/topic/${agent.topicId}`}><ShieldCheck size={12} /> Agent ID {agent.topicId} · verified on Hedera</a>}
        {status === "changed" && <p className="flex items-center gap-1 text-xs text-destructive"><ShieldAlert size={12} /> Settings changed since registration. Sends are blocked until you re-register.</p>}
        {status === "unregistered" && <p className="flex items-center gap-1 text-xs text-muted-foreground"><ShieldAlert size={12} /> No Agent ID yet. It can chat, but can't prepare sends.</p>}
      </div>
    </div>
  );
}

function ChatWindow({
  threadId,
  initial,
  agent,
  agentOk,
  modelId,
}: {
  threadId: string;
  initial: UIMessage[];
  agent: Agent | null;
  agentOk: boolean;
  modelId: StudioModelId;
}) {
  const { q } = Route.useSearch();
  const [account, setAccount] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [draft, setDraft] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [images, setImages] = useState<SavedImage[]>([]);
  const savedIdsRef = useRef<Set<string>>(new Set());
  const modelRef = useRef<StudioModelId>(modelId);
  modelRef.current = modelId;
  const activeModel = getStudioModel(modelId);
  useEffect(() => { setImages(readImages().filter((image) => image.threadId === threadId)); }, [threadId]);
  useEffect(() => setAccount(localStorage.getItem("aurion.account")), []);
  const transport = useMemo(() => new DefaultChatTransport({
    api: apiUrl("/api/studio"),
    body: () => ({
      conversationId: threadId,
      model: modelRef.current,
      accountId: localStorage.getItem("aurion.account"),
      contacts: readContacts().map(({ name, account }) => ({ name, account })),
      agent: agent ? { name: agent.name, instructions: agent.instructions, perms: { ...agent.perms, draftSends: agent.perms.draftSends && agentOk } } : undefined }),
  }), [threadId, agent, agentOk]);
  const { messages, sendMessage, status, stop } = useChat({
    id: threadId, messages: initial, transport,
    onError: (e) => {
      const m = e.message;
      setErr(m);
    },
  });
  const busy = status === "submitted" || status === "streaming";

  // Persist any inline generated/edited images to device storage so they appear in Studio history and survive reloads.
  useEffect(() => {
    let added = false;
    for (const m of messages) {
      for (const p of m.parts) {
        if (!isToolUIPart(p) || getToolName(p) !== "generate_image" || p.state !== "output-available") continue;
        const out = p.output as { ok?: boolean; imageId?: string; imageUrl?: string; prompt?: string } | undefined;
        if (out?.ok && out.imageId && out.imageUrl && !savedIdsRef.current.has(out.imageId)) {
          savedIdsRef.current.add(out.imageId);
          saveImage({ id: out.imageId, prompt: out.prompt ?? "Studio image", url: out.imageUrl, at: Date.now(), threadId });
          added = true;
        }
      }
    }
    if (added) setImages(readImages().filter((image) => image.threadId === threadId));
  }, [messages, threadId]);

  const inlineImageIds = useMemo(() => {
    const ids = new Set<string>();
    for (const m of messages) {
      for (const p of m.parts) {
        if (isToolUIPart(p) && getToolName(p) === "generate_image" && p.state === "output-available") {
          const id = (p.output as { imageId?: string } | undefined)?.imageId;
          if (id) ids.add(id);
        }
      }
    }
    return ids;
  }, [messages]);
  const savedById = useMemo(() => new Map(images.map((img) => [img.id, img])), [images]);
  const legacyImages = useMemo(() => images.filter((img) => !inlineImageIds.has(img.id)), [images, inlineImageIds]);

  useEffect(() => { if (messages.length && !busy) saveThread(threadId, messages, agent?.id, modelId); }, [messages, busy, threadId, agent, modelId]);
  useEffect(() => {
    if ((!q && !hasPendingAttachments(threadId)) || initial.length > 0 || startersSent.has(threadId)) return;
    if (containsWalletSecret(q ?? "") || initial.some((m) => partsContainWalletSecret(m.parts))) { setErr(SECRET_WARNING); return; }
    const t = setTimeout(() => {
      startersSent.add(threadId);
      const pendingFiles = takePendingAttachments(threadId);
      if (pendingFiles.length) {
        void prepareFilesAsync(pendingFiles).then(({ parts, skipped }) => {
          if (partsContainWalletSecret(parts)) { setErr(SECRET_WARNING); return; }
          if (skipped.length) { setErr("Some attachments are unsupported. Choose an image or text file."); return; }
          sendMessage({ role: "user", parts: [...parts, { type: "text", text: q || "Take a look at this." }] });
        });
      } else if (q) {
        sendMessage({ text: q });
      }
    }, 50);
    return () => clearTimeout(t);
  }, [q, initial.length, sendMessage, threadId]);

  return (
    <div className="studio-chat flex min-h-0 flex-1 flex-col">
      <Conversation className="flex-1">
        <ConversationContent>
          {messages.length === 0 && legacyImages.length === 0 && (
            <ConversationEmptyState
              icon={<AurionLogo className="h-16 w-16" sizes="64px" />}
              title={`Chat with ${activeModel.name}`}
              description={account ? "Ask anything, snap or attach a photo to edit, create images, or check your Hedera wallet." : "Ask anything, create images, or snap a photo and tell the chat how to edit it."}
            />
          )}
          {messages.map((m) => (
            <Message key={m.id} from={m.role} className="studio-message">
              <MessageContent className={m.role === "user" ? "rounded-3xl bg-primary px-4 py-2.5 text-primary-foreground" : "bg-transparent px-0"}>
                {m.parts.map((p, i) => {
                  if (p.type === "text" && m.role === "user" && p.text.startsWith('Attached file "')) return <p key={i} className="mb-2 flex items-center gap-2 text-sm"><FileText className="size-4" />{p.text.slice(15, p.text.indexOf('":'))}</p>;
                  if (p.type === "text") return m.role === "assistant" ? <MessageResponse key={i}>{p.text}</MessageResponse> : <p key={i} className="whitespace-pre-wrap">{p.text}</p>;
                  if (p.type === "file") return p.mediaType?.startsWith("image/") ? <img key={i} src={p.url} alt={p.filename ?? "Attachment"} className="mb-2 max-h-56 rounded-xl" /> : <p key={i} className="mb-2 flex items-center gap-2 text-sm"><FileText className="size-4" />{p.filename ?? "Attachment"}</p>;
                  if (p.type === "reasoning") return p.text ? <details key={i} className="mb-2 rounded-xl border border-border/50 px-3 py-2 text-xs text-muted-foreground"><summary className="cursor-pointer font-medium">Reasoning</summary><p className="mt-1.5 whitespace-pre-wrap leading-relaxed">{p.text}</p></details> : null;
                  if (isToolUIPart(p)) {
                    const name = getToolName(p);
                    const out = p.state === "output-available" ? (p.output as any) : null;
                    if (name === "generate_image") {
                      const inp = (p.input ?? {}) as { prompt?: string; mode?: string };
                      const isEdit = inp.mode === "edit" || out?.mode === "edit";
                      if (p.state === "output-error") {
                        return <p key={i} className="my-2 text-sm text-destructive">{p.errorText || "Could not generate image."}</p>;
                      }
                      if (p.state !== "output-available") {
                        return (
                          <div key={i} className="my-2 max-w-sm">
                            <GenerationCanvas
                              src={null}
                              final={false}
                              busy={true}
                              alt={inp.prompt ?? "Generating image"}
                              label={isEdit ? "Editing photo…" : "Creating image…"}
                            />
                          </div>
                        );
                      }
                      if (!out?.ok) {
                        return <p key={i} className="my-2 text-sm text-destructive">{out?.error ?? "Could not generate image."}</p>;
                      }
                      const src = (typeof out.imageUrl === "string" && out.imageUrl) || (out.imageId ? savedById.get(out.imageId)?.url : undefined);
                      if (!src) {
                        return <p key={i} className="my-2 text-xs text-muted-foreground">Generated image is no longer in device storage.</p>;
                      }
                      const promptText = String(out.prompt ?? inp.prompt ?? "Studio image");
                      return (
                        <div key={i} className="my-2 max-w-md overflow-hidden rounded-2xl border border-border/50 bg-card/40">
                          <img src={src} alt={promptText} className="max-h-[420px] w-full object-contain" />
                          <div className="flex items-center justify-between gap-2 px-3 py-2">
                            <span className="truncate text-xs text-muted-foreground">{isEdit ? "Edited photo" : "Created image"}</span>
                            <button
                              type="button"
                              onClick={() => saveToPhone(src, promptText)}
                              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-foreground transition hover:bg-foreground/10"
                            >
                              <Download className="size-3.5" /> Save
                            </button>
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div key={i}>
                        <Tool defaultOpen={false}>
                          <ToolHeader type="dynamic-tool" toolName={name} state={p.state} title={TOOL_TITLES[name] ?? name} />
                          <ToolContent>
                            <ToolInput input={p.input} />
                            <ToolOutput output={p.output} errorText={p.errorText} />
                          </ToolContent>
                        </Tool>
                        {name === "draft_send" && out?.ok && <DraftCard draft={out} agent={agent} />}
                      </div>
                    );
                  }
                  return null;
                })}
              </MessageContent>
              {m.role === "assistant" && !busy && (
                <MessageActions>
                  <MessageAction
                    tooltip="Copy"
                    label="Copy"
                    onClick={() => {
                      navigator.clipboard.writeText(m.parts.filter((p) => p.type === "text").map((p) => (p as { text: string }).text).join("\n"));
                      setCopiedId(m.id);
                      setTimeout(() => setCopiedId((prev) => (prev === m.id ? null : prev)), 1500);
                    }}
                  >
                    {copiedId === m.id ? <Check className="size-3 text-success" /> : <Copy className="size-3" />}
                  </MessageAction>
                </MessageActions>
              )}
            </Message>
          ))}
          {legacyImages.map((image) => (
            <Message key={image.id} from="assistant">
              <MessageContent className="bg-transparent">
                <p className="mb-2 text-sm text-muted-foreground">{image.prompt}</p>
                <img src={image.url} alt={image.prompt} className="max-h-80 w-full rounded-2xl object-contain" />
                <MessageActions>
                  <MessageAction label="Save image" tooltip="Save to phone" onClick={() => saveToPhone(image.url, image.prompt)}>
                    <Download className="size-4" />
                  </MessageAction>
                </MessageActions>
              </MessageContent>
            </Message>
          ))}
          {status === "submitted" && (
            <div className="flex items-center gap-2.5 py-2">
              <ProviderMark provider={activeModel.provider} className="size-4 animate-pulse text-primary" />
              <Shimmer className="text-sm">{`${activeModel.shortName} is thinking…`}</Shimmer>
            </div>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>
      {err && <p role="alert" className="mb-2 text-sm text-destructive">{err}</p>}
      <PromptInput className="studio-composer-shell mt-3" accept={STUDIO_FILE_ACCEPT} multiple maxFileSize={MAX_FILE_BYTES}
        onError={(e) => setErr(e.code === "max_file_size" ? "That file is over 20 MB." : e.message)}
        onSubmit={async (msg) => {
          const t = msg.text?.trim() ?? "";
          if ((!t && !msg.files.length) || busy) throw new Error("Not ready to send");
          if (containsWalletSecret(t) || messages.some((m) => partsContainWalletSecret(m.parts))) { setErr(SECRET_WARNING); throw new Error("Secret blocked"); }
          const { parts, skipped } = await prepareFilesAsync(msg.files);
          if (partsContainWalletSecret(parts)) { setErr(SECRET_WARNING); throw new Error("Secret blocked"); }
          if (msg.files.length && !parts.length) { setErr(`Can't read ${skipped.join(", ")}. Try a photo or text file.`); return; }
          setErr(skipped.length ? `Skipped ${skipped.join(", ")} — try a photo or text file.` : "");
          await sendMessage({ role: "user", parts: [...parts, { type: "text", text: t || "Take a look at this." }] });
          setDraft("");
        }}>
        <AttachmentChips />
        <PromptInputTextarea value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Message to Orion" placeholder={`Ask ${activeModel.shortName} or attach a photo to edit…`} />
        <PromptInputFooter className="justify-between">
          <div className="flex items-center gap-1">
            <CameraButton />
            <AttachButton />
          </div>
          <PromptInputSubmit status={status} onStop={stop} />
        </PromptInputFooter>
      </PromptInput>
    </div>
  );
}

function DraftCard({ draft, agent }: { draft: { from: string; to: string; amount_hbar: number; memo: string; contact_name: string }; agent: Agent | null }) {
  return (
    <div className="card-surface mt-3 p-4">
      <p className="text-xs uppercase tracking-widest text-muted-foreground">Ready to sign</p>
      <p className="mt-1 text-2xl font-semibold tnum">{draft.amount_hbar} ℏ</p>
      <p className="mt-1 text-sm">To {draft.contact_name ? <b>{draft.contact_name} </b> : null}<span className="font-mono text-muted-foreground">{draft.to}</span></p>
      {draft.memo && <p className="mt-1 text-xs text-muted-foreground">Note: {draft.memo}</p>}
      <p className="mb-3 mt-2 text-xs text-muted-foreground">Check the account before you sign. Hedera sends can't be undone.</p>
      <SignButton
        accountId={draft.from}
        verb={`Send ${draft.amount_hbar} ℏ`}
        review={{
          action: "Send HBAR",
          amount: `${draft.amount_hbar} ℏ`,
          amountHbar: draft.amount_hbar,
          recipient: draft.to,
          feeHbar: 0.0001,
          note: draft.memo || undefined,
        }}
        run={async (pass) => {
        const [{ checkSend, audit }, { sendHbar }] = await Promise.all([import("@/lib/guard"), import("@/lib/signer")]);
        let hash = "";
        if (agent) {
          // Re-check the agent's Hedera-registered limits right before signing.
          if ((await agentStatus(agent)) !== "verified") throw new Error("Agent ID check: settings don't match the Hedera registration. Re-register the agent.");
          if (draft.amount_hbar > agent.perms.maxPerSend) throw new Error(`Agent limit: ${agent.name} may send at most ${agent.perms.maxPerSend} ℏ`);
          if (agent.perms.contactsOnly && !readContacts().some((c) => c.account === draft.to)) throw new Error(`Agent limit: ${agent.name} may only pay saved contacts`);
          hash = await agentHash(agent);
        }
        const block = await checkSend(draft.from, draft.to, draft.amount_hbar);
        const detail = `${draft.from} → ${draft.to} ${draft.amount_hbar} ℏ`;
        if (block) { audit({ action: "blocked", detail: `${detail} · ${block}`, ok: false }); throw new Error(block); }
        try {
          const txId = await sendHbar(draft.from, draft.to, draft.amount_hbar, draft.memo, pass);
          audit({ action: "send", detail: `${detail} · via ${agent ? agent.name : "Studio"}`, ok: true, txId });
          if (agent?.topicId) {
            const { postAgentMessage } = await import("@/lib/signer");
            await postAgentMessage(draft.from, agent.topicId, actionMessage("send", { to: draft.to, amount_hbar: draft.amount_hbar, tx: txId }, hash), pass)
              .catch((e) => audit({ action: "agent log", detail: `${agent.name}: ${(e as Error).message}`, ok: false }));
          }
          return txId;
        } catch (e) { audit({ action: "send", detail: `${detail} · ${(e as Error).message}`, ok: false }); throw e; }
      }} done={(txId) => (
        <>
          <p className="font-semibold text-success">Sent on Hedera</p>
          <a className="mt-1 block break-all text-xs text-signal" target="_blank" rel="noreferrer" href={`${HASHSCAN}/transaction/${txId}`}>{txId}</a>
        </>
      )} />
    </div>
  );
}

function CameraButton() {
  const a = usePromptInputAttachments();
  const inputRef = useRef<HTMLInputElement | null>(null);
  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) a.add(e.target.files);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        aria-label="Take a photo"
        className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs text-muted-foreground transition hover:bg-foreground/5 hover:text-foreground"
      >
        <Camera className="size-4" /> Camera
      </button>
    </>
  );
}

function AttachButton() {
  const a = usePromptInputAttachments();
  return (
    <button
      type="button"
      onClick={() => a.openFileDialog()}
      aria-label="Attach photo or file"
      className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs text-muted-foreground transition hover:bg-foreground/5 hover:text-foreground"
    >
      <ImagePlus className="size-4" /> Photo
    </button>
  );
}

function AttachmentChips() {
  const a = usePromptInputAttachments();
  if (!a.files.length) return null;
  return (
    <div className="flex w-full flex-wrap gap-2 px-3 pt-3">
      {a.files.map((f) => (
        <span key={f.id} className="flex max-w-[12rem] items-center gap-2 rounded-xl bg-muted px-2 py-1 text-xs">
          {f.mediaType?.startsWith("image/") ? <img src={f.url} alt="" className="h-8 w-8 rounded-lg object-cover" /> : <FileText className="size-4 shrink-0" />}
          <span className="truncate">{f.filename}</span>
          <button type="button" aria-label={`Remove ${f.filename}`} onClick={() => a.remove(f.id)}><X className="size-3" /></button>
        </span>
      ))}
    </div>
  );
}
