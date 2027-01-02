import { NETWORK } from "./network";
const KEY = "orion.unresolvedTransactions.v1";
type Pending = { from: string; id: string };
function read(): Pending[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]") as Pending[]; } catch { return []; }
}
function save(rows: Pending[]) { localStorage.setItem(KEY, JSON.stringify(rows)); }
export async function requireResolvedTransactions(from: string) {
  for (const pending of read().filter((row) => row.from === from)) {
    let result: string | undefined;
    try {
      const id = pending.id.replace("@", "-").replace(/\.(\d+)$/, "-$1");
      const response = await fetch(`${NETWORK.mirror}/api/v1/transactions/${encodeURIComponent(id)}`);
      if (response.ok) result = (await response.json()).transactions?.[0]?.result;
    } catch { /* Unknown is not failure or permission to retry. */ }
    if (!result || result === "UNKNOWN") throw new Error(`Status unknown · ${pending.id}. Retry is blocked. Check this transaction on Hedera, then try Check status again.`);
    save(read().filter((row) => row.id !== pending.id));
  }
}
/** Save the public transaction ID before waiting for a receipt; never store signing secrets. */
export async function confirmedReceipt<T extends { status: { toString(): string } }>(from: string, response: { transactionId: { toString(): string } }, receipt: () => Promise<T>): Promise<T> {
  const id = response.transactionId.toString();
  save([...read().filter((row) => row.id !== id), { from, id }]);
  let result: T;
  try { result = await receipt(); }
  catch { throw new Error(`Status unknown · ${id}. Retry is blocked until Hedera confirms the result.`); }
  const status = result.status.toString();
  if (!status || status === "UNKNOWN") throw new Error(`Status unknown · ${id}. Retry is blocked until Hedera confirms the result.`);
  save(read().filter((row) => row.id !== id));
  if (status !== "SUCCESS") throw new Error(status);
  return result;
}
