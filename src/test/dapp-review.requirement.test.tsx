import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TransferTransaction, AccountAllowanceApproveTransaction, AccountUpdateTransaction, ScheduleCreateTransaction, ScheduleSignTransaction } from "@hiero-ledger/sdk";
import { describe as describeTransaction, type State } from "@/lib/dapp-wallet";
const mock = vi.hoisted(() => ({ state: null as State | null }));
vi.mock("@/components/dapp-browser", () => ({ useDappWallet: () => ({ mod: {}, state: mock.state }) }));
vi.mock("@/lib/keystore", () => ({ readKeystoreMeta: () => ({ accountId: "0.0.1001" }) }));
vi.mock("@/lib/biometric", () => ({ bioEnrolled: () => false }));
vi.mock("@/lib/hedera", () => ({ hbarUsdLive: async () => 0.1 }));
import { DappApprovals } from "@/components/dapp-approvals";
afterEach(() => { cleanup(); localStorage.clear(); });
async function open(body: unknown) {
  const review = describeTransaction(body, "hedera_signAndExecuteTransaction");
  mock.state = { ready: true, error: "", sessions: [], pending: [{ kind: "request", id: 1, topic: "synthetic", dapp: "Example App", method: "hedera_signAndExecuteTransaction", raw: {}, ...review }] };
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><DappApprovals /></QueryClientProvider>);
  await waitFor(() => expect(screen.getByRole("dialog").querySelector("dd")).toHaveTextContent("0.0.1001"));
}
describe("Connected apps show transaction effects and cannot request blind signing", async () => {
  it("An owner sees every HBAR, token and NFT sender and recipient", async () => {
    await open(new TransferTransaction().addHbarTransfer("0.0.1001", -3).addHbarTransfer("0.0.2002", 1).addHbarTransfer("0.0.3003", 2).addTokenTransfer("0.0.8001", "0.0.1001", -5).addTokenTransfer("0.0.8001", "0.0.2002", 5).addNftTransfer("0.0.8002", 7, "0.0.1001", "0.0.3003"));
    expect(screen.getByText(/HBAR sender 0.0.1001/)).toBeInTheDocument();
    expect(screen.getByText(/HBAR recipient 0.0.2002/)).toBeInTheDocument();
    expect(screen.getByText(/HBAR recipient 0.0.3003/)).toBeInTheDocument();
    expect(screen.getByText(/Token 0.0.8001 sender/)).toHaveTextContent("-5 base units");
    expect(screen.getByText(/NFT 0.0.8002 #7/)).toHaveTextContent("sender 0.0.1001 → recipient 0.0.3003");
  });
  it("An owner sees an allowance spender and amount and a high-risk warning", async () => {
    await open(new AccountAllowanceApproveTransaction().approveHbarAllowance("0.0.1001", "0.0.2002", 20));
    expect(screen.getByText(/HBAR allowance: owner/)).toHaveTextContent("spender 0.0.2002");
    expect(screen.getByText(/HBAR allowance: owner/)).toHaveTextContent("20");
    expect(screen.getByRole("alert")).toHaveTextContent("High-risk");
  });
  it("An owner sees the new public key before an account update", async () => {
    const tx = new AccountUpdateTransaction().setAccountId("0.0.1001");
    Object.defineProperty(tx, "key", { value: { toString: () => "synthetic-public-key" } });
    await open(tx); expect(screen.getByText("New public key: synthetic-public-key")).toBeInTheDocument();
  });
  it("An owner sees a scheduled inner transfer before creating a schedule", async () => {
    await open(new ScheduleCreateTransaction().setScheduledTransaction(new TransferTransaction().addHbarTransfer("0.0.1001", -3).addHbarTransfer("0.0.2002", 3)));
    expect(screen.getByText("Scheduled inner transaction:")).toBeInTheDocument();
    expect(screen.getByText(/HBAR recipient 0.0.2002/)).toBeInTheDocument();
  });
  it("An owner cannot approve ScheduleSign when its inner effects are unresolved", async () => {
    await open(new ScheduleSignTransaction().setScheduleId("0.0.9001"));
    expect(screen.getByRole("alert")).toHaveTextContent("Schedule signing is disabled");
    expect(screen.getByRole("button", { name: /Approve|Wait/ })).toBeDisabled();
  });
  it("An owner sees who pays and who receives when an app asks to sign an existing schedule read from Hedera", () => {
    const resolved = { scheduleId: "0.0.9001", moves: [{ account: "0.0.1001", tinybars: -500000000n }, { account: "0.0.2002", tinybars: 500000000n }], memo: "invoice 7", expiresAt: "2027-02-01T00:00:00.000Z", body: "synthetic" };
    const review = describeTransaction(new ScheduleSignTransaction().setScheduleId("0.0.9001"), "hedera_signAndExecuteTransaction", 0, resolved);
    expect(review.preview.blocked).toBeUndefined();
    expect(review.preview).toMatchObject({ amountHbar: 5, recipient: "0.0.2002" });
    expect(review.preview.danger).toContain("scheduled transfer");
    expect(review.lines).toEqual(expect.arrayContaining(["HBAR sender 0.0.1001: -5 ℏ", "HBAR recipient 0.0.2002: 5 ℏ", "Schedule memo: invoice 7"]));
  });
  it("An owner cannot approve ScheduleSign when Hedera returned a different schedule than the app asked for", () => {
    const other = { scheduleId: "0.0.9999", moves: [{ account: "0.0.1001", tinybars: -1n }, { account: "0.0.2002", tinybars: 1n }], memo: "", expiresAt: "", body: "synthetic" };
    expect(describeTransaction(new ScheduleSignTransaction().setScheduleId("0.0.9001"), "hedera_signAndExecuteTransaction", 0, other).preview.blocked).toBe(true);
  });
  it("An owner cannot approve raw undecoded transaction bytes", async () => {
    await open(new Uint8Array([1, 2, 3]));
    expect(screen.getByRole("alert")).toHaveTextContent("Blind signing is disabled");
    expect(screen.getByRole("button", { name: /Approve|Wait/ })).toBeDisabled();
  });
});
