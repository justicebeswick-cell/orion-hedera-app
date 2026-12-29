import { describe, expect, it } from "vitest";
import { parseQrRecipient, parseTypedAccountId, isHbarRecipient } from "@/lib/recipient";
import { checksummedAccountId } from "@/lib/hip15";
import { hbarToTinybars } from "@/lib/hbar-amount";

describe("Hedera recipient parsing", () => {
  it("accepts a valid HIP-15 checksum and strips it for signing", () => {
    const labeled = checksummedAccountId("0.0.800");
    expect(parseQrRecipient(`hedera:${labeled}`)).toBe("0.0.800");
  });

  it("rejects a mistyped checksum instead of silently dropping it", () => {
    expect(parseQrRecipient("0.0.800-aaaaa")).toBeNull();
  });

  it("still accepts an account ID without a checksum", () => {
    expect(parseQrRecipient("0.0.800")).toBe("0.0.800");
  });

  it("accepts and verifies a typed checksummed address", () => {
    const labeled = checksummedAccountId("0.0.800");
    expect(parseTypedAccountId(labeled)).toBe("0.0.800");
    expect(isHbarRecipient(labeled)).toBe(true);
    expect(parseTypedAccountId("0.0.800-aaaaa")).toBeNull();
    expect(isHbarRecipient("0.0.800-aaaaa")).toBe(false);
  });
});

describe("HBAR amounts stay in integer tinybars", () => {
  it("parses decimal strings without binary float drift", () => {
    expect(hbarToTinybars("1.1")).toBe("110000000");
    expect(hbarToTinybars("0.00000001")).toBe("1");
    expect(hbarToTinybars(1.1)).toBe("110000000");
    expect(hbarToTinybars(0.00000001)).toBe("1");
  });
});
