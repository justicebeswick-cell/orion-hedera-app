// AI Studio chats, saved in this browser only.
import type { UIMessage } from "ai";
import type { StudioModelId } from "./studio-models";

export type Thread = { id: string; title: string; updatedAt: number; messages: UIMessage[]; agentId?: string | undefined; modelId?: StudioModelId | undefined };
const KEY = "aurion.studio.threads";
const IMG = "aurion.studio.images";

export function readThreads(): Thread[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; }
}
export const getThread = (id: string) => readThreads().find((t) => t.id === id) ?? null;

export function saveThread(id: string, messages: UIMessage[], agentId?: string, modelId?: StudioModelId) {
  const all = readThreads();
  const firstText = messages.find((m) => m.role === "user")?.parts.find((p) => p.type === "text") as { text?: string } | undefined;
  const title = (firstText?.text ?? "New chat").slice(0, 60);
  // Attached files are too big for browser storage: keep their names, drop their contents.
  // Generated image data URLs live in aurion.studio.images by imageId, so strip them from the thread copy.
  const slim = messages.map((m) => ({
    ...m,
    parts: m.parts.map((p) => {
      if (p.type === "file") return { type: "text" as const, text: `📎 ${(p as { filename?: string }).filename ?? "Attachment"} (not saved)` };
      if (p.type === "text" && p.text.startsWith("Attached file \"")) return { ...p, text: `📎 ${p.text.slice(15, p.text.indexOf("\":"))} (not saved)` };
      const rec = p as Record<string, unknown>;
      if ((rec["toolName"] === "generate_image" || rec["type"] === "tool-generate_image") && rec["output"] && typeof rec["output"] === "object") {
        const out = { ...(rec["output"] as Record<string, unknown>) };
        delete out["imageUrl"];
        return { ...rec, output: out };
      }
      return p;
    }),
  }));
  const prev = all.find((x) => x.id === id);
  const t: Thread = { id, title, updatedAt: Date.now(), messages: slim as UIMessage[], agentId, modelId: modelId ?? prev?.modelId };
  const next = [t, ...all.filter((x) => x.id !== id)].slice(0, 50);
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage full: keep chatting, skip saving */ }
}
export function deleteThread(id: string) {
  localStorage.setItem(KEY, JSON.stringify(readThreads().filter((t) => t.id !== id)));
}

export type SavedImage = { id: string; prompt: string; url: string; at: number; threadId?: string };
export function readImages(): SavedImage[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(IMG) ?? "[]"); } catch { return []; }
}
export function saveImage(img: SavedImage) {
  let list = [img, ...readImages().filter((x) => x.id !== img.id)].slice(0, 12);
  // Images are large; drop the oldest until it fits.
  while (list.length) {
    try { localStorage.setItem(IMG, JSON.stringify(list)); return; } catch { list = list.slice(0, -1); }
  }
}

/** Restores saved image data URLs onto inline generate_image tool outputs when reloading a chat. */
export function hydrateThreadImages(messages: UIMessage[]): UIMessage[] {
  const byId = new Map(readImages().map((img) => [img.id, img.url]));
  if (!byId.size) return messages;
  return messages.map((m) => ({
    ...m,
    parts: m.parts.map((p) => {
      const rec = p as Record<string, unknown>;
      if ((rec["toolName"] === "generate_image" || rec["type"] === "tool-generate_image") && rec["output"] && typeof rec["output"] === "object") {
        const out = rec["output"] as Record<string, unknown>;
        const id = typeof out["imageId"] === "string" ? out["imageId"] : "";
        const saved = id ? byId.get(id) : undefined;
        if (saved && !out["imageUrl"]) return { ...rec, output: { ...out, imageUrl: saved } } as typeof p;
      }
      return p;
    }),
  }));
}

export function clearStudio() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(IMG);
}
