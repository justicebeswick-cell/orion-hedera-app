import { NETWORK } from "./network";
const KEY = "orion.unresolvedTransactions.v1";
type Pending = { from: string; id: string };
function read(): Pending[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]") as Pending[]; } catch { return []; }
}
function save(rows: Pending[]) { localStorage.setItem(KEY, JSON.stringify(rows)); }
const remember = (from: string, id: string) => save([...read().filter((row) => row.id !== id), { from, id }]);
const forget = (id: string) => save(read().filter((row) => row.id !== id));

/** Hedera accepts a transaction for at most 180 seconds after the start time inside its ID. */
const VALID_SECONDS = 185;

/**
 * True only when Hedera's own record has moved past the last moment this
 * transaction could have been accepted. Uses the network's clock, never the device's.
 */
async function expiredUnseen(id: string): Promise<boolean> {
  const start = Number(/@(\d+)\./.exec(id)?.[1] ?? NaN);
  if (!Number.isFinite(start)) return false;
  try {
    const response = await fetch(`${NETWORK.mirror}/api/v1/blocks?limit=1&order=desc`, { cache: "no-store" });
    if (!response.ok) return false;
    const latest = Number((await response.json()).blocks?.[0]?.timestamp?.to);
    return Number.isFinite(latest) && latest > start + VALID_SECONDS;
  } catch { return false; }
}

export async function requireResolvedTransactions(from: string) {
  for (const pending of read().filter((row) => row.from === from)) {
    let result: string | undefined;
    let absent = false;
    try {
      const id = pending.id.replace("@", "-").replace(/\.(\d+)$/, "-$1");
      const response = await fetch(`${NETWORK.mirror}/api/v1/transactions/${encodeURIComponent(id)}`, { cache: "no-store" });
      if (response.ok) result = (await response.json()).transactions?.[0]?.result;
      else absent = response.status === 404;
    } catch { /* Unknown is not failure or permission to retry. */ }
    // Hedera never recorded it and can no longer accept it, so it did not happen.
    if (!result && absent && await expiredUnseen(pending.id)) { forget(pending.id); continue; }
    if (!result || result === "UNKNOWN") throw new Error(`Status unknown · ${pending.id}. Retry is blocked. Check this transaction on Hedera, then try Check status again. If Hedera never received it, retry unlocks by itself after about three minutes.`);
    forget(pending.id);
  }
}

/** A refusal that proves the transaction was not accepted, so trying again cannot pay twice. */
function refused(error: unknown): boolean {
  const e = error as { name?: string; status?: { toString(): string }; message?: string } | null;
  const status = e?.status?.toString() ?? "";
  if (e?.name === "PrecheckStatusError" && status) return status !== "DUPLICATE_TRANSACTION" && status !== "UNKNOWN" && status !== "OK";
  return /user rejected|rejected by user|user cancel|cancelled by user|canceled by user|user denied|request rejected/i.test(e?.message ?? "");
}

/**
 * Save the transaction's public ID before it leaves the device. If the reply is
 * lost, the ID stays on record and a second attempt is blocked until Hedera
 * shows what happened. Never stores signing secrets.
 */
export async function trackedSubmit<R>(from: string, tx: { transactionId?: { toString(): string } | null }, submit: () => Promise<R> | R): Promise<R> {
  let id: string | undefined;
  try { id = tx.transactionId?.toString(); } catch { /* sent without early tracking */ }
  if (!id) return submit();
  remember(from, id);
  try { return await submit(); }
  catch (error) {
    if (refused(error)) { forget(id); throw error; }
    throw new Error(`Status unknown · ${id}. Retry is blocked until Hedera confirms the result.`);
  }
}

type Sendable = { execute: (client: any) => any; isFrozen?: () => boolean; freezeWith?: (client: any) => unknown; transactionId?: { toString(): string } | null }; // eslint-disable-line @typescript-eslint/no-explicit-any
/** Device-key submission: fix the transaction ID first, record it, then send. */
export function sendTracked<T extends Sendable>(from: string, client: Parameters<T["execute"]>[0], tx: T): ReturnType<T["execute"]> {
  if (tx.isFrozen?.() === false) tx.freezeWith?.(client);
  return trackedSubmit(from, tx, () => tx.execute(client)) as ReturnType<T["execute"]>;
}

/** Save the public transaction ID before waiting for a receipt; never store signing secrets. */
export async function confirmedReceipt<T extends { status: { toString(): string } }>(from: string, response: { transactionId: { toString(): string } }, receipt: () => Promise<T>): Promise<T> {
  const id = response.transactionId.toString();
  remember(from, id);
  let result: T;
  try { result = await receipt(); }
  catch { throw new Error(`Status unknown · ${id}. Retry is blocked until Hedera confirms the result.`); }
  const status = result.status.toString();
  if (!status || status === "UNKNOWN") throw new Error(`Status unknown · ${id}. Retry is blocked until Hedera confirms the result.`);
  forget(id);
  if (status !== "SUCCESS") throw new Error(status);
  return result;
}
