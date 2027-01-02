import { describe, expect, it } from "vitest";
import { isBackSwipe, startsAtEdge } from "@/lib/swipe-back";

describe("Swiping in from the left edge goes back", () => {
  it("A person who drags right across a third of the screen from the left edge goes back", () => {
    expect(startsAtEdge(10)).toBe(true);
    expect(isBackSwipe(130, 12, 400)).toBe(true);
  });
  it("A person who flicks quickly from the left edge goes back even on a short swipe", () => {
    expect(isBackSwipe(45, 5, 60)).toBe(true);
  });
  it("A person who starts in the middle of the screen, scrolls up or down, or barely moves does not go back", () => {
    expect(startsAtEdge(160)).toBe(false);
    expect(isBackSwipe(80, 140, 300)).toBe(false);
    expect(isBackSwipe(20, 2, 400)).toBe(false);
    expect(isBackSwipe(-90, 0, 200)).toBe(false);
  });
});
