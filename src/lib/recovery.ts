// Client-side encrypted backup & recovery status tracking.
// Keys and passphrases never leave the browser.
import { KEYSTORE_KDF, keystoreHasPhrase, readKeystoreMeta, revealRecoveryPhrase, unlockKeystore, type StoredKey } from "./keystore";

const RECOVERY_KEY = "orion.recovery.v1";
const EVENT_NAME = "orion:recovery";
const BACKUP_FORMAT = "orion-encrypted-backup";
const BACKUP_AAD = new TextEncoder().encode("Orion encrypted backup v1:argon2id:m65536:t4:p1:aes256gcm");
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)) as Uint8Array<ArrayBuffer>;

export type RecoveryRecord = {
  phraseVerifiedAt?: number;
  encryptedBackupAt?: number;
  reminderSnoozedUntil?: number;
};

export type EncryptedBackupFile = {
  format: typeof BACKUP_FORMAT;
  v: 1;
  accountId: string | null;
  publicKey: string;
  evm: string;
  kind: "ecdsa" | "ed25519";
  createdAt: string;
  salt: string;
  iv: string;
  ct: string;
};

export type DecryptedBackup = {
  accountId: string | null;
  publicKey: string;
  evm: string;
  kind: "ecdsa" | "ed25519";
  privHex: string;
  /** Recovery words, when the wallet that made the backup kept them. */
  phrase?: string;
};

function readMap(): Record<string, RecoveryRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(RECOVERY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, RecoveryRecord>) : {};
  } catch {
    return {};
  }
}

function writeMap(map: Record<string, RecoveryRecord>) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(RECOVERY_KEY, JSON.stringify(map));
    window.dispatchEvent(new Event(EVENT_NAME));
  } catch {
    /* storage unavailable */
  }
}

export function getRecoveryRecord(publicKey: string | null | undefined): RecoveryRecord {
  if (!publicKey) return {};
  return readMap()[publicKey] ?? {};
}

export function isWalletBackedUp(publicKey: string | null | undefined): boolean {
  const rec = getRecoveryRecord(publicKey);
  return Boolean(rec.phraseVerifiedAt || rec.encryptedBackupAt);
}

export function isBackupReminderVisible(publicKey: string | null | undefined, now = Date.now()): boolean {
  if (!publicKey) return false;
  const rec = getRecoveryRecord(publicKey);
  if (rec.phraseVerifiedAt || rec.encryptedBackupAt) return false;
  if (rec.reminderSnoozedUntil && rec.reminderSnoozedUntil > now) return false;
  return true;
}

export function markPhraseVerified(publicKey: string) {
  if (!publicKey) return;
  const map = readMap();
  map[publicKey] = { ...map[publicKey], phraseVerifiedAt: Date.now() };
  writeMap(map);
}

export function markEncryptedBackupSaved(publicKey: string) {
  if (!publicKey) return;
  const map = readMap();
  map[publicKey] = { ...map[publicKey], encryptedBackupAt: Date.now() };
  writeMap(map);
}

export function snoozeBackupReminder(publicKey: string, now = Date.now()) {
  if (!publicKey) return;
  const map = readMap();
  map[publicKey] = { ...map[publicKey], reminderSnoozedUntil: now + SNOOZE_MS };
  writeMap(map);
}

export function subscribeRecovery(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onChange = () => listener();
  window.addEventListener(EVENT_NAME, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT_NAME, onChange);
    window.removeEventListener("storage", onChange);
  };
}

async function deriveBackupKey(passphrase: string, salt: Uint8Array) {
  if (typeof crypto === "undefined" || !crypto.subtle || typeof crypto.getRandomValues !== "function") {
    throw new Error("Encrypted backups require HTTPS and device cryptography support.");
  }
  const { argon2id } = await import("hash-wasm");
  const raw = await argon2id({ password: passphrase, salt, ...KEYSTORE_KDF, outputType: "binary" });
  try {
    return await crypto.subtle.importKey("raw", raw as Uint8Array<ArrayBuffer>, "AES-GCM", false, ["encrypt", "decrypt"]);
  } finally {
    if (raw instanceof Uint8Array) raw.fill(0);
  }
}

export function validateBackupPassphrase(passphrase: string): string | null {
  if (passphrase.length < 12) return "Use at least 12 characters for your backup passphrase.";
  if (/^(.)\1+$/.test(passphrase)) return "Choose a stronger backup passphrase with varied characters.";
  return null;
}

/** Encrypts the active device key entirely client-side for user-controlled storage. */
export async function createEncryptedBackup(
  devicePassphrase: string,
  backupPassphrase: string,
): Promise<{ file: EncryptedBackupFile; json: string; filename: string }> {
  const passErr = validateBackupPassphrase(backupPassphrase);
  if (passErr) throw new Error(passErr);

  const meta: StoredKey | null = readKeystoreMeta();
  if (!meta) throw new Error("No wallet key is saved on this device.");

  const privHex = await unlockKeystore(devicePassphrase);
  // Words kept on this device travel inside the encrypted copy, so a restored wallet can show them too.
  const phrase = keystoreHasPhrase() ? await revealRecoveryPhrase(devicePassphrase) : null;
  const salt = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveBackupKey(backupPassphrase, salt);

  const plaintext = new TextEncoder().encode(
    JSON.stringify({
      accountId: meta.accountId,
      publicKey: meta.publicKey,
      evm: meta.evm,
      kind: meta.kind ?? "ecdsa",
      privHex,
      ...(phrase ? { phrase } : {}),
    }),
  );
  let ct: Uint8Array;
  try {
    ct = new Uint8Array(
      await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: BACKUP_AAD, tagLength: 128 }, key, plaintext),
    );
  } finally {
    plaintext.fill(0);
  }

  const file: EncryptedBackupFile = {
    format: BACKUP_FORMAT,
    v: 1,
    accountId: meta.accountId,
    publicKey: meta.publicKey,
    evm: meta.evm,
    kind: meta.kind ?? "ecdsa",
    createdAt: new Date().toISOString(),
    salt: b64(salt),
    iv: b64(iv),
    ct: b64(ct),
  };
  markEncryptedBackupSaved(meta.publicKey);
  const label = (meta.accountId ?? "new-wallet").replace(/[^0-9a-zA-Z.-]/g, "");
  return {
    file,
    json: JSON.stringify(file, null, 2),
    filename: `orion-backup-${label}.json`,
  };
}

/** Decrypts a user-provided encrypted backup file client-side for restoring on a new device. */
export async function decryptEncryptedBackup(rawJson: string, backupPassphrase: string): Promise<DecryptedBackup> {
  let parsed: Partial<EncryptedBackupFile>;
  try {
    parsed = JSON.parse(rawJson) as Partial<EncryptedBackupFile>;
  } catch {
    throw new Error("That file is not valid JSON. Choose an Orion encrypted backup file.");
  }
  if (parsed.format !== BACKUP_FORMAT || parsed.v !== 1 || !parsed.salt || !parsed.iv || !parsed.ct || !parsed.publicKey) {
    throw new Error("This does not look like a supported Orion encrypted backup file.");
  }
  if (!backupPassphrase) throw new Error("Enter the backup passphrase you chose when creating this file.");

  const key = await deriveBackupKey(backupPassphrase, unb64(parsed.salt));
  let pt: Uint8Array;
  try {
    pt = new Uint8Array(
      await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: unb64(parsed.iv), additionalData: BACKUP_AAD, tagLength: 128 },
        key,
        unb64(parsed.ct),
      ),
    );
  } catch {
    throw new Error("Wrong backup passphrase or modified backup file.");
  }
  try {
    const inner = JSON.parse(new TextDecoder().decode(pt)) as Partial<DecryptedBackup>;
    if (!inner.privHex || !inner.publicKey) throw new Error("Backup payload is incomplete.");
    return {
      accountId: inner.accountId ?? parsed.accountId ?? null,
      publicKey: inner.publicKey,
      evm: inner.evm ?? parsed.evm ?? "",
      kind: inner.kind === "ed25519" ? "ed25519" : "ecdsa",
      privHex: inner.privHex,
      ...(typeof inner.phrase === "string" && inner.phrase.trim() ? { phrase: inner.phrase.trim() } : {}),
    };
  } finally {
    pt.fill(0);
  }
}