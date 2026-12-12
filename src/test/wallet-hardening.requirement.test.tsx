import { describe, it, expect, beforeEach } from "vitest";
import { riskOf, verifyOf } from "@/lib/dapp-wallet";
import { unlockWaitMs, FREE_ATTEMPTS, unlockKeystore } from "@/lib/keystore";

describe("Risky app requests show a red warning before signing", () => {
  it("An allowance approval from an app is flagged as high risk", () => {
    expect(riskOf("AccountAllowanceApprove")).toMatch(/permission to spend/);
  });
  it("An account key update from an app is flagged as high risk", () => {
    expect(riskOf("AccountUpdate")).toMatch(/keys/);
  });
  it("A plain transfer is not flagged as high risk", () => {
    expect(riskOf("Transfer")).toBeUndefined();
  });
  it("A known phishing site is reported as a scam and a verified site as verified", () => {
    expect(verifyOf({ verified: { isScam: true, validation: "VALID" } })).toBe("scam");
    expect(verifyOf({ verified: { validation: "VALID" } })).toBe("verified");
    expect(verifyOf({ verified: { validation: "INVALID" } })).toBe("mismatch");
  });
});

describe("Repeated wrong unlock codes slow down further attempts", () => {
  beforeEach(() => localStorage.clear());
  it("The first five wrong codes have no wait, then waits double", () => {
    expect(unlockWaitMs(FREE_ATTEMPTS - 1)).toBe(0);
    expect(unlockWaitMs(FREE_ATTEMPTS)).toBe(30_000);
    expect(unlockWaitMs(FREE_ATTEMPTS + 1)).toBe(60_000);
  });
  it("An owner who has used up the free tries is told to wait", async () => {
    localStorage.setItem("aurion.keystore", JSON.stringify({ v: 2, salt: "", iv: "", ct: "" }));
    localStorage.setItem("orion.unlock.attempts", JSON.stringify({ n: FREE_ATTEMPTS, at: Date.now() }));
    await expect(unlockKeystore("123456")).rejects.toThrow(/Too many wrong codes/);
  });
});
