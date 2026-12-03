import { describe, it, expect, beforeEach } from "vitest";
import { saveKeystore, unlockKeystore, readKeystoreMeta } from "@/lib/keystore";
import {
  createEncryptedBackup,
  decryptEncryptedBackup,
  isBackupReminderVisible,
  isWalletBackedUp,
  markPhraseVerified,
  snoozeBackupReminder,
  validateBackupPassphrase,
} from "@/lib/recovery";

const SAMPLE_PRIV = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const SAMPLE_META = {
  publicKey: "02abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
  evm: "0x1111111111111111111111111111111111111111",
  accountId: "0.0.555123",
  kind: "ecdsa" as const,
  codeLength: 6 as const,
};

describe("Phase 4 recovery & new-device encrypted backup restore", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("validates backup passphrases", () => {
    expect(validateBackupPassphrase("short")).not.toBeNull();
    expect(validateBackupPassphrase("aaaaaaaaaa")).not.toBeNull();
    expect(validateBackupPassphrase("Orion-Safe-2026!")).toBeNull();
  });

  it("tracks Not backed up -> Backed up status and snoozes reminder cleanly", () => {
    expect(isWalletBackedUp(SAMPLE_META.publicKey)).toBe(false);
    expect(isBackupReminderVisible(SAMPLE_META.publicKey, 1000)).toBe(true);

    snoozeBackupReminder(SAMPLE_META.publicKey, 1000);
    expect(isBackupReminderVisible(SAMPLE_META.publicKey, 2000)).toBe(false);
    expect(isBackupReminderVisible(SAMPLE_META.publicKey, 1000 + 8 * 86_400_000)).toBe(true);

    markPhraseVerified(SAMPLE_META.publicKey);
    expect(isWalletBackedUp(SAMPLE_META.publicKey)).toBe(true);
    expect(isBackupReminderVisible(SAMPLE_META.publicKey, 1000 + 8 * 86_400_000)).toBe(false);
  });

  it("encrypts client-side on Device A and restores cleanly on a wiped Device B", async () => {
    // Device A: save wallet with device code
    await saveKeystore(SAMPLE_PRIV, "849201", SAMPLE_META);

    // Export encrypted backup
    const backupPass = "My-Strong-Backup-Phrase-2026";
    const { json, filename } = await createEncryptedBackup("849201", backupPass);
    expect(filename).toBe("orion-backup-0.0.555123.json");
    // Private key must never appear in plaintext in the backup file
    expect(json).not.toContain(SAMPLE_PRIV);
    expect(isWalletBackedUp(SAMPLE_META.publicKey)).toBe(true);

    // Simulate a brand-new Device B with empty storage
    localStorage.clear();
    expect(readKeystoreMeta()).toBeNull();

    // Wrong backup passphrase fails cleanly
    await expect(decryptEncryptedBackup(json, "Wrong-Passphrase-123")).rejects.toThrow(/Wrong backup passphrase/i);

    // Correct backup passphrase restores the exact key & account ID
    const restored = await decryptEncryptedBackup(json, backupPass);
    expect(restored.privHex).toBe(SAMPLE_PRIV);
    expect(restored.publicKey).toBe(SAMPLE_META.publicKey);
    expect(restored.accountId).toBe("0.0.555123");

    // Save on Device B with a new device code and verify unlock works
    await saveKeystore(restored.privHex, "617394", {
      publicKey: restored.publicKey,
      evm: restored.evm,
      accountId: restored.accountId,
      kind: restored.kind,
      codeLength: 6,
    });
    expect(await unlockKeystore("617394")).toBe(SAMPLE_PRIV);
  }, 15_000);
});