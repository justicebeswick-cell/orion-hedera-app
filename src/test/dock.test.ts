import { describe, expect, it } from "vitest";
import { resolveDock } from "@/lib/preferences";

describe("tab bar position", () => {
  it("uses the side rail when chosen on a tablet-width screen", () => expect(resolveDock("side", 1024, 0, 0)).toBe("side"));
  it("keeps the bottom bar when chosen", () => expect(resolveDock("bottom", 382, 0, 60)).toBe("bottom"));
  it("never shows the side rail on a folded phone-width screen, even with a right inset", () => {
    expect(resolveDock("auto", 340, 0, 44)).toBe("bottom");
    expect(resolveDock("side", 340, 0, 44)).toBe("bottom");
    expect(resolveDock("auto", 382, 0, 44)).toBe("bottom");
  });
  it("auto keeps the bottom bar on normal phones", () => expect(resolveDock("auto", 390, 0, 0)).toBe("bottom"));
  it("auto keeps the bottom bar for symmetric landscape insets", () => expect(resolveDock("auto", 430, 47, 47)).toBe("bottom"));
  it("auto can use the side rail on a wide inner display with a right-only inset", () => {
    expect(resolveDock("auto", 900, 0, 44)).toBe("side");
  });
});
