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
  return parts.some((part) => part.type === "text" && containsWalletSecret(part.text ?? ""));
}
