import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchWalletChainHistory } from "@/lib/portfolio-history.server";

afterEach(() => vi.restoreAllMocks());

describe("Minute market history", () => {
  it("combines genuine minute closes with historical account balances", async () => {
    const now = 1_800_000_000_000;
    const minute = Math.floor(now / 60_000) * 60_000;
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      let body: unknown = {};
      if (url.includes("/accounts/")) body = { created_timestamp: String((now - 10 * 86_400_000) / 1000), balance: { balance: 100_000_000_000 } };
      else if (url.includes("/balances?")) body = { balances: [{ balance: 100_000_000_000 }] };
      else if (url.includes("interval=1&")) body = { result: { HBARUSD: [[(minute - 120_000) / 1000, 0, 0, 0, "0.05"], [(minute - 60_000) / 1000, 0, 0, 0, "0.051"]] } };
      else if (url.includes("interval=60")) body = { result: { HBARUSD: [[(now - 2 * 3_600_000) / 1000, 0, 0, 0, "0.049"]] } };
      return new Response(JSON.stringify(body), { status: 200 });
    });
    const history = await fetchWalletChainHistory("0.0.800", now);
    expect(history?.points).toContainEqual({ at: minute - 120_000, value: 50 });
    expect(history?.points).toContainEqual({ at: minute - 60_000, value: 51 });
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("interval=1&since="), expect.anything());
  });
});