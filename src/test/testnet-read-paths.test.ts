import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { resolveHederaNetwork } from "@/lib/network";
import { MIRROR, HASHSCAN } from "@/lib/hedera";

const MAINNET_HARDCODES = [
  "https://mainnet-public.mirrornode.hedera.com",
  "https://hashscan.io/mainnet",
];

describe("read paths follow the configured Hedera network", () => {
  it("exposes testnet mirror and HashScan URLs from the network config", () => {
    const testnet = resolveHederaNetwork("testnet");
    expect(testnet.mirror).toBe("https://testnet.mirrornode.hedera.com");
    expect(testnet.hashscan).toBe("https://hashscan.io/testnet");
    expect(MIRROR).toBe(resolveHederaNetwork(undefined).mirror);
    expect(HASHSCAN).toBe(resolveHederaNetwork(undefined).hashscan);
  });

  it("does not hardcode mainnet hosts in remaining client and server read paths", () => {
    const files = [
      "src/components/aurion.tsx",
      "src/routes/vault.tsx",
      "src/lib/ai/ask.server.ts",
      "src/lib/ai/studio.server.ts",
      "src/lib/portfolio-history.server.ts",
      "src/components/token-studio.tsx",
      "src/lib/dapp-wallet.ts",
      "src/lib/swap.ts",
    ];
    for (const file of files) {
      const source = readFileSync(resolve(file), "utf8");
      for (const host of MAINNET_HARDCODES) {
        expect(source, `${file} still hardcodes ${host}`).not.toContain(host);
      }
    }
    const swap = readFileSync(resolve("src/lib/swap.ts"), "utf8");
    expect(swap).toContain("0.0.19264");
    expect(swap).toContain("0.0.15058");
    expect(swap).toContain("test-api.saucerswap.finance");
  });
});
