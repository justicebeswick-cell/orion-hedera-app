import { beforeEach, describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { changeDeviceCode, keystoreHasPhrase, revealRecoveryPhrase, saveKeystore, unlockKeystore } from "@/lib/keystore";

vi.mock("@/lib/biometric", () => ({ bioRemove: vi.fn() }));

const WORDS = Array.from({ length: 24 }, (_, i) => `word${i + 1}`).join(" ");
const meta = { publicKey: "test-public", evm: "test-evm", accountId: null };

describe("The private key and recovery words are shown only after the warnings and the device code", () => {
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
    await changeDeviceCode("48291736", "73920461");
    expect(await revealRecoveryPhrase("73920461")).toBe(WORDS);
    expect(await unlockKeystore("73920461")).toBe("synthetic-private-key");
    await expect(revealRecoveryPhrase("48291736")).rejects.toThrow("Wrong passphrase");
  });

  it("A wallet saved without recovery words says they are not on this device", async () => {
    await saveKeystore("synthetic-private-key", "48291736", meta);
    expect(keystoreHasPhrase()).toBe(false);
    await expect(revealRecoveryPhrase("48291736")).rejects.toThrow("not kept on this device");
  });
});
