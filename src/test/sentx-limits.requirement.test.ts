import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_RARITY_READS, sentxRarities, sentxRead } from "@/lib/sentx.server";
import * as marketFunctions from "@/lib/sentx.functions";

const page = (token: string) => ({ success: true, total: 1, nfts: [{ serialId: 1, tokenAddress: token, rarityRank: 1, rarityPct: 0.01 }] });
const fetcher = vi.fn(async (input: URL | string) => Response.json(page(new URL(String(input)).searchParams.get("token") ?? "")));

beforeEach(() => { vi.stubEnv("SENTX_API_KEY", "test-only"); vi.stubGlobal("fetch", fetcher); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); fetcher.mockClear(); });

describe("One visitor's request can only cause a few SentX requests", () => {
  it("A visitor naming 24 different collections causes at most eight SentX requests", async () => {
    await sentxRarities(Array.from({ length: 24 }, (_, index) => ({ token: `0.0.${1000 + index}`, serial: 1 })));
    expect(fetcher.mock.calls.length).toBeLessThanOrEqual(MAX_RARITY_READS);
    expect(MAX_RARITY_READS).toBe(8);
  });
  it("A caller cannot raise the allowance above the fixed ceiling", async () => {
    await sentxRarities(Array.from({ length: 24 }, (_, index) => ({ token: `0.0.${2000 + index}`, serial: 1 })), 500);
    expect(fetcher.mock.calls.length).toBeLessThanOrEqual(8);
  });
  it("A visitor cannot call the removed open rarity lookup", () => {
    expect(marketFunctions).not.toHaveProperty("getSentxRarities");
  });
  it("A second visitor asking for the same collection reuses the shared answer instead of asking SentX again", async () => {
    const stored = new Map<string, string>();
    vi.stubGlobal("caches", { default: {
      match: async (key: string) => (stored.has(key) ? new Response(stored.get(key)) : undefined),
      put: async (key: string, response: Response) => { stored.set(key, await response.text()); },
    } });
    const params = { token: "0.0.3000", limit: 200, page: 1, sortBy: "serial", sortDirection: "ASC" };
    await sentxRead("token/nfts", params);
    await sentxRead("token/nfts", params);
    await sentxRarities([{ token: "0.0.3000", serial: 1 }]);
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it("A buyer's purchase check is always read fresh from SentX", async () => {
    vi.stubGlobal("caches", { default: { match: async () => new Response(JSON.stringify({ stale: true })), put: async () => {} } });
    await sentxRead("token/nft", { token: "0.0.3000", serial: 1 });
    expect(fetcher).toHaveBeenCalledOnce();
  });
});
