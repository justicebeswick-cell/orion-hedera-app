import { ACCOUNT_RE } from "./hedera";
import { hip15Checksum } from "./hip15";

export const EVM_RE = /^0x[0-9a-f]{40}$/i;
const TYPED_ACCOUNT = /^(0\.0\.\d{1,10})(?:-([a-z]{5}))?$/i;

/** Parse a typed or pasted Hedera ID. Checksums are verified, then stripped. */
export function parseTypedAccountId(value: string): string | null {
  const match = TYPED_ACCOUNT.exec(value.trim());
  if (!match) return null;
  const account = match[1]!;
  const given = match[2]?.toLowerCase();
  if (given && given !== hip15Checksum(account)) return null;
  return account;
}

export function isHbarRecipient(value: string): boolean {
  return parseTypedAccountId(value) !== null || EVM_RE.test(value.trim());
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

/** Numbered account or EVM alias ready for signing and mirror lookups. */
export function normalizeRecipient(value: string, allowEvm = false): string | null {
  const typed = parseTypedAccountId(value);
  if (typed) return typed;
  if (allowEvm && EVM_RE.test(value.trim())) return value.trim().toLowerCase();
  return null;
}

export { ACCOUNT_RE };
