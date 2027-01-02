// Short-lived proof that a request comes from Orion's packaged app rather than from a page that merely claims its address.
// Only Orion's server can issue or check one; the functions here run on the server only.
export const NATIVE_PROOF_HEADER = "X-Orion-Native";
const TTL_MS = 10 * 60_000;

function secret(): string | null {
  const configured = (process.env["NATIVE_PROOF_SECRET"] ?? process.env["NFT_UPLOAD_HMAC_SECRET"])?.trim();
  if (configured) return configured;
  return process.env["NODE_ENV"] !== "production" ? "orion-dev-native-proof" : null;
}
const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const unhex = (text: string) => new Uint8Array((text.match(/../g) ?? []).map((pair) => Number.parseInt(pair, 16)));
const key = (value: string) => crypto.subtle.importKey("raw", new TextEncoder().encode(value), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
// The label keeps these proofs separate from every other signature made with the same server secret.
const message = (exp: number, nonce: string) => new TextEncoder().encode(`orion-native-proof:v1:${exp}:${nonce}`);

export async function issueNativeProof(now = Date.now()): Promise<{ token: string; exp: number } | null> {
  const value = secret();
  if (!value) return null;
  const exp = now + TTL_MS;
  const nonce = hex(crypto.getRandomValues(new Uint8Array(16)));
  const signature = hex(new Uint8Array(await crypto.subtle.sign("HMAC", await key(value), message(exp, nonce))));
  return { token: `${exp}.${nonce}.${signature}`, exp };
}

export async function nativeProofValid(token: string | null, now = Date.now()): Promise<boolean> {
  const match = /^(\d{13})\.([0-9a-f]{32})\.([0-9a-f]{64})$/.exec(token ?? "");
  const value = secret();
  if (!match || !value) return false;
  const exp = Number(match[1]);
  if (exp <= now || exp > now + TTL_MS + 60_000) return false;
  try { return await crypto.subtle.verify("HMAC", await key(value), unhex(match[3] ?? ""), message(exp, match[2] ?? "")); } catch { return false; }
}
