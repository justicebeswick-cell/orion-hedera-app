// Turns files attached in AI Studio into message parts the AI can read.
// Images go to the model as-is; PDFs are not supported yet; text-like files (code, CSV, JSON, notes) are read as text.
import type { FileUIPart } from "ai";

export const STUDIO_FILE_ACCEPT = "image/*,text/*,application/json,.txt,.md,.csv,.json";
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|jsonl|xml|html?|css|js|jsx|ts|tsx|py|rb|go|rs|java|kt|swift|c|h|cpp|cs|php|sh|sql|ya?ml|toml|ini|env|log|sol|rtf)$/i;

export function kindOf(f: { mediaType?: string; filename?: string }): "image" | "pdf" | "text" | null {
  const t = f.mediaType ?? "";
  if (t === "application/pdf" || /\.pdf$/i.test(f.filename ?? "")) return null;
  if (t.startsWith("image/")) return "image";
  if (t.startsWith("text/") || /json|xml|javascript|csv|yaml|sql/.test(t) || TEXT_EXT.test(f.filename ?? "")) return "text";
  return null;
}

function dataUrlToText(url: string) {
  const b64 = url.split(",")[1] ?? "";
  const bin = atob(b64);
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export type StudioPart = { type: "text"; text: string } | FileUIPart;

const MAX_IMAGE_DIM = 1600;
const COMPRESS_THRESHOLD_CHARS = 600_000;

export async function compressImageDataUrl(url: string, mediaType: string): Promise<{ url: string; mediaType: string }> {
  if (typeof window === "undefined" || !mediaType.startsWith("image/") || url.length < COMPRESS_THRESHOLD_CHARS) {
    return { url, mediaType };
  }
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("decode failed"));
      el.src = url;
    });
    const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return { url, mediaType };
    ctx.drawImage(img, 0, 0, w, h);
    const outType = mediaType === "image/png" ? "image/png" : "image/jpeg";
    const compressed = canvas.toDataURL(outType, outType === "image/jpeg" ? 0.88 : undefined);
    if (compressed.startsWith("data:image/") && compressed.length < url.length) {
      return { url: compressed, mediaType: outType };
    }
    return { url, mediaType };
  } catch {
    return { url, mediaType };
  }
}

/** Returns parts to send, plus names of files that could not be read. */
export function prepareFiles(files: FileUIPart[]): { parts: StudioPart[]; skipped: string[] } {
  const parts: StudioPart[] = [];
  const skipped: string[] = [];
  for (const f of files) {
    const name = f.filename || "file";
    const k = kindOf(f);
    if (!k || !f.url?.startsWith("data:")) { skipped.push(name); continue; }
    if (k === "text") {
      parts.push({ type: "text", text: `Attached file "${name}":\n\`\`\`\n${dataUrlToText(f.url).slice(0, 200_000)}\n\`\`\`` });
    } else {
      parts.push({ type: "file", mediaType: k === "pdf" ? "application/pdf" : f.mediaType, filename: name, url: f.url });
    }
  }
  return { parts, skipped };
}

/** Same as prepareFiles, but resizes large camera photos so uploads stay fast and reliable. */
export async function prepareFilesAsync(files: FileUIPart[]): Promise<{ parts: StudioPart[]; skipped: string[] }> {
  const { parts, skipped } = prepareFiles(files);
  const out: StudioPart[] = [];
  for (const p of parts) {
    if (p.type === "file" && p.mediaType?.startsWith("image/") && p.url?.startsWith("data:")) {
      const c = await compressImageDataUrl(p.url, p.mediaType);
      out.push({ ...p, url: c.url, mediaType: c.mediaType });
    } else {
      out.push(p);
    }
  }
  return { parts: out, skipped };
}
