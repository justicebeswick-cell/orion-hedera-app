import { IS_TESTNET } from "./network";

const MAINNET_LEDGER = new Uint8Array([0]);
const TESTNET_LEDGER = new Uint8Array([1]);

/** HIP-15 checksum for a shard.realm.num address on the active Hedera ledger. */
export function hip15Checksum(
  address: string,
  ledgerId: Uint8Array = IS_TESTNET ? TESTNET_LEDGER : MAINNET_LEDGER,
): string {
  const p3 = 26 * 26 * 26;
  const p5 = 26 * 26 * 26 * 26 * 26;
  const asciiA = 97;
  const m = 1000003;
  const w = 31;
  const digits: number[] = [];
  for (let i = 0; i < address.length; i++)
    digits.push(address[i] === "." ? 10 : Number.parseInt(address[i]!, 10));
  let s = 0;
  let s0 = 0;
  let s1 = 0;
  for (let i = 0; i < digits.length; i++) {
    s = (w * s + digits[i]!) % p3;
    if (i % 2 === 0) s0 = (s0 + digits[i]!) % 11;
    else s1 = (s1 + digits[i]!) % 11;
  }
  const hashed = new Uint8Array(ledgerId.length + 6);
  hashed.set(ledgerId, 0);
  let sh = 0;
  for (let i = 0; i < hashed.length; i++) sh = (w * sh + hashed[i]!) % p5;
  let c = ((((address.length % 5) * 11 + s0) * 11 + s1) * p3 + s + sh) % p5;
  c = (c * m) % p5;
  let answer = "";
  for (let i = 0; i < 5; i++) {
    answer = String.fromCharCode(asciiA + (c % 26)) + answer;
    c = Math.floor(c / 26);
  }
  return answer;
}

export function checksummedAccountId(accountId: string): string {
  return `${accountId}-${hip15Checksum(accountId)}`;
}

/** How an account number is shown and copied: with its checksum only when the owner turned that on. */
export function displayAccountId(accountId: string, withChecksum: boolean): string {
  return withChecksum && /^\d+\.\d+\.\d+$/.test(accountId) ? checksummedAccountId(accountId) : accountId;
}
