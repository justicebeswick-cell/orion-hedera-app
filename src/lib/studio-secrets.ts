import { wordlist } from "@scure/bip39/wordlists/english";
const recoveryWords = new Set(wordlist);
export const SECRET_WARNING = "For your security, do not send recovery phrases or private keys to AI. Remove the secret before sending; it has not been submitted.";

/** Conservative detection includes phrases embedded in prose and punctuation. */
export function containsWalletSecret(text: string): boolean {
  // Raw keys use 64 hex characters; Hedera DER-encoded keys are longer (often 302e/3030...).
  if (/(?:^|[^a-f0-9])(?:0x)?[a-f0-9]{64,}(?=$|[^a-f0-9])/i.test(text)) return true;
  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  let run = 0;
  for (const word of words) {
    run = recoveryWords.has(word) ? run + 1 : 0;
    if (run >= 12) return true;
  }
  return false;
}
export function partsContainWalletSecret(parts: readonly { type: string; text?: string }[]): boolean {
  const texts = parts.filter((part) => part.type === "text").map((part) => part.text ?? "");
  return texts.some(containsWalletSecret) || containsWalletSecret(texts.join(" ")) || containsWalletSecret(texts.join(""));
}

/** Scan the complete payload, including text data attachments; never fetch attachment URLs. */
export function payloadContainsWalletSecret(value: unknown): boolean {
  const texts: string[] = [];
  const walk = (node: unknown) => {
    if (typeof node === "string") {
      if (node.startsWith("data:")) {
        const match = /^data:(text\/[^;,]+|application\/json)(;base64)?,(.*)$/s.exec(node);
        if (match) { try { texts.push(match[2] ? atob(match[3] ?? "") : decodeURIComponent(match[3] ?? "")); } catch { texts.push(SECRET_WARNING); } }
      } else texts.push(node);
    } else if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === "object") {
      const part = node as Record<string, unknown>;
      // IDs, roles and file metadata are separators, not conversation text.
      for (const [key, item] of Object.entries(part)) if (!["id", "role", "type", "mediaType", "filename"].includes(key)) walk(item);
    }
  };
  walk(value);
  return texts.some(containsWalletSecret) || containsWalletSecret(texts.join(" ")) || containsWalletSecret(texts.join(""));
}
