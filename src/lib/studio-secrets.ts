import { wordlist } from "@scure/bip39/wordlists/english";
const recoveryWords = new Set(wordlist);
export const SECRET_WARNING = "For your security, do not send recovery phrases or private keys to AI. Remove the secret before sending; it has not been submitted.";

/** Long hexadecimal pieces that could be part of a key. Exactly 40 characters is a public EVM address, and digits alone are amounts or timestamps. */
function keyFragmentLength(text: string): number {
  let total = 0;
  for (const match of text.matchAll(/(?:0x)?([a-f0-9]{16,})/gi)) {
    const piece = match[1] ?? "";
    if (piece.length !== 40 && /[a-f]/i.test(piece)) total += piece.length;
  }
  return total;
}

/** Conservative detection includes phrases embedded in prose and punctuation, and secrets split into labelled pieces. */
export function containsWalletSecret(text: string): boolean {
  // Raw keys use 64 hex characters; Hedera DER-encoded keys are longer (often 302e/3030...).
  if (/(?:^|[^a-f0-9])(?:0x)?[a-f0-9]{64,}(?=$|[^a-f0-9])/i.test(text)) return true;
  // Pieces such as "Key part A: … Key part B: …" add up to a whole key.
  if (keyFragmentLength(text) >= 64) return true;
  const words = (text.toLowerCase().match(/[a-z]+/g) ?? []).filter((word) => word.length > 1);
  // Twelve recovery words within any sixteen words, so labels between the pieces do not hide a phrase.
  const flags = words.map((word) => recoveryWords.has(word));
  let inWindow = 0;
  for (let index = 0; index < flags.length; index += 1) {
    if (flags[index]) inWindow += 1;
    if (index >= 16 && flags[index - 16]) inWindow -= 1;
    if (inWindow >= 12) return true;
  }
  return false;
}
export function partsContainWalletSecret(parts: readonly { type: string; text?: string }[]): boolean {
  const texts = parts.filter((part) => part.type === "text").map((part) => part.text ?? "");
  return texts.some(containsWalletSecret) || containsWalletSecret(texts.join(" ")) || containsWalletSecret(texts.join(""));
}

const NOT_CONVERSATION = new Set(["id", "role", "type", "mediaType", "filename", "toolCallId", "providerMetadata", "callProviderMetadata"]);

/** Scan the complete payload, including text data attachments; never fetch attachment URLs. */
export function payloadContainsWalletSecret(value: unknown): boolean {
  const texts: string[] = [];
  // What the person typed is also read on its own, so replies in between cannot separate the pieces of a secret.
  const typed: string[] = [];
  let blocked = false;
  const walk = (node: unknown, fromUser: boolean) => {
    if (typeof node === "string") {
      let text: string | null = node;
      if (node.startsWith("data:")) {
        const match = /^data:(text\/[^;,]+|application\/json)(;base64)?,(.*)$/s.exec(node);
        text = null;
        // An attachment that cannot be read is refused rather than forwarded unchecked.
        if (match) { try { text = match[2] ? atob(match[3] ?? "") : decodeURIComponent(match[3] ?? ""); } catch { blocked = true; } }
      }
      if (text !== null) { texts.push(text); if (fromUser) typed.push(text); }
    } else if (Array.isArray(node)) node.forEach((item) => walk(item, fromUser));
    else if (node && typeof node === "object") {
      const part = node as Record<string, unknown>;
      const user = fromUser || part["role"] === "user";
      // IDs, roles and file metadata are separators, not conversation text.
      for (const [key, item] of Object.entries(part)) if (!NOT_CONVERSATION.has(key)) walk(item, user);
    }
  };
  walk(value, false);
  if (blocked) return true;
  return texts.some(containsWalletSecret) || containsWalletSecret(texts.join(" ")) || containsWalletSecret(texts.join("")) || containsWalletSecret(typed.join(" ")) || containsWalletSecret(typed.join(""));
}
