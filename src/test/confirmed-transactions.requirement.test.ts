import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendHbar, sendToken, sendNft } from "@/lib/signer";
import { redelegate, claimStakingRewards } from "@/lib/staking";
import { executeSwap, listTokens, type Quote } from "@/lib/swap";

const mock = vi.hoisted(() => {
  const state = { testnet: false, wallet: false, status: "SUCCESS", failKind: "", submitted: [] as string[], receipt: vi.fn(), track: vi.fn(), pending: 1234 };
  const sdk = () => {
    class Tx {
      constructor(private kind: string) {}
      addHbarTransfer() { return this; }
      addTokenTransfer() { return this; }
      addNftTransfer() { return this; }
      setAccountId() { return this; }
      setTransactionId() { return this; }
      setTransactionMemo() { return this; }
      setMaxTransactionFee() { return this; }
      setStakedNodeId() { return this; }
      setDeclineStakingReward() { return this; }
      setTokenIds() { return this; }
      approveTokenAllowance() { return this; }
      setContractId() { return this; }
      setGas() { return this; }
      setPayableAmount() { return this; }
      setFunctionParameters() { return this; }
      freezeWith() { return this; }
      freezeWithSigner() { return this; }
      sign() { return this; }
      async execute() {
        state.submitted.push(this.kind);
        const receipt = async () => { await state.receipt(); return { status: { toString: () => state.failKind === this.kind ? "INVALID_SIGNATURE" : state.status } }; };
        return { transactionId: { toString: () => "0.0.123@1.2" }, getReceipt: receipt, getReceiptWithSigner: receipt };
      }
      executeWithSigner() { return this.execute(); }
    }
    class Hbar { constructor(public amount = 0) {} static fromTinybars() { return new Hbar(); } }
    return {
      TransferTransaction: class extends Tx { constructor() { super("send"); } },
      AccountUpdateTransaction: class extends Tx { constructor() { super("update"); } },
      AccountAllowanceApproveTransaction: class extends Tx { constructor() { super("approve"); } },
      TokenAssociateTransaction: class extends Tx { constructor() { super("associate"); } },
      ContractExecuteTransaction: class extends Tx { constructor() { super("swap"); } },
      Hbar, Long: { fromString: (v: string) => v }, TransactionId: { generate: (v: string) => v },
      PrivateKey: { fromStringED25519: () => ({}), fromStringECDSA: () => ({}) },
      Client: { forMainnet: () => ({ setOperator() { return this; }, close() {} }) },
    };
  };
  return { state, sdk };
});
vi.mock("@/lib/network", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/network")>();
  return { ...actual, get IS_TESTNET() { return mock.state.testnet; } };
});
vi.mock("@hashgraph/sdk", () => mock.sdk());
vi.mock("@hiero-ledger/sdk", () => mock.sdk());
vi.mock("@/lib/keystore", () => ({ readKeystoreMeta: () => ({ accountId: "0.0.123", kind: "ed25519" }), unlockKeystore: async () => "device-key" }));
vi.mock("@/lib/walletconnect", () => ({ connectedWallet: () => mock.state.wallet ? { id: "0.0.123", wallet: "HashPack" } : null, getWcSigner: async () => mock.state.wallet ? {} : null }));
vi.mock("@/lib/nfts", () => ({ preflightNft: async () => {} }));
vi.mock("@/lib/guard", () => ({ audit: vi.fn() }));
const input = { id: "0.0.100", symbol: "TEST", name: "Test", decimals: 6 };
const output = { id: "0.0.101", symbol: "OUT", name: "Output", decimals: 6 };
const quote: Quote = { amountIn: 100n, out: 1000n, hbarValue: 0n, fee: 5n, impact: 0, hops: 1, path: [input.id, output.id], route: ["TEST", "OUT"] };
const word = (n: bigint) => n.toString(16).padStart(64, "0");
const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200 });
beforeEach(() => {
  Object.assign(mock.state, { testnet: false, wallet: false, status: "SUCCESS", failKind: "", submitted: [], pending: 1234 });
  mock.state.track.mockReset(); mock.state.receipt.mockReset();
  localStorage.clear(); window.__lovableEvents = { track: mock.state.track };
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.includes("saucerswap")) return json([{ tokenA: input, tokenB: output, tokenReserveA: "1000", tokenReserveB: "1000" }]);
    if (url.includes("contracts/call")) return json({ result: "0x" + word(32n) + word(2n) + word(100n) + word(1010n) });
    if (url.includes("allowances")) return json({ allowances: [] });
    if (url.includes("/tokens")) return json({ tokens: url.includes(input.id) ? [{ balance: 1000 }] : [] });
    if (url.includes("/transactions/")) return json({ transactions: [{ consensus_timestamp: "1.2", result: "SUCCESS", staking_reward_transfers: [] }] });
    return json({ balance: { balance: 5000000000 }, evm_address: "0x000000000000000000000000000000000000007b", pending_reward: mock.state.pending, staked_node_id: 0, decline_reward: false });
  }));
});
afterEach(() => { delete window.__lovableEvents; vi.unstubAllGlobals(); });
const actions = [
  { label: "HBAR send", kind: "send", run: () => sendHbar("0.0.123", "0.0.456", 1, "private memo", "code") },
  { label: "token send", kind: "send", run: () => sendToken("0.0.123", "0.0.456", input.id, 1n, "private memo", "code") },
  { label: "NFT send", kind: "send", run: () => sendNft("0.0.123", "0.0.456", input.id, 7, "code") },
  { label: "stake", kind: "stake", run: () => redelegate("0.0.123", 0, "code") },
  { label: "claim", kind: "claim", run: () => claimStakingRewards("0.0.123", "code") },
  { label: "swap", kind: "swap", run: async () => { await listTokens(); return executeSwap("0.0.123", input, output, quote, 0.03, "code"); } },
];

describe("Only wallet-signed transactions confirmed on Hedera count toward the weekly goal", () => {
  for (const wallet of [false, true]) {
    for (const action of actions) {
      const who = wallet ? "A connected-wallet holder" : "A device-key holder";
      it(`${who} records one confirmed ${action.label} without financial details`, async () => {
        mock.state.wallet = wallet;
        await action.run();
        expect(mock.state.track.mock.calls).toEqual([["project.transaction_confirmed", { kind: action.kind }]]);
      });
      it(`${who} does not count a failed ${action.label} receipt`, async () => {
        mock.state.wallet = wallet; mock.state.status = "INVALID_SIGNATURE";
        await expect(action.run()).rejects.toThrow();
        expect(mock.state.track).not.toHaveBeenCalled();
      });
    }
  }
  it("A holder's submitted send is not counted before its receipt arrives", async () => {
    let release: () => void = () => {};
    const receiptPending = new Promise<void>((resolve) => { release = resolve; });
    mock.state.receipt.mockImplementation(() => receiptPending);
    const sending = actions[0]!.run();
    await vi.waitFor(() => expect(mock.state.receipt).toHaveBeenCalledOnce());
    expect(mock.state.track).not.toHaveBeenCalled();
    release(); await sending;
    expect(mock.state.track).toHaveBeenCalledOnce();
  });
  for (const action of actions) {
    it(`A holder's testnet ${action.label} does not count toward the mainnet goal`, async () => {
      mock.state.testnet = true;
      await action.run(); expect(mock.state.track).not.toHaveBeenCalled();
    });
    it(`An opted-out holder's confirmed ${action.label} is not tracked`, async () => {
      localStorage.setItem("orion.analytics.optOut", "1");
      await action.run(); expect(mock.state.track).not.toHaveBeenCalled();
    });
    it(`A holder's confirmed ${action.label} stays successful when analytics throws`, async () => {
      mock.state.track.mockImplementation(() => { throw new Error("Collector unavailable"); });
      await expect(action.run()).resolves.toBeDefined();
    });
    it(`A holder's confirmed ${action.label} stays successful when analytics is absent`, async () => {
      delete window.__lovableEvents;
      await expect(action.run()).resolves.toBeDefined();
    });
  }
  it("A holder's successful swap still counts once if the service fee fails", async () => {
    mock.state.failKind = "send";
    const result = await actions[5]!.run();
    expect(result).toMatchObject({ feeTx: null });
    expect(mock.state.submitted).toEqual(["approve", "associate", "swap", "send"]);
    expect(mock.state.track.mock.calls).toEqual([["project.transaction_confirmed", { kind: "swap" }]]);
  });
  it("A holder with no pending rewards does not count or submit a claim", async () => {
    mock.state.pending = 0;
    await expect(claimStakingRewards("0.0.123", "code")).rejects.toThrow("no pending rewards");
    expect(mock.state.submitted).toEqual([]); expect(mock.state.track).not.toHaveBeenCalled();
  });
});
