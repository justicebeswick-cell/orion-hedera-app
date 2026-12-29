import { ACCOUNT_RE } from "./hedera";
import { hip15Checksum } from "./hip15";

export const EVM_RE = /^0x[0-9a-f]{40}$/i;
export function isHbarRecipient(value: string): boolean {
  return ACCOUNT_RE.test(value.trim()) || EVM_RE.test(value.trim());
}
/** Long-zero addresses identify existing numbered accounts, not new wallet keys. */
export function isNewWalletAlias(value: string): boolean {
  return EVM_RE.test(value) && !/^0x0{24}/i.test(value);
}

const ACCOUNT_WITH_CHECKSUM = /\b(0\.0\.\d+)(?:-([a-z]{5}))?\b/i;

/** Parse a Hedera account from QR text. Invalid HIP-15 checksums are rejected. */
export function parseQrRecipient(text: string, allowEvm = false): string | null {
  if (allowEvm) {
    const alias = text.match(/\b0x[0-9a-f]{40}\b/i)?.[0];
    if (alias) return alias;
  }
  const match = text.match(ACCOUNT_WITH_CHECKSUM);
  if (!match) return null;
  const account = match[1]!;
  const given = match[2]?.toLowerCase();
  if (given && given !== hip15Checksum(account)) return null;
  return account;
}
