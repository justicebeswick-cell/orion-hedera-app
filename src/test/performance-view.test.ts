import { describe, expect, it } from "vitest";
import { balanceDelta, clampChipX, performanceTab, plotPerformanceChart, readRangeCache, writeRangeCache } from "@/lib/performance-view";

describe("Performance screen helpers", () => {
  it("defaults the timeframe to the past week", () => {
    expect(performanceTab(undefined).period).toBe("Past week");
    expect(performanceTab("1D").period).toBe("Past day");
  });
  it("reports the dollar move across a range", () => {
    expect(balanceDelta([{ at: 1, value: 10 }, { at: 2, value: 9.89 }])).toBeCloseTo(-0.11);
    expect(balanceDelta([{ at: 1, value: 10 }])).toBeNull();
  });
  it("plots a full-bleed series with high, low, and a starting baseline", () => {
    const plot = plotPerformanceChart([
      { at: 1, value: 10 },
      { at: 2, value: 14 },
      { at: 3, value: 8 },
      { at: 4, value: 11 },
    ], 390, 195);
    expect(plot).not.toBeNull();
    expect(plot?.high.value).toBe(14);
    expect(plot?.low.value).toBe(8);
    expect(plot?.baselineY).toBeGreaterThan(0);
    expect(plot?.line.startsWith("M")).toBe(true);
  });
  it("keeps High and Low chips inside the screen", () => {
    expect(clampChipX(4, 80, 390)).toBe(8);
    expect(clampChipX(388, 80, 390)).toBe(302);
  });
  it("stores the last series for a timeframe so a later visit can paint immediately", () => {
    writeRangeCache("0.0.123", "1W", [{ at: 1, value: 4.5 }, { at: 2, value: 4.4 }]);
    expect(readRangeCache("0.0.123", "1W")).toEqual([{ at: 1, value: 4.5 }, { at: 2, value: 4.4 }]);
    expect(readRangeCache("0.0.123", "1D")).toEqual([]);
  });
});
