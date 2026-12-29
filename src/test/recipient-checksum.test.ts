import { describe, expect, it } from "vitest";
import { parseQrRecipient } from "@/lib/recipient";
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
});

describe("HBAR amounts stay in integer tinybars", () => {
  it("rounds to 8 decimal places without binary float drift", () => {
    expect(hbarToTinybars(1.1)).toBe("110000000");
    expect(hbarToTinybars(0.00000001)).toBe("1");
  });
});
