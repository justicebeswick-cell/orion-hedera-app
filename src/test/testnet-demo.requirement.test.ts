import { afterEach, describe, expect, it, vi } from "vitest";
import { checkDemoSend, demoHashscan, getDemoAccount, TESTNET } from "@/lib/testnet-demo";

afterEach(() => vi.unstubAllGlobals());

describe("The practice wallet uses only Hedera's test network", () => {
  it("A visitor's practice balance is read from the test network, never from mainnet", async () => {
    const fetchMock = vi.fn(async (_url: string) => new Response(JSON.stringify({ account: "0.0.5005", balance: { balance: 10_000_000_000 } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await getDemoAccount("0x" + "ab".repeat(20))).toEqual({ id: "0.0.5005", tinybars: 10_000_000_000 });
    const url = fetchMock.mock.calls[0]![0];
    expect(url.startsWith("https://testnet.mirrornode.hedera.com/")).toBe(true);
    expect(url).not.toContain("mainnet");
    expect(TESTNET.isTestnet).toBe(true);
  });
  it("A visitor whose practice wallet has not received test HBAR yet sees no account", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
    expect(await getDemoAccount("0x" + "ab".repeat(20))).toBeNull();
  });
  it("A visitor with 100 test HBAR can send 10 but not the whole balance or to themselves", () => {
    expect(checkDemoSend("0.0.98", "10", 100, "0.0.5005")).toBeNull();
    expect(checkDemoSend("0.0.98", "100", 100, "0.0.5005")).toContain("network fee");
    expect(checkDemoSend("0.0.5005", "10", 100, "0.0.5005")).toContain("different account");
    expect(checkDemoSend("not-an-account", "10", 100, "0.0.5005")).toContain("0.0.1234");
    expect(checkDemoSend("0.0.98", "0", 100, "0.0.5005")).toContain("above zero");
  });
  it("A practice receipt opens on HashScan's test network page", () => {
    expect(demoHashscan("0.0.5005@1700000000.000000001")).toBe("https://hashscan.io/testnet/transaction/0.0.5005@1700000000.000000001");
  });
});
