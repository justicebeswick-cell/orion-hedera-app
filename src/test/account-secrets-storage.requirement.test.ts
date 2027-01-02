import { beforeEach, describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { createEncryptedBackup, decryptEncryptedBackup } from "@/lib/recovery";
import { addRecoveryPhrase, changeDeviceCode, keystoreHasPhrase, revealRecoveryPhrase, saveKeystore, unlockKeystore } from "@/lib/keystore";

vi.mock("@/lib/biometric", () => ({ bioRemove: vi.fn() }));
// Made-up key derivation: each phrase maps to its own made-up keys, so no real keys are created in tests.
vi.mock("@hashgraph/sdk", () => {
  const tag = (seed: string) => String([...seed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7));
  const key = (seed: string) => ({ toStringRaw: () => `priv:${tag(seed)}`, publicKey: { toStringRaw: () => `pub:${tag(seed)}`, toEvmAddress: () => "ab".repeat(20) } });
  return { PrivateKey: {}, Mnemonic: { fromString: async (words: string) => ({
    toStandardECDSAsecp256k1PrivateKey: async (_: string, i: number) => key(`${words}:e${i}`),
    toStandardEd25519PrivateKey: async (_: string, i: number) => key(`${words}:d${i}`),
    toLegacyPrivateKey: async () => { throw new Error("not legacy"); },
  }) } };
});
const phraseOf = (name: string) => Array.from({ length: 24 }, (_, i) => `${name}${i + 1}`).join(" ");
const tagOf = (seed: string) => String([...seed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7));
const walletOf = (name: string) => ({ phrase: phraseOf(name), privHex: `priv:${tagOf(`${phraseOf(name)}:e0`)}`, publicKey: `pub:${tagOf(`${phraseOf(name)}:e0`)}`, evm: "0x" + "ab".repeat(20) });

const WORDS = Array.from({ length: 24 }, (_, i) => `word${i + 1}`).join(" ");
const meta = { publicKey: "test-public", evm: "test-evm", accountId: null };

describe("Recovery words are shown only after the warnings and the device code", () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); vi.stubGlobal("crypto", webcrypto); });

  it("A new wallet's recovery words are stored locked, and only the right device code reads them back", async () => {
    await saveKeystore("synthetic-private-key", "48291736", meta, WORDS);
    expect(keystoreHasPhrase()).toBe(true);
    expect(localStorage.getItem("aurion.keystore")).not.toContain("word1");
    await expect(revealRecoveryPhrase("58302647")).rejects.toThrow("Wrong passphrase");
    expect(await revealRecoveryPhrase("48291736")).toBe(WORDS);
  });

  it("An owner who changes their device code can still read their recovery words with the new code only", async () => {
    await saveKeystore("synthetic-private-key", "48291736", meta, WORDS);
    await changeDeviceCode("48291736", "739204615028");
    expect(await revealRecoveryPhrase("739204615028")).toBe(WORDS);
    expect(await unlockKeystore("739204615028")).toBe("synthetic-private-key");
    await expect(revealRecoveryPhrase("48291736")).rejects.toThrow("Wrong passphrase");
  });

  it("A wallet saved without recovery words says they are not on this device", async () => {
    await saveKeystore("synthetic-private-key", "48291736", meta);
    expect(keystoreHasPhrase()).toBe(false);
    await expect(revealRecoveryPhrase("48291736")).rejects.toThrow("not kept on this device");
  });

  it("An owner who added a wallet without its words can save them later and read them back, with the locked key left untouched", async () => {
    const w = walletOf("amber");
    await saveKeystore(w.privHex, "48291736", { publicKey: w.publicKey, evm: w.evm, accountId: null });
    const before = JSON.parse(localStorage.getItem("aurion.keystore")!);
    await addRecoveryPhrase("48291736", `  ${w.phrase.toUpperCase()} `);
    const after = JSON.parse(localStorage.getItem("aurion.keystore")!);
    expect(after.ct).toBe(before.ct);
    expect(after.salt).toBe(before.salt);
    expect(localStorage.getItem("aurion.keystore")).not.toContain(w.phrase.split(" ")[0]! + " " + w.phrase.split(" ")[1]!);
    expect(await revealRecoveryPhrase("48291736")).toBe(w.phrase);
  }, 60000);

  it("An owner cannot save another wallet's words, or save words with the wrong device code", async () => {
    const w = walletOf("amber");
    const other = walletOf("birch");
    await saveKeystore(w.privHex, "48291736", { publicKey: w.publicKey, evm: w.evm, accountId: null });
    await expect(addRecoveryPhrase("48291736", other.phrase)).rejects.toThrow("different wallet");
    await expect(addRecoveryPhrase("58302647", w.phrase)).rejects.toThrow("Wrong passphrase");
    expect(keystoreHasPhrase()).toBe(false);
  }, 60000);

  it("A wallet's email or file backup carries its recovery words inside the locked copy, so a restored wallet can show them", async () => {
    const w = walletOf("amber");
    await saveKeystore(w.privHex, "48291736", { publicKey: w.publicKey, evm: w.evm, accountId: null }, w.phrase);
    const { json } = await createEncryptedBackup("48291736", "harbor-lantern-quartz-91");
    expect(json).not.toContain(w.phrase.split(" ")[0]! + " " + w.phrase.split(" ")[1]!);
    const restored = await decryptEncryptedBackup(json, "harbor-lantern-quartz-91");
    expect(restored.phrase).toBe(w.phrase);
    expect(restored.privHex).toBe(w.privHex);
  }, 60000);
});
