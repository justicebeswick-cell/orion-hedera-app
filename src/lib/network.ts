/**
 * Single source of truth for Hedera network selection.
 *
 * Set `VITE_HEDERA_NETWORK=testnet` to run end-to-end QA on Hedera Testnet.
 * Defaults to `mainnet` so the live production wallet (`orion-hedera.app`)
 * never switches networks unexpectedly without explicit confirmation.
 */

export type HederaNetwork = "mainnet" | "testnet";

export type NetworkConfig = {
  network: HederaNetwork;
  isTestnet: boolean;
  label: string;
  mirror: string;
  hashscan: string;
  caipChainId: "hedera:mainnet" | "hedera:testnet";
};

export function resolveHederaNetwork(raw: string | undefined): NetworkConfig {
  const normalized = (raw ?? "").trim().toLowerCase();
  if (normalized === "testnet") {
    return {
      network: "testnet",
      isTestnet: true,
      label: "Hedera testnet",
      mirror: "https://testnet.mirrornode.hedera.com",
      hashscan: "https://hashscan.io/testnet",
      caipChainId: "hedera:testnet",
    };
  }
  return {
    network: "mainnet",
    isTestnet: false,
    label: "Hedera mainnet",
    mirror: "https://mainnet-public.mirrornode.hedera.com",
    hashscan: "https://hashscan.io/mainnet",
    caipChainId: "hedera:mainnet",
  };
}

export const NETWORK = resolveHederaNetwork(import.meta.env["VITE_HEDERA_NETWORK"] as string | undefined);
export const HEDERA_NETWORK = NETWORK.network;
export const IS_TESTNET = NETWORK.isTestnet;
export const NETWORK_LABEL = NETWORK.label;

/** Build a @hashgraph/sdk Client for the active network (testnet when flagged, mainnet by default). */
export function createHederaClient<R>(sdk: { Client: { forMainnet: () => R; forTestnet: () => R } }): R {
  return IS_TESTNET ? sdk.Client.forTestnet() : sdk.Client.forMainnet();
}