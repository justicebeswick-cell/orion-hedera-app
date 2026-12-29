import { describe, expect, it } from "vitest";
import { detectNftImageType } from "@/lib/nft-media";

describe("NFT upload magic-byte checks", () => {
  it("accepts real PNG, JPEG, GIF and WEBP signatures", () => {
    expect(
      detectNftImageType(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])),
    ).toBe("image/png");
    expect(detectNftImageType(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(detectNftImageType(Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]))).toBe(
      "image/gif",
    );
    expect(
      detectNftImageType(
        Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]),
      ),
    ).toBe("image/webp");
  });

  it("rejects a text payload even if the caller claims it is a PNG", () => {
    expect(detectNftImageType(new TextEncoder().encode("<script>alert(1)</script>"))).toBeNull();
  });
});
