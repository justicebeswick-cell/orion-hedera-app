// Device keystore. Keys never leave the browser. AES-GCM, key derived with Argon2id.
import { MIRROR } from "./hedera";
import { markUnlocked } from "./lock";

const KS = "aurion.keystore";
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)) as Uint8Array<ArrayBuffer>;

export const KEYSTORE_KDF = Object.freeze({ parallelism: 1, iterations: 4, memorySize: 65536, hashLength: 32 });
const LEGACY_KDF = { ...KEYSTORE_KDF, iterations: 3 };
const ENVELOPE_AAD = new TextEncoder().encode("Orion keystore v2:argon2id:m65536:t4:p1:aes256gcm");

function requireSecureCrypto() {
  if (typeof crypto === "undefined" || !crypto.subtle || typeof crypto.getRandomValues !== "function") {
    throw new Error("Secure wallet creation requires HTTPS and device cryptography support.");
  }
}

async function deriveKey(pass: string, salt: Uint8Array, version: 1 | 2) {
  const { argon2id } = await import("hash-wasm");
  const raw = await argon2id({
    password: pass, salt, ...(version === 1 ? LEGACY_KDF : KEYSTORE_KDF), outputType: "binary",
  });
  try {
    return await crypto.subtle.importKey("raw", raw as Uint8Array<ArrayBuffer>, "AES-GCM", false, ["encrypt", "decrypt"]);
  } finally { if (raw instanceof Uint8Array) raw.fill(0); }
}

export type StoredKey = { publicKey: string; evm: string; accountId: string | null; kind?: "ecdsa" | "ed25519"; codeLength?: 4 | 6 | 8 };

export async function saveKeystore(privHex: string, pass: string, meta: StoredKey) {
  requireSecureCrypto();
  const salt = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pass, salt, 2);
  const plaintext = new TextEncoder().encode(privHex);
  let ct: Uint8Array;
  try {
    ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: ENVELOPE_AAD, tagLength: 128 }, key, plaintext));
  } finally { plaintext.fill(0); }
  localStorage.setItem(KS, JSON.stringify({ ...meta, v: 2, salt: b64(salt), iv: b64(iv), ct: b64(ct) }));
  rememberKeystore();
  markUnlocked(); // just created or imported — no lock screen this session
}

// Saved accounts: every account used on this device, with its encrypted key blob if it has one.
const SAVED = "aurion.accounts";
export type SavedAccount = { id: string; label: string; blob?: string | undefined; added: number };
function readSaved(): Record<string, SavedAccount> {
  try { return JSON.parse(localStorage.getItem(SAVED) ?? "{}"); } catch { return {}; }
}
export function listSavedAccounts(): SavedAccount[] {
  return Object.values(readSaved()).sort((a, b) => b.added - a.added);
}
export function rememberAccount(id: string) {
  const all = readSaved();
  const cur = localStorage.getItem(KS);
  const curId = cur ? JSON.parse(cur).accountId : null;
  all[id] = { id, label: all[id]?.label ?? "", added: Date.now(), blob: curId === id && cur ? cur : all[id]?.blob };
  localStorage.setItem(SAVED, JSON.stringify(all));
}
function rememberKeystore() {
  const cur = localStorage.getItem(KS);
  const id = cur ? JSON.parse(cur).accountId : null;
  if (id) rememberAccount(id);
}
export function renameSavedAccount(id: string, label: string) {
  const all = readSaved(); if (!all[id]) return;
  all[id].label = label; localStorage.setItem(SAVED, JSON.stringify(all));
}
export function forgetSavedAccount(id: string) {
  const all = readSaved(); delete all[id]; localStorage.setItem(SAVED, JSON.stringify(all));
}
/** Make a saved account's key the active device key. */
export function activateSavedAccount(id: string): boolean {
  const blob = readSaved()[id]?.blob;
  if (!blob) return false;
  localStorage.setItem(KS, blob);
  return true;
}

export function readKeystoreMeta(): StoredKey | null {
  const s = localStorage.getItem(KS);
  if (!s) return null;
  const { publicKey, evm, accountId, kind, codeLength } = JSON.parse(s);
  return { publicKey, evm, accountId, kind, codeLength };
}

export function setKeystoreAccount(accountId: string) {
  const s = localStorage.getItem(KS);
  if (!s) return;
  localStorage.setItem(KS, JSON.stringify({ ...JSON.parse(s), accountId }));
  rememberKeystore();
}

const ATTEMPTS = "orion.unlock.attempts";
/** Free tries before waits start; each later failure doubles the wait, capped at one hour. */
export const FREE_ATTEMPTS = 5;
export function unlockWaitMs(failures: number) {
  return failures < FREE_ATTEMPTS ? 0 : Math.min(30_000 * 2 ** (failures - FREE_ATTEMPTS), 3_600_000);
}
function readAttempts(): { n: number; at: number } {
  try { const a = JSON.parse(localStorage.getItem(ATTEMPTS) ?? "null"); return a && Number.isFinite(a.n) ? a : { n: 0, at: 0 }; } catch { return { n: 0, at: 0 }; }
}

export async function unlockKeystore(pass: string): Promise<string> {
  const s = JSON.parse(localStorage.getItem(KS) ?? "null");
  if (!s) throw new Error("No key on this device");
  const tries = readAttempts();
  const left = tries.at + unlockWaitMs(tries.n) - Date.now();
  if (left > 0) throw new Error(`Too many wrong codes. Try again in ${Math.ceil(left / 1000)} seconds.`);
  requireSecureCrypto();
  if (s.v !== 1 && s.v !== 2) throw new Error("Unsupported encrypted wallet version");
  const key = await deriveKey(pass, unb64(s.salt), s.v);
  try {
    const pt = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(s.iv), tagLength: 128, ...(s.v === 2 ? { additionalData: ENVELOPE_AAD } : {}) }, key, unb64(s.ct)));
    markUnlocked();
    localStorage.removeItem(ATTEMPTS);
    try { return new TextDecoder().decode(pt); } finally { pt.fill(0); }
  } catch {
    localStorage.setItem(ATTEMPTS, JSON.stringify({ n: tries.n + 1, at: Date.now() }));
    throw new Error("Wrong passphrase");
  }
}

export function clearKeystore() {
  localStorage.removeItem(KS);
}

/** Rotate only the active wallet, preserving its account and saved encrypted copy. */
export async function changeDeviceCode(current: string, code: string) {
  const { checkDeviceCode } = await import("./passphrase");
  if (!checkDeviceCode(code).ok) throw new Error("Choose a less guessable 4, 6 or 8 digit code.");
  const original = localStorage.getItem(KS);
  const saved = localStorage.getItem(SAVED);
  const meta = readKeystoreMeta();
  if (!original || !meta) throw new Error("No key on this device");
  const privateKey = await unlockKeystore(current);
  try {
    await saveKeystore(privateKey, code, { ...meta, codeLength: code.length as 4 | 6 | 8 });
  } catch (e) {
    localStorage.setItem(KS, original);
    if (saved === null) localStorage.removeItem(SAVED); else localStorage.setItem(SAVED, saved);
    throw e;
  }
  // The old biometric seal contains the old password. Re-enroll explicitly.
  (await import("./biometric")).bioRemove();
}

/** New ECDSA key from a fresh 24-word phrase. */
export async function generateWallet() {
  requireSecureCrypto();
  const { Mnemonic } = await import("@hashgraph/sdk");
  const m = await Mnemonic.generate();
  if (m.toString().trim().split(/\s+/).length !== 24) throw new Error("Recovery phrase generation failed");
  const pk = await m.toStandardECDSAsecp256k1PrivateKey("", 0);
  return {
    phrase: m.toString(),
    privHex: pk.toStringRaw(),
    publicKey: pk.publicKey.toStringRaw(),
    evm: "0x" + pk.publicKey.toEvmAddress(),
  };
}

export const SCAN_INDEXES = 5;
export type ImportCandidate = { privHex: string; publicKey: string; evm: string | null; kind: "ecdsa" | "ed25519"; index?: number };

/** Import from a recovery phrase or a raw/DER private key. */
export async function importWallet(input: string) {
  const { Mnemonic, PrivateKey } = await import("@hashgraph/sdk");
  const t = input.trim();
  const words = t.split(/\s+/);
  const out: ImportCandidate[] = [];
  if (words.length === 12 || words.length === 24) {
    const m = await Mnemonic.fromString(words.join(" "));
    // Scan the first few account slots of both key types from the same phrase.
    for (let i = 0; i < SCAN_INDEXES; i++) {
      const e = await m.toStandardECDSAsecp256k1PrivateKey("", i);
      const d = await m.toStandardEd25519PrivateKey("", i);
      out.push({ privHex: e.toStringRaw(), publicKey: e.publicKey.toStringRaw(), evm: "0x" + e.publicKey.toEvmAddress(), kind: "ecdsa", index: i });
      out.push({ privHex: d.toStringRaw(), publicKey: d.publicKey.toStringRaw(), evm: null, kind: "ed25519", index: i });
    }
    try {
      const legacy = await m.toLegacyPrivateKey();
      out.push({ privHex: legacy.toStringRaw(), publicKey: legacy.publicKey.toStringRaw(), evm: null, kind: "ed25519" });
    } catch { /* not a legacy phrase */ }
  } else {
    const hex = t.replace(/^0x/, "");
    for (const [kind, parse] of [
      ["ecdsa", () => PrivateKey.fromStringECDSA(hex)],
      ["ed25519", () => PrivateKey.fromStringED25519(hex)],
    ] as const) {
      try {
        const k = hex.length > 64 ? PrivateKey.fromStringDer(hex) : parse();
        out.push({
          privHex: k.toStringRaw(), publicKey: k.publicKey.toStringRaw(),
          evm: k.type === "secp256k1" ? "0x" + k.publicKey.toEvmAddress() : null, kind,
        });
      } catch { /* try next */ }
    }
  }
  if (!out.length) throw new Error("Not a recovery phrase or private key");
  return out;
}

/** Find the mainnet account that holds this public key. */
export async function findAccountByKey(publicKey: string): Promise<string | null> {
  const r = await fetch(`${MIRROR}/api/v1/accounts?account.publickey=${publicKey}&limit=1`).catch(() => {
    throw new Error("Hedera unreachable");
  });
  if (!r.ok) return null;
  const j = await r.json();
  return j.accounts?.[0]?.account ?? null;
}

/** Auto-created accounts appear once HBAR lands on the EVM address. */
export async function findAccountByEvm(evm: string): Promise<string | null> {
  const r = await fetch(`${MIRROR}/api/v1/accounts/${evm}`).catch(() => {
    throw new Error("Hedera unreachable");
  });
  if (!r.ok) return null;
  return (await r.json()).account ?? null;
}
