import { afterEach, describe, expect, it, vi } from "vitest";
import { executeSwap, feeIsPriced, TREASURY, type Quote } from "@/lib/swap";

const sent = vi.hoisted(() => ({ count: 0 }));
vi.mock("@/lib/signer", () => ({ signMode: () => ({ kind: "device" }), deviceKey: async () => ({}) }));
vi.mock("@hashgraph/sdk", () => ({ Client: { forMainnet: () => ({ setOperator() { sent.count++; return this; }, close() {} }) } }));
const input = { id: "0.0.100", symbol: "TEST", name: "Test", decimals: 6 };
const output = { id: "0.0.101", symbol: "OUT", name: "Output", decimals: 6 };
const unpriced: Quote = { amountIn: 100n, out: 1000n, hbarValue: 0n, fee: 0n, impact: 0, hops: 1, path: [input.id, output.id], route: ["TEST", "OUT"] };
const json = (value: unknown) => new Response(JSON.stringify(value), { status: 200 });
afterEach(() => vi.unstubAllGlobals());

describe("A swap is blocked when its service fee cannot be priced", () => {
  it("An owner cannot sign a swap whose HBAR value is unavailable", async () => {
    sent.count = 0;
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url.includes("allowances")) return json({ allowances: [] });
      if (url.includes("/tokens")) return json({ tokens: [{ balance: 1000 }] });
      return json({ balance: { balance: 5000000000 } });
    }));
    await expect(executeSwap("0.0.123", input, output, unpriced, 0.03, "")).rejects.toThrow("Swap paused");
    expect(sent.count).toBe(0);
  });
  it("An owner can swap when the service fee has an HBAR value", () => {
    expect(feeIsPriced("0.0.123", { fee: 5n })).toBe(true);
  });
  it("The treasury account, which pays no service fee, is not blocked by a missing price", () => {
    expect(feeIsPriced(TREASURY, { fee: 0n })).toBe(true);
  });
});
