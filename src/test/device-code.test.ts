import { describe, expect, it, beforeEach, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { checkDeviceCode, checkPassphrase } from "@/lib/passphrase";
import { changeDeviceCode, saveKeystore, unlockKeystore, readKeystoreMeta, activateSavedAccount } from "@/lib/keystore";

describe("Orion device codes", () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); vi.stubGlobal("crypto", webcrypto); });
  it("refuses a four-digit code for new wallets", () => { expect(checkDeviceCode("4829").ok).toBe(false); });
  it("accepts six- and eight-digit codes for new wallets", () => { expect(checkDeviceCode("482917").ok).toBe(true); expect(checkDeviceCode("48291736").ok).toBe(true); });
  it("keeps the twelve-digit minimum for backup passphrases", () => { expect(checkPassphrase("482917").ok).toBe(false); });
  it("accepts a twelve-digit code", () => { expect(checkDeviceCode("482917365028").ok).toBe(true); });
  it("refuses short new codes", () => { for (const value of ["482", "48291"]) expect(checkDeviceCode(value).ok).toBe(false); });
  it("refuses obviously guessable codes", () => { for (const value of ["1234", "0000", "2580", "1990", "121212", "12345678"]) expect(checkDeviceCode(value).ok).toBe(false); });
  it("rotates the existing wallet and its saved copy without changing its private key", async () => {
    await saveKeystore("test-key-not-funded", "Purple-Tiger-42", { publicKey: "test-public", evm: "test-evm", accountId: "0.0.123" });
    localStorage.setItem("aurion.bio", "old-seal");
    await changeDeviceCode("Purple-Tiger-42", "482917365028");
    expect(await unlockKeystore("482917365028")).toBe("test-key-not-funded");
    await expect(unlockKeystore("Purple-Tiger-42")).rejects.toThrow("Wrong passphrase");
    expect(readKeystoreMeta()).toMatchObject({ accountId: "0.0.123", publicKey: "test-public", codeLength: 12 });
    expect(localStorage.getItem("aurion.bio")).toBeNull();
    expect(await activateSavedAccount("0.0.123")).toBe(true);
    expect(await unlockKeystore("482917365028")).toBe("test-key-not-funded");
  });
  it("leaves the original wallet usable when the current password is wrong", async () => {
    await saveKeystore("test-key-not-funded", "Purple-Tiger-42", { publicKey: "test-public", evm: "test-evm", accountId: "0.0.123" });
    const original = localStorage.getItem("aurion.keystore");
    await expect(changeDeviceCode("wrong", "482917365028")).rejects.toThrow();
    expect(localStorage.getItem("aurion.keystore")).toBe(original);
    expect(await unlockKeystore("Purple-Tiger-42")).toBe("test-key-not-funded");
  });
});