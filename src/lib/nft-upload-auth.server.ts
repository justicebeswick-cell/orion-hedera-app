import { NETWORK } from "./network";

const CHALLENGE_TTL_MS = 5 * 60_000;
const ACCOUNT_RE = /^0\.0\.\d{1,10}$/;

type ChallengePayload = { accountId: string; nonce: string; exp: number };

function hmacSecret(): string | null {
  const configured = process.env["NFT_UPLOAD_HMAC_SECRET"]?.trim();
  if (configured) return configured;
  if (process.env["NODE_ENV"] !== "production") return "orion-dev-nft-upload";
  return null;
}

function toHex(bytes: ArrayBuffer | Uint8Array): string {
  return Array.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function fromHex(hex: string): Uint8Array | null {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length % 2) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

async function hmacHex(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return toHex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data)));
}

function encodePayload(payload: ChallengePayload): string {
  return btoa(JSON.stringify(payload)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodePayload(token: string): ChallengePayload | null {
  try {
    const padded = token.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((token.length + 3) % 4);
    const parsed = JSON.parse(atob(padded)) as ChallengePayload;
    if (!ACCOUNT_RE.test(parsed.accountId) || typeof parsed.nonce !== "string" || typeof parsed.exp !== "number") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function nftUploadMessage(accountId: string, nonce: string, exp: number): string {
  return `orion-nft-upload:v1:${accountId}:${nonce}:${exp}`;
}

export async function issueNftUploadChallenge(accountId: string): Promise<{ token: string; message: string }> {
  if (!ACCOUNT_RE.test(accountId)) throw new Error("Connect a numbered Hedera account before uploading.");
  const secret = hmacSecret();
  if (!secret) throw new Error("NFT uploads are not configured.");
  const payload: ChallengePayload = {
    accountId,
    nonce: toHex(crypto.getRandomValues(new Uint8Array(16))),
    exp: Date.now() + CHALLENGE_TTL_MS,
  };
  const body = encodePayload(payload);
  const mac = await hmacHex(secret, body);
  const message = nftUploadMessage(payload.accountId, payload.nonce, payload.exp);
  return { token: `${body}.${mac}`, message };
}

function stripDerKey(hex: string): string {
  const lower = hex.toLowerCase().replace(/^0x/, "");
  // DER-encoded Hedera keys prefix the raw public key.
  if (lower.startsWith("302d300706052b6570032100") && lower.length === 88) return lower.slice(24);
  if (lower.startsWith("302a300506032b6570032100") && lower.length === 88) return lower.slice(24);
  if (lower.startsWith("3024301006072a8648ce3d020106052b8104000a032200") && lower.length > 66) {
    return lower.slice(-66);
  }
  return lower;
}

async function accountPublicKey(accountId: string): Promise<{ type: string; key: string } | null> {
  const response = await fetch(`${NETWORK.mirror}/api/v1/accounts/${accountId}?transactions=false`);
  if (!response.ok) return null;
  const body = (await response.json()) as { key?: { _type?: string; key?: string } };
  if (!body.key?.key) return null;
  return { type: body.key._type ?? "", key: stripDerKey(body.key.key) };
}

async function verifySignature(accountId: string, message: string, signatureHex: string): Promise<boolean> {
  const signature = fromHex(signatureHex);
  if (!signature || (signature.length !== 64 && signature.length !== 65)) return false;
  const accountKey = await accountPublicKey(accountId);
  if (!accountKey) return false;
  const publicKey = fromHex(accountKey.key);
  if (!publicKey) return false;
  const data = new TextEncoder().encode(message);
  const type = accountKey.type.toUpperCase();
  try {
    if (type.includes("ED25519") || publicKey.length === 32) {
      const { ed25519 } = await import("@noble/curves/ed25519.js");
      return ed25519.verify(signature.slice(0, 64), data, publicKey);
    }
    const { secp256k1 } = await import("@noble/curves/secp256k1.js");
    const { keccak_256 } = await import("@noble/hashes/sha3.js");
    return secp256k1.verify(signature.slice(0, 64), keccak_256(data), publicKey, { prehash: false });
  } catch {
    return false;
  }
}

export async function verifyNftUploadProof(input: {
  accountId: string;
  challenge: string;
  signature: string;
}): Promise<void> {
  const secret = hmacSecret();
  if (!secret) throw new Error("NFT uploads are not configured.");
  if (!ACCOUNT_RE.test(input.accountId)) throw new Error("Sign in with your Hedera wallet before uploading.");
  const [body, mac] = input.challenge.split(".");
  if (!body || !mac) throw new Error("Upload authorization expired. Try again.");
  const expected = await hmacHex(secret, body);
  if (expected !== mac.toLowerCase()) throw new Error("Upload authorization expired. Try again.");
  const payload = decodePayload(body);
  if (!payload || payload.accountId !== input.accountId || payload.exp < Date.now()) {
    throw new Error("Upload authorization expired. Try again.");
  }
  const message = nftUploadMessage(payload.accountId, payload.nonce, payload.exp);
  if (!(await verifySignature(payload.accountId, message, input.signature))) {
    throw new Error("Wallet signature did not match this account.");
  }
}
