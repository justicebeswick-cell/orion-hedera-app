// Device keystore. Keys never leave the device. AES-GCM, key derived with Argon2id.
import { MIRROR } from "./hedera";
import { markUnlocked } from "./lock";
import { readWalletStorage, writeWalletStorage, initializeWalletStorage } from "./wallet-storage";

const KS = "aurion.keystore";
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)) as Uint8Array<ArrayBuffer>;

export const KEYSTORE_KDF = Object.freeze({ parallelism: 1, iterations: 4, memorySize: 65536, hashLength: 32 });
const LEGACY_KDF = { ...KEYSTORE_KDF, iterations: 3 };
const ENVELOPE_AAD = new TextEncoder().encode("Orion keystore v2:argon2id:m65536:t4:p1:aes256gcm");
const PHRASE_AAD = new TextEncoder().encode("Orion recovery words v1:aes256gcm");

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

export type StoredKey = { publicKey: string; evm: string; accountId: string | null; kind?: "ecdsa" | "ed25519"; codeLength?: number | undefined };

/** `phrase` keeps the wallet's recovery words on this device, locked with the same code as the key. */
export async function saveKeystore(privHex: string, pass: string, meta: StoredKey, phrase?: string | null) {
  await initializeWalletStorage();
  requireSecureCrypto();
  const salt = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pass, salt, 2);
  const plaintext = new TextEncoder().encode(privHex);
  let ct: Uint8Array;
  try {
    ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: ENVELOPE_AAD, tagLength: 128 }, key, plaintext));
  } finally { plaintext.fill(0); }
  let words: { iv: string; ct: string } | undefined;
  if (phrase) {
    const wordsIv = crypto.getRandomValues(new Uint8Array(12));
    const wordsPlain = new TextEncoder().encode(phrase.trim());
    try {
      words = { iv: b64(wordsIv), ct: b64(new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: wordsIv, additionalData: PHRASE_AAD, tagLength: 128 }, key, wordsPlain))) };
    } finally { wordsPlain.fill(0); }
  }
  await writeWalletStorage(KS, JSON.stringify({ ...meta, v: 2, salt: b64(salt), iv: b64(iv), ct: b64(ct), ...(words ? { words } : {}) }));
  await rememberKeystore();
  markUnlocked(); // just created or imported — no lock screen this session
}

// Saved accounts: every account used on this device, with its encrypted key blob if it has one.
const SAVED = "aurion.accounts";
export type SavedAccount = { id: string; label: string; blob?: string | undefined; added: number };
function readSaved(): Record<string, SavedAccount> {
  const raw = readWalletStorage(SAVED);
  try { return JSON.parse(raw ?? "{}"); } catch { throw new Error("Saved wallet accounts could not be read. Preserve your recovery backup; no saved copy has been overwritten."); }
}
export function listSavedAccounts(): SavedAccount[] {
  return Object.values(readSaved()).sort((a, b) => b.added - a.added);
}
export async function rememberAccount(id: string) {
  const all = readSaved();
  const cur = readWalletStorage(KS);
  const curId = cur ? JSON.parse(cur).accountId : null;
  all[id] = { id, label: all[id]?.label ?? "", added: Date.now(), blob: curId === id && cur ? cur : all[id]?.blob };
  await writeWalletStorage(SAVED, JSON.stringify(all));
}
async function rememberKeystore() {
  const cur = readWalletStorage(KS);
  const id = cur ? JSON.parse(cur).accountId : null;
  if (id) await rememberAccount(id);
}
export async function renameSavedAccount(id: string, label: string) {
  const all = readSaved(); if (!all[id]) return;
  all[id].label = label; await writeWalletStorage(SAVED, JSON.stringify(all));
}
export async function forgetSavedAccount(id: string) {
  const all = readSaved(); delete all[id]; await writeWalletStorage(SAVED, JSON.stringify(all));
}
/** Make a saved account's key the active device key. */
export async function activateSavedAccount(id: string): Promise<boolean> {
  const blob = readSaved()[id]?.blob;
  if (!blob) return false;
  await writeWalletStorage(KS, blob);
  return true;
}

export function readKeystoreMeta(): StoredKey | null {
  const s = readWalletStorage(KS);
  if (!s) return null;
  const { publicKey, evm, accountId, kind, codeLength } = JSON.parse(s);
  return { publicKey, evm, accountId, kind, codeLength };
}

export async function setKeystoreAccount(accountId: string) {
  const s = readWalletStorage(KS);
  if (!s) return;
  await writeWalletStorage(KS, JSON.stringify({ ...JSON.parse(s), accountId }));
  await rememberKeystore();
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
  await initializeWalletStorage();
  const s = JSON.parse(readWalletStorage(KS) ?? "null");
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

/** Whether the active wallet's recovery words were kept on this device when it was created. */
export function keystoreHasPhrase(): boolean {
  try { return !!JSON.parse(readWalletStorage(KS) ?? "null")?.words?.ct; } catch { return false; }
}

async function readPhrase(pass: string): Promise<string | null> {
  const s = JSON.parse(readWalletStorage(KS) ?? "null");
  if (!s?.words?.ct || s.v !== 2) return null;
  const key = await deriveKey(pass, unb64(s.salt), 2);
  const pt = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(s.words.iv), additionalData: PHRASE_AAD, tagLength: 128 }, key, unb64(s.words.ct)));
  try { return new TextDecoder().decode(pt); } finally { pt.fill(0); }
}

/** The active wallet's recovery words, after the device code is checked with the usual wrong-code waits. */
export async function revealRecoveryPhrase(pass: string): Promise<string> {
  await unlockKeystore(pass);
  const phrase = await readPhrase(pass);
  if (!phrase) throw new Error("This wallet's recovery words are not kept on this device. Use your written copy.");
  return phrase;
}

/**
 * Keeps the recovery words of a wallet that was added without them. The words must belong to this
 * wallet and the device code must be right. The encrypted key itself is left untouched, so Face ID
 * and fingerprint approval keep working.
 */
export async function addRecoveryPhrase(pass: string, phrase: string) {
  const original = readWalletStorage(KS);
  const saved = readWalletStorage(SAVED);
  const meta = readKeystoreMeta();
  if (!original || !meta) throw new Error("No key on this device");
  const words = phrase.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length !== 12 && words.length !== 24) throw new Error("Enter all 12 or 24 recovery words.");
  const privateKey = await unlockKeystore(pass);
  let match = false;
  try { match = (await importWallet(words.join(" "))).some((c) => c.publicKey === meta.publicKey); }
  catch { throw new Error("Those are not valid recovery words. Check the spelling and the order."); }
  if (!match) throw new Error("Those words belong to a different wallet, so they were not saved.");
  const s = JSON.parse(original);
  try {
    if (s.v === 2 && s.salt && s.ct) {
      const key = await deriveKey(pass, unb64(s.salt), 2);
      const wordsIv = crypto.getRandomValues(new Uint8Array(12));
      const plain = new TextEncoder().encode(words.join(" "));
      let ct: Uint8Array;
      try { ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: wordsIv, additionalData: PHRASE_AAD, tagLength: 128 }, key, plain)); }
      finally { plain.fill(0); }
      await writeWalletStorage(KS, JSON.stringify({ ...s, words: { iv: b64(wordsIv), ct: b64(ct) } }));
      await rememberKeystore();
    } else {
      // Older wallet format: saved again in the current format, which needs Face ID set up once more.
      await saveKeystore(privateKey, pass, meta, words.join(" "));
      (await import("./biometric")).bioRemove();
    }
    if ((await readPhrase(pass)) !== words.join(" ")) throw new Error("The words could not be read back, so nothing was changed.");
  } catch (e) {
    await writeWalletStorage(KS, original);
    if (saved === null) await writeWalletStorage(SAVED, null); else await writeWalletStorage(SAVED, saved);
    throw e;
  }
}

export async function clearKeystore() {
  await writeWalletStorage(KS, null);
}

/** Rotate only the active wallet, preserving its account and saved encrypted copy. */
export async function changeDeviceCode(current: string, code: string) {
  const { checkDeviceCode } = await import("./passphrase");
  if (!checkDeviceCode(code).ok) throw new Error("Choose a less guessable code of at least six digits or an alphanumeric passphrase of at least twelve characters.");
  const original = readWalletStorage(KS);
  const saved = readWalletStorage(SAVED);
  const meta = readKeystoreMeta();
  if (!original || !meta) throw new Error("No key on this device");
  const privateKey = await unlockKeystore(current);
  const phrase = await readPhrase(current);
  try {
    await saveKeystore(privateKey, code, { ...meta, codeLength: /^\d+$/.test(code) ? code.length : undefined }, phrase);
  } catch (e) {
    await writeWalletStorage(KS, original);
    if (saved === null) await writeWalletStorage(SAVED, null); else await writeWalletStorage(SAVED, saved);
    throw e;
  }
  // The old biometric seal contains the old password. Re-enroll explicitly.
  (await import("./biometric")).bioRemove();
}

/** New single key from a fresh 24-word phrase, using the same derivation as phrase import. */
export async function generateWallet(kind: "ecdsa" | "ed25519" = "ecdsa") {
  requireSecureCrypto();
  const { Mnemonic } = await import("@hashgraph/sdk");
  const m = await Mnemonic.generate();
  if (m.toString().trim().split(/\s+/).length !== 24) throw new Error("Recovery phrase generation failed");
  const pk = kind === "ed25519" ? await m.toStandardEd25519PrivateKey("", 0) : await m.toStandardECDSAsecp256k1PrivateKey("", 0);
  return {
    phrase: m.toString(),
    privHex: pk.toStringRaw(),
    publicKey: pk.publicKey.toStringRaw(),
    evm: kind === "ecdsa" ? "0x" + pk.publicKey.toEvmAddress() : "",
    kind,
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
