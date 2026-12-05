import { afterEach, describe, expect, it, vi } from "vitest";
import { getRewards } from "@/lib/staking";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("Staking reward history", () => {
  it("requests the complete 30-day period rather than the latest 25 payments", async () => {
    vi.spyOn(Date, "now").mockReturnValue(1807038720000);
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ rewards: [], links: { next: null } }) });
    vi.stubGlobal("fetch", fetcher);
    await getRewards("0.0.123", 30);
    const url = new URL(String(fetcher.mock.calls[0]?.[0]));
    expect(url.searchParams.getAll("timestamp")).toEqual(["gte:1804446720", "lte:1807038720"]);
  });

  it("includes payments on every page of the requested period", async () => {
    const payments = Array.from({ length: 100 }, (_, i) => ({ amount: 100000000, timestamp: `${1807000000 - i}.0` }));
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ rewards: payments, links: { next: "/api/v1/accounts/0.0.123/rewards?limit=100&timestamp=lt:1806999901" } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ rewards: [{ amount: 50000000, timestamp: "1806999900.0" }], links: { next: null } }) }));
    const rewards = await getRewards("0.0.123", 30);
    expect(rewards.reduce((sum, r) => sum + r.amount, 0)).toBe(10050000000);
  });
});