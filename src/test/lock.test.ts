import { afterEach, describe, expect, it } from "vitest";
import { clearUnlock, hasVerifiedSession, markUnlocked, needsUnlock, UNLOCKED } from "@/lib/lock";

const ACCOUNT = "aurion.account";
const KEYSTORE = "aurion.keystore";
const blob = JSON.stringify({ v: 2, salt: "a", iv: "b", ct: "c" });

afterEach(() => { clearUnlock(); localStorage.clear(); sessionStorage.clear(); });

describe("Wallet lock authority", () => {
  it("asks a signed-in device-key wallet for its code when the app is reopened", () => {
    localStorage.setItem(ACCOUNT, "0.0.1234");
    localStorage.setItem(KEYSTORE, blob);
    expect(needsUnlock()).toBe(true);
    expect(hasVerifiedSession()).toBe(false);
  });

  it("keeps the wallet open in the same window after a verified unlock", () => {
    localStorage.setItem(ACCOUNT, "0.0.1234");
    localStorage.setItem(KEYSTORE, blob);
    markUnlocked();
    expect(needsUnlock()).toBe(false);
    expect(hasVerifiedSession()).toBe(true);
  });

  it("locks again once the window's unlock marker is removed", () => {
    localStorage.setItem(ACCOUNT, "0.0.1234");
    localStorage.setItem(KEYSTORE, blob);
    markUnlocked();
    sessionStorage.removeItem(UNLOCKED);
    expect(needsUnlock()).toBe(true);
  });

  it("stays open for a visitor who is signed out or watching a read-only wallet", () => {
    expect(needsUnlock()).toBe(false); // nobody signed in
    localStorage.setItem(ACCOUNT, "0.0.1234"); // watch-only: no code on this device
    expect(needsUnlock()).toBe(false);
    expect(hasVerifiedSession()).toBe(false);
  });

  it("does not trust an edited unlock marker without a verified unlock", () => {
    localStorage.setItem(ACCOUNT, "0.0.1234");
    localStorage.setItem(KEYSTORE, blob);
    sessionStorage.setItem(UNLOCKED, "1");
    expect(needsUnlock()).toBe(true);
    expect(hasVerifiedSession()).toBe(false);
  });

  it("does not trust the old lock-off preference either", () => {
    localStorage.setItem(ACCOUNT, "0.0.1234");
    localStorage.setItem(KEYSTORE, blob);
    localStorage.setItem("aurion.lockOnClose", "0");
    sessionStorage.setItem(UNLOCKED, "1");
    expect(needsUnlock()).toBe(true);
  });

  it("asks again when the encrypted wallet changes", () => {
    localStorage.setItem(ACCOUNT, "0.0.1234");
    localStorage.setItem(KEYSTORE, blob);
    markUnlocked();
    localStorage.setItem(KEYSTORE, JSON.stringify({ v: 2, salt: "other", iv: "b", ct: "c" }));
    expect(needsUnlock()).toBe(true);
    expect(hasVerifiedSession()).toBe(false);
  });
});
