import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ wallet: true, status: "SUCCESS", receipt: vi.fn(), execute: vi.fn() }));
vi.mock("@/lib/keystore", () => ({ readKeystoreMeta: () => ({ accountId: "0.0.1001", kind: "ed25519" }), unlockKeystore: async () => "synthetic-key" }));
vi.mock("@/lib/walletconnect", () => ({ connectedWallet: () => mock.wallet ? { id: "0.0.1001", wallet: "Example Wallet" } : null, getWcSigner: async () => ({ getAccountKey: () => "public" }) }));
const sdk = vi.hoisted(() => {
  class Tx {
    addHbarTransfer() { return this; } addTokenTransfer() { return this; } setTransactionMemo() { return this; } setMaxTransactionFee() { return this; }
    setScheduledTransaction() { return this; } setAdminKey() { return this; } setExpirationTime() { return this; } setWaitForExpiry() { return this; } setScheduleMemo() { return this; } setScheduleId() { return this; }
    async freezeWithSigner() { return this; }
    transactionId = "0.0.1001@1.0"; isFrozen() { return true; }
    async execute() { await mock.execute(); return { transactionId: "0.0.1001@1.0", getReceipt: mock.receipt, getReceiptWithSigner: mock.receipt }; }
    executeWithSigner() { return this.execute(); }
  }
  return { TransferTransaction: Tx, ScheduleCreateTransaction: Tx, ScheduleDeleteTransaction: Tx, Hbar: class { static fromTinybars() { return {}; } }, Timestamp: { fromDate: () => ({}) }, Long: { fromString: (v: string) => v }, PrivateKey: { fromStringED25519: () => ({ publicKey: "public" }) }, Client: { forMainnet: () => ({ setOperator() { return this; }, close() {} }), forTestnet: () => ({ setOperator() { return this; }, close() {} }) } };
});
vi.mock("@hashgraph/sdk", () => sdk);
vi.mock("@hiero-ledger/sdk", () => sdk);
import { armSwitch, deleteSchedule, sendHbar, sendToken } from "@/lib/signer";
beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); mock.receipt.mockImplementation(async () => ({ status: { toString: () => mock.status }, scheduleId: "0.0.9001" })); });
describe("Transactions need a SUCCESS receipt before Orion reports success", () => {
  for (const wallet of [true, false]) {
    for (const [action, run] of [
      ["send HBAR", () => sendHbar("0.0.1001", "0.0.2002", 2, "", "synthetic-code")],
      ["send tokens", () => sendToken("0.0.1001", "0.0.2002", "0.0.8001", 5n, "", "synthetic-code")],
      ["create a schedule", () => armSwitch("0.0.1001", "0.0.2002", 2, 30, "synthetic-code")],
      ["delete a schedule", () => deleteSchedule("0.0.1001", "0.0.9001", "synthetic-code")],
    ] as const) {
      it(`An owner cannot ${action} successfully with a failed ${wallet ? "external-wallet" : "device-key"} receipt`, async () => {
        mock.wallet = wallet; mock.status = "INVALID_SIGNATURE";
        await expect(run()).rejects.toThrow("signature rejected"); expect(mock.receipt).toHaveBeenCalledOnce();
      });
      it(`An owner can ${action} after a SUCCESS ${wallet ? "external-wallet" : "device-key"} receipt`, async () => {
        mock.wallet = wallet; mock.status = "SUCCESS";
        await run(); expect(mock.receipt).toHaveBeenCalledOnce();
      });
    }
  }
  it("An owner sees Status unknown with the transaction ID after a receipt timeout", async () => {
    mock.wallet = true; mock.receipt.mockRejectedValueOnce(new Error("Network timeout"));
    await expect(sendHbar("0.0.1001", "0.0.2002", 2, "", "")).rejects.toThrow("Status unknown · 0.0.1001@1.0");
    expect(localStorage.getItem("orion.unresolvedTransactions.v1")).toContain("0.0.1001@1.0");
  });
  it("An owner cannot retry an unresolved send after reopening Orion", async () => {
    localStorage.setItem("orion.unresolvedTransactions.v1", JSON.stringify([{ from: "0.0.1001", id: "0.0.1001@1.0" }]));
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 404 })));
    await expect(sendHbar("0.0.1001", "0.0.2002", 2, "", "")).rejects.toThrow("Retry is blocked");
    expect(mock.execute).not.toHaveBeenCalled(); vi.unstubAllGlobals();
  });

  it("An owner cannot retry a send whose reply was lost before Hedera answered", async () => {
    mock.wallet = false; mock.execute.mockRejectedValueOnce(new Error("Network timeout"));
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 404 })));
    await expect(sendHbar("0.0.1001", "0.0.2002", 2, "", "synthetic-code")).rejects.toThrow("Status unknown · 0.0.1001@1.0");
    await expect(sendHbar("0.0.1001", "0.0.2002", 2, "", "synthetic-code")).rejects.toThrow("Retry is blocked");
    expect(mock.execute).toHaveBeenCalledOnce(); vi.unstubAllGlobals();
  });
  it("An owner can retry a send that Hedera refused before accepting it", async () => {
    mock.wallet = false;
    mock.execute.mockRejectedValueOnce(Object.assign(new Error("INSUFFICIENT_PAYER_BALANCE"), { name: "PrecheckStatusError", status: "INSUFFICIENT_PAYER_BALANCE" }));
    await expect(sendHbar("0.0.1001", "0.0.2002", 2, "", "synthetic-code")).rejects.toThrow("not enough HBAR");
    expect(localStorage.getItem("orion.unresolvedTransactions.v1")).not.toContain("0.0.1001@1.0");
    await sendHbar("0.0.1001", "0.0.2002", 2, "", "synthetic-code"); expect(mock.execute).toHaveBeenCalledTimes(2);
  });
  it("An owner can send again once Hedera can no longer accept a transaction it never received", async () => {
    mock.wallet = false;
    localStorage.setItem("orion.unresolvedTransactions.v1", JSON.stringify([{ from: "0.0.1001", id: "0.0.1001@1000.0" }]));
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.includes("/blocks") ? new Response(JSON.stringify({ blocks: [{ timestamp: { to: "1186.000000000" } }] })) : new Response("", { status: 404 })));
    await sendHbar("0.0.1001", "0.0.2002", 2, "", "synthetic-code");
    expect(mock.execute).toHaveBeenCalledOnce(); vi.unstubAllGlobals();
  });
  it("An owner stays blocked while Hedera could still accept the unconfirmed transaction", async () => {
    mock.wallet = false;
    localStorage.setItem("orion.unresolvedTransactions.v1", JSON.stringify([{ from: "0.0.1001", id: "0.0.1001@1000.0" }]));
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.includes("/blocks") ? new Response(JSON.stringify({ blocks: [{ timestamp: { to: "1100.000000000" } }] })) : new Response("", { status: 404 })));
    await expect(sendHbar("0.0.1001", "0.0.2002", 2, "", "synthetic-code")).rejects.toThrow("Retry is blocked");
    expect(mock.execute).not.toHaveBeenCalled(); vi.unstubAllGlobals();
  });
});
