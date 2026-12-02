import { describe, expect, it } from "vitest";
import { resolveHederaNetwork } from "./network";

describe("Hedera network configuration flag", () => {
  it("defaults safely to Hedera mainnet when unset or unrecognized", () => {
    expect(resolveHederaNetwork(undefined)).toEqual({
      network: "mainnet",
      isTestnet: false,
      label: "Hedera mainnet",
      mirror: "https://mainnet-public.mirrornode.hedera.com",
      hashscan: "https://hashscan.io/mainnet",
      caipChainId: "hedera:mainnet",
    });
    expect(resolveHederaNetwork("mainnet").isTestnet).toBe(false);
    expect(resolveHederaNetwork("other").network).toBe("mainnet");
  });

  it("switches mirror node, HashScan, and WalletConnect chain ID when VITE_HEDERA_NETWORK=testnet", () => {
    expect(resolveHederaNetwork("testnet")).toEqual({
      network: "testnet",
      isTestnet: true,
      label: "Hedera testnet",
      mirror: "https://testnet.mirrornode.hedera.com",
      hashscan: "https://hashscan.io/testnet",
      caipChainId: "hedera:testnet",
    });
    expect(resolveHederaNetwork(" TESTNET ").isTestnet).toBe(true);
  });
});