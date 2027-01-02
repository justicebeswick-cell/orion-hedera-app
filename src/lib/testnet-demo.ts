// The practice wallet: the only part of Orion that talks to Hedera's test network.
// It uses its own throwaway key, its own mirror address and its own client, and never reads or
// writes the real wallet's storage, so nothing here can touch real HBAR.
import { resolveHederaNetwork } from "./network";

export const TESTNET = resolveHederaNetwork("testnet");
export const TESTNET_FAUCET = "https://portal.hedera.com/faucet";
const KEY = "orion.demo.testnet-key";

export type DemoKey = { privHex: string; evm: string };
export type DemoAccount = { id: string; tinybars: number };
export type DemoEvent = { id: string; at: number; amount: number; other: string | null; ok: boolean };

/** A fresh practice key for this browser tab. It only ever holds test HBAR, which has no value. */
export async function loadDemoKey(): Promise<DemoKey> {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as DemoKey | null;
    if (saved && /^[0-9a-f]{64}$/.test(saved.privHex) && /^0x[0-9a-f]{40}$/.test(saved.evm)) return saved;
  } catch { /* start again */ }
  const { PrivateKey } = await import("@hashgraph/sdk");
  const pk = PrivateKey.generateECDSA();
  const made = { privHex: pk.toStringRaw(), evm: "0x" + pk.publicKey.toEvmAddress() };
  try { sessionStorage.setItem(KEY, JSON.stringify(made)); } catch { /* kept for this visit only */ }
  return made;
}

export function forgetDemoKey() {
  try { sessionStorage.removeItem(KEY); } catch { /* nothing saved */ }
}

/** The practice account once test HBAR has arrived, or null while it does not exist yet. */
export async function getDemoAccount(evm: string): Promise<DemoAccount | null> {
  const res = await fetch(`${TESTNET.mirror}/api/v1/accounts/${evm}?transactions=false`, { cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Hedera's test network could not be reached. Try again in a moment.");
  const body = (await res.json()) as { account?: string; balance?: { balance?: number } };
  if (!body.account || !/^0\.0\.\d+$/.test(body.account)) return null;
  return { id: body.account, tinybars: Number(body.balance?.balance ?? 0) };
}

export async function getDemoEvents(id: string): Promise<DemoEvent[]> {
  const res = await fetch(`${TESTNET.mirror}/api/v1/transactions?account.id=${id}&limit=10&order=desc&transactiontype=cryptotransfer`, { cache: "no-store" });
  if (!res.ok) throw new Error("Recent practice activity could not be loaded.");
  const body = (await res.json()) as { transactions?: { transaction_id: string; consensus_timestamp: string; result: string; transfers?: { account: string; amount: number }[] }[] };
  return (body.transactions ?? []).map((tx) => {
    const mine = tx.transfers?.find((t) => t.account === id)?.amount ?? 0;
    const other = tx.transfers?.filter((t) => t.account !== id && Math.sign(t.amount) === -Math.sign(mine)).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))[0]?.account ?? null;
    return { id: tx.transaction_id, at: Number(tx.consensus_timestamp) * 1000, amount: mine, other, ok: tx.result === "SUCCESS" };
  });
}

/** Room left for the network fee on a practice send. */
export const DEMO_FEE_RESERVE = 0.5;

export function checkDemoSend(to: string, amount: string, balanceHbar: number, self: string): string | null {
  const recipient = to.trim();
  if (!/^0\.0\.\d{1,12}$/.test(recipient)) return "Enter a Hedera account like 0.0.1234.";
  if (recipient === self) return "Choose a different account from your practice wallet.";
  if (!/^\d+(\.\d{1,8})?$/.test(amount.trim())) return "Enter an amount such as 1 or 2.5.";
  const value = Number(amount);
  if (!(value > 0)) return "Enter an amount above zero.";
  if (value > balanceHbar - DEMO_FEE_RESERVE) return `Leave ${DEMO_FEE_RESERVE} test HBAR for the network fee.`;
  return null;
}

/** Sends test HBAR on Hedera testnet and waits for the network's receipt. */
export async function demoSend(key: DemoKey, from: string, to: string, amount: string): Promise<string> {
  const sdk = await import("@hashgraph/sdk");
  const client = sdk.Client.forTestnet().setOperator(from, sdk.PrivateKey.fromStringECDSA(key.privHex));
  try {
    const value = sdk.Hbar.fromString(amount.trim());
    const response = await new sdk.TransferTransaction()
      .addHbarTransfer(from, value.negated())
      .addHbarTransfer(to.trim(), value)
      .setTransactionMemo("Orion practice send")
      .setMaxTransactionFee(new sdk.Hbar(1))
      .execute(client);
    const receipt = await response.getReceipt(client);
    if (receipt.status.toString() !== "SUCCESS") throw new Error(receipt.status.toString());
    return response.transactionId.toString();
  } catch (e) {
    throw new Error(`The practice send did not go through: ${e instanceof Error ? e.message : "unknown error"}`);
  } finally { client.close(); }
}

export function demoHashscan(transactionId: string) {
  return `${TESTNET.hashscan}/transaction/${transactionId}`;
}
