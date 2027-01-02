import { MIRROR } from "./hedera";
import { isHbarRecipient, isNewWalletAlias, normalizeRecipient } from "./recipient";

/** Send limits, recipient screening and the local audit log. All device-side. */

export type Limits = { perSend: number; perDay: number };
const LIMITS = "aurion.limits";
const AUDIT = "aurion.audit";
const BLOCK = "aurion.blocklist";
export const DEFAULT_LIMITS: Limits = { perSend: 1000, perDay: 5000 };

export function getLimits(): Limits {
  try { return { ...DEFAULT_LIMITS, ...JSON.parse(localStorage.getItem(LIMITS) ?? "{}") }; } catch { return DEFAULT_LIMITS; }
}
export function setLimits(l: Limits) {
  localStorage.setItem(LIMITS, JSON.stringify(l));
  audit({ action: "limits", detail: `Per send ${l.perSend} ℏ · per day ${l.perDay} ℏ`, ok: true });
}

export type AuditEntry = { at: string; action: string; detail: string; ok: boolean; txId?: string; hcs?: { topic: string; seq: string } };
export function readAudit(): AuditEntry[] {
  try { return JSON.parse(localStorage.getItem(AUDIT) ?? "[]"); } catch { return []; }
}
export function audit(e: Omit<AuditEntry, "at">) {
  const all = [{ at: new Date().toISOString(), ...e }, ...readAudit()].slice(0, 200);
  localStorage.setItem(AUDIT, JSON.stringify(all));
}

/**
 * Completed HBAR sends live in their own rolling ledger, apart from the display
 * log, so clearing the activity log cannot reset the daily spending cap.
 * Only the last 24 hours are kept — the window the cap measures.
 */
export type SendRecord = { at: string; from: string; amount: number; txId?: string };
const LEDGER = "aurion.sendLedger";
const DAY = 86_400_000;

function keepRecent(rows: SendRecord[]): SendRecord[] {
  const since = Date.now() - DAY;
  return rows
    .filter((r) => r && typeof r.from === "string" && typeof r.at === "string" && Number.isFinite(r.amount) && new Date(r.at).getTime() > since)
    .slice(0, 500);
}

/** Carry still-recent sends out of the display log the first time the ledger opens. */
function seedFromAudit(): SendRecord[] {
  return readAudit()
    .filter((a) => a.action === "send" && a.ok)
    .map((a) => {
      const from = a.detail.split(" → ")[0]?.trim();
      const amount = Number(a.detail.match(/ ([\d.]+) ℏ/)?.[1] ?? NaN);
      return from && Number.isFinite(amount) ? { at: a.at, from, amount, ...(a.txId ? { txId: a.txId } : {}) } : null;
    })
    .filter((r): r is SendRecord => r !== null);
}

export function readSendLedger(): SendRecord[] {
  let raw: string | null = null;
  try { raw = localStorage.getItem(LEDGER); } catch { return []; }
  if (raw !== null) {
    try { return keepRecent(JSON.parse(raw) as SendRecord[]); } catch { /* fall through and re-seed */ }
  }
  const seeded = keepRecent(seedFromAudit());
  try { localStorage.setItem(LEDGER, JSON.stringify(seeded)); } catch { /* a full device still enforces from memory */ }
  return seeded;
}

/** Record a send that completed on Hedera. A storage failure never undoes the send. */
export function recordSend(r: { from: string; amount: number; txId?: string }) {
  try {
    const all = [{ at: new Date().toISOString(), from: r.from, amount: r.amount, ...(r.txId ? { txId: r.txId } : {}) }, ...readSendLedger()];
    localStorage.setItem(LEDGER, JSON.stringify(keepRecent(all)));
  } catch { /* a full or blocked device must not undo a confirmed send */ }
}

/** Your own blocklist, on top of the built-in screen. */
export function readBlocklist(): string[] {
  try { return JSON.parse(localStorage.getItem(BLOCK) ?? "[]"); } catch { return []; }
}
export function setBlocklist(ids: string[]) { localStorage.setItem(BLOCK, JSON.stringify(ids)); }

/** Hedera accounts flagged publicly. Extend as screening sources are added. */
const SCREEN_LIST = new Set<string>([]);

function sentToday(from: string): number {
  return readSendLedger().reduce((s, r) => (r.from === from ? s + r.amount : s), 0);
}

/**
 * HBAR this account really sent in the last 24 hours, read from Hedera. This
 * counts sends from other devices, connected apps and scheduled payments that
 * ran, which the device ledger alone cannot see. Returns null when Hedera
 * cannot be read, so the caller falls back to the device ledger.
 */
export async function sentTodayOnChain(from: string, nowMs = Date.now()): Promise<number | null> {
  const since = ((nowMs - DAY) / 1000).toFixed(9);
  let path: string | null = `/api/v1/transactions?account.id=${encodeURIComponent(from)}&transactiontype=CRYPTOTRANSFER&result=success&type=debit&timestamp=gte:${since}&order=desc&limit=100`;
  let tinybars = 0;
  try {
    for (let page = 0; page < 3 && path; page++) {
      const r: Response = await fetch(`${MIRROR}${path}`);
      if (!r.ok) return null;
      const j: { transactions?: { transaction_id?: unknown; charged_tx_fee?: unknown; transfers?: { account?: unknown; amount?: unknown }[] }[]; links?: { next?: string | null } } = await r.json();
      for (const tx of j.transactions ?? []) {
        let out = 0;
        for (const t of tx.transfers ?? []) if (t.account === from && typeof t.amount === "number" && t.amount < 0) out -= t.amount;
        const paidFee = typeof tx.transaction_id === "string" && tx.transaction_id.startsWith(`${from}-`) && typeof tx.charged_tx_fee === "number" ? tx.charged_tx_fee : 0;
        tinybars += Math.max(0, out - paidFee);
      }
      path = j.links?.next ?? null;
    }
  } catch { return null; }
  return tinybars / 1e8;
}

/** Returns null when the send may go, or a reason naming the failing check. */
export async function checkSend(from: string, to: string, amount: number, options: { allowNewAccount?: boolean } = {}): Promise<string | null> {
  const dest = normalizeRecipient(to, true);
  if (!dest || !isHbarRecipient(to)) return "Recipient check: enter a Hedera account ID or a 0x wallet address.";
  if (!Number.isFinite(amount) || amount <= 0) return "Transfer amount: enter a positive HBAR amount.";
  const l = getLimits();
  if (dest === from) return "Recipient check: cannot send to yourself.";
  if (amount > l.perSend) return `Send limit: ${amount} ℏ is over your ${l.perSend} ℏ per-send cap.`;
  // The larger of the device ledger and Hedera's own record, so neither a cleared device nor a very recent send is missed.
  const today = Math.max(sentToday(from), (await sentTodayOnChain(from)) ?? 0);
  if (today + amount > l.perDay) return `Daily limit: ${today} ℏ already sent today, cap is ${l.perDay} ℏ.`;
  const blocked = (value: string) => SCREEN_LIST.has(value) || readBlocklist().some((id) => id.toLowerCase() === value.toLowerCase());
  if (blocked(dest)) return `Screening: ${dest} is on the blocked list.`;
  const r = await fetch(`${MIRROR}/api/v1/accounts/${dest}?limit=1`).catch(() => null);
  if (!r) return "Hedera unreachable";
  if (r.status === 404) return options.allowNewAccount && isNewWalletAlias(dest) ? null : `Recipient check: ${dest} does not exist on mainnet.`;
  if (!r.ok) return "Recipient check: mainnet verification unavailable. Try again.";
  let a;
  try { a = await r.json(); } catch { return "Recipient check: mainnet verification unavailable. Try again."; }
  if (!a || typeof a.account !== "string") return "Recipient check: mainnet verification unavailable. Try again.";
  if (a.account === from) return "Recipient check: cannot send to yourself.";
  if (blocked(a.account) || (a.evm_address && blocked(a.evm_address))) return `Screening: ${a.account} is on the blocked list.`;
  if (a.deleted) return `Recipient check: ${dest} is deleted.`;
  if (a.receiver_sig_required) return `Recipient check: ${dest} must co-sign incoming transfers. Not supported.`;
  return null;
}
