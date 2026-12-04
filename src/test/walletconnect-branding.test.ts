import { expect, it, vi } from "vitest";
import { WALLET_CONNECTION_ICON } from "@/lib/themed-icon";

const state = vi.hoisted(() => ({ metadata: null as { icons: string[] } | null }));
vi.mock("@hiero-ledger/sdk", () => ({ LedgerId: { MAINNET: "mainnet", TESTNET: "testnet" } }));
vi.mock("@hashgraph/hedera-wallet-connect", () => ({
  DAppConnector: class {
    constructor(metadata: { icons: string[] }) { state.metadata = metadata; }
    async init() {}
  },
  HederaJsonRpcMethod: {},
  HederaSessionEvent: { ChainChanged: "chain", AccountsChanged: "accounts" },
  HederaChainId: { Mainnet: "mainnet", Testnet: "testnet" },
}));

it("passes the current installed artwork to the wallet connection preview", async () => {
  const { getConnector } = await import("@/lib/walletconnect");
  await getConnector();
  expect(state.metadata?.icons).toEqual([new URL(WALLET_CONNECTION_ICON, window.location.origin).href]);
  expect(state.metadata?.icons[0]).toContain("/theme-icons/v56/default-512-maskable.png");
});