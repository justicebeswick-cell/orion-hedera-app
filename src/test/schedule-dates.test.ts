import { afterEach, describe, expect, it, vi } from "vitest";
import { computeOnChainDates, fetchScheduleStatus } from "@/lib/schedules";
afterEach(() => vi.unstubAllGlobals());
describe("Recurring payments keep the original monthly day", () => {
  it("A January 31 payment uses February 28 and then returns to March 31", () => {
    const first = new Date(2027, 0, 31, 12);
    const plan = computeOnChainDates(first, "monthly", { nowMs: first.getTime(), endCount: 3, endMode: "count" });
    expect(plan.dates.map((d) => [d.getMonth() + 1, d.getDate()])).toEqual([[1, 31], [2, 28], [3, 31]]);
  });
});
describe("Failed schedule status checks show Unknown", () => {
  it("A failed mirror response is Unknown rather than Pending", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 503 })));
    expect(await fetchScheduleStatus("0.0.9001")).toBe("unknown");
  });
  it("An executed schedule without a transaction result remains Unknown", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({ executed_timestamp: "1.0" })).mockResolvedValueOnce(Response.json({ transactions: [] })));
    expect(await fetchScheduleStatus("0.0.9001")).toBe("unknown");
  });
});
