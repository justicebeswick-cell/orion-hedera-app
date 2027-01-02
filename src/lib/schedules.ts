/**
 * Scheduled & recurring payment helpers, storage, reminders, and Hedera limits.
 */
import { MIRROR } from "./hedera";

export type Freq = "once" | "daily" | "weekly" | "monthly";
export type EndMode = "none" | "count" | "until";
export type ScheduleStatus = "pending" | "executed" | "failed" | "canceled" | "unknown";

export type SchedPay = {
  scheduleId: string;
  to: string;
  amount: number;
  at: string;
  memo: string;
  series?: string | undefined;
  txId: string;
  remindHours?: number | undefined;
};

export type Series = {
  id: string;
  to: string;
  amount: number;
  memo: string;
  freq: Exclude<Freq, "once">;
  next: string;
  endMode?: EndMode | undefined;
  endCount?: number | undefined;
  endDate?: string | undefined;
  scheduledCount?: number | undefined;
  monthDay?: number | undefined;
  remindHours?: number | undefined;
};

export type SchedStore = { pays: SchedPay[]; series: Series[] };

export const SCHED_KEY = "aurion.scheduled";

/**
 * Verified Hedera mainnet HIP-423 scheduled transaction limits.
 * Hedera allows up to 62 days max expiration; Orion uses a 60-day buffer
 * so clock skew never causes a transaction to be rejected at submission.
 */
export const HEDERA_SCHEDULE_LIMITS = Object.freeze({
  protocolMaxDays: 62,
  windowDays: 60,
  minLeadMinutes: 10,
  maxBatchCount: 12,
  memoMaxLength: 60,
  typicalFeeHbar: 0.1,
  maxFeeHbar: 5,
});

export function readSched(): SchedStore {
  try {
    if (typeof localStorage === "undefined") return { pays: [], series: [] };
    return { pays: [], series: [], ...JSON.parse(localStorage.getItem(SCHED_KEY) ?? "{}") };
  } catch {
    return { pays: [], series: [] };
  }
}

export function writeSched(v: SchedStore) {
  try {
    localStorage.setItem(SCHED_KEY, JSON.stringify(v));
  } catch {
    /* storage unavailable */
  }
}

export function stepDate(d: Date, f: Exclude<Freq, "once">, monthDay = d.getDate()): Date {
  const n = new Date(d);
  if (f === "daily") n.setDate(n.getDate() + 1);
  else if (f === "weekly") n.setDate(n.getDate() + 7);
  else { n.setDate(1); n.setMonth(n.getMonth() + 1); const last = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate(); n.setDate(Math.min(monthDay, last)); }
  return n;
}

export function scheduleHorizon(nowMs = Date.now()): number {
  return nowMs + HEDERA_SCHEDULE_LIMITS.windowDays * 86_400_000;
}

/**
 * Compute occurrences starting at `first` that fit inside Hedera's 60-day window,
 * respecting optional end count or end date and batch cap.
 */
export function computeOnChainDates(
  first: Date,
  freq: Freq,
  opts: {
    endMode?: EndMode | undefined;
    endCount?: number | undefined;
    endDate?: string | undefined;
    alreadyScheduled?: number | undefined;
    monthDay?: number | undefined;
    nowMs?: number | undefined;
  } = {},
): { dates: Date[]; nextAfter: Date | null; remainingAfter: number | null } {
  const nowMs = opts.nowMs ?? Date.now();
  const maxMs = scheduleHorizon(nowMs);
  const endMs =
    opts.endMode === "until" && opts.endDate
      ? new Date(`${opts.endDate}T23:59:59`).getTime()
      : null;
  const already = opts.alreadyScheduled ?? 0;
  const maxTotal =
    opts.endMode === "count" && opts.endCount && opts.endCount > 0 ? Math.max(0, opts.endCount - already) : null;

  const dates: Date[] = [];
  let d = new Date(first);
  while (d.getTime() <= maxMs && dates.length < HEDERA_SCHEDULE_LIMITS.maxBatchCount) {
    if (endMs !== null && d.getTime() > endMs) break;
    if (maxTotal !== null && dates.length >= maxTotal) break;
    dates.push(d);
    if (freq === "once") break;
    d = stepDate(d, freq, opts.monthDay ?? first.getDate());
  }

  if (freq === "once" || dates.length === 0) {
    return { dates, nextAfter: null, remainingAfter: 0 };
  }
  const candidate = stepDate(dates[dates.length - 1]!, freq, opts.monthDay ?? first.getDate());
  const hitEndDate = endMs !== null && candidate.getTime() > endMs;
  const hitEndCount = maxTotal !== null && dates.length >= maxTotal;
  if (hitEndDate || hitEndCount) {
    return { dates, nextAfter: null, remainingAfter: 0 };
  }
  const remainingAfter = maxTotal !== null ? Math.max(0, maxTotal - dates.length) : null;
  return { dates, nextAfter: candidate, remainingAfter };
}

/** Plain-English summary for a scheduled or recurring payment. */
export function describeScheduleSummary(opts: {
  amount: number;
  freq: Freq;
  firstDate: Date | null;
  endMode?: EndMode | undefined;
  endCount?: number | undefined;
  endDate?: string | undefined;
}): string {
  const amtText = Number.isFinite(opts.amount) && opts.amount > 0 ? `${opts.amount} HBAR` : "HBAR";
  if (opts.freq === "once") {
    if (!opts.firstDate) return `Sends ${amtText} once on your chosen date`;
    const d = opts.firstDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    return `Sends ${amtText} once on ${d}`;
  }
  const cadence = opts.freq === "daily" ? "every day" : opts.freq === "weekly" ? "every week" : "every month";
  if (opts.endMode === "until" && opts.endDate) {
    const end = new Date(`${opts.endDate}T00:00:00`);
    if (!Number.isNaN(end.getTime())) {
      const label = end.toLocaleDateString("en-US", { month: "short", year: "numeric" });
      return `Sends ${amtText} ${cadence} until ${label}`;
    }
  }
  if (opts.endMode === "count" && opts.endCount && opts.endCount > 0) {
    return `Sends ${amtText} ${cadence} for ${opts.endCount} payment${opts.endCount === 1 ? "" : "s"}`;
  }
  return `Sends ${amtText} ${cadence} until you stop it`;
}

/** Fetch normalized status for a Hedera schedule ID from the mirror node. */
export async function fetchScheduleStatus(scheduleId: string): Promise<ScheduleStatus> {
  try {
    const r = await fetch(`${MIRROR}/api/v1/schedules/${scheduleId}`);
    if (!r.ok) return "unknown";
    const j = await r.json();
    if (j.deleted) return "canceled";
    if (j.executed_timestamp) {
      const tx = await fetch(`${MIRROR}/api/v1/transactions?timestamp=${j.executed_timestamp}`);
      if (!tx.ok) return "unknown";
      const t = await tx.json();
      const result = t?.transactions?.[0]?.result;
      return !result ? "unknown" : result === "SUCCESS" ? "executed" : "failed";
    }
    return "pending";
  } catch { return "unknown"; }
}

/** Payments whose reminder window is currently active (due within `remindHours`). */
export function upcomingReminders(
  pays: SchedPay[],
  statuses: Record<string, ScheduleStatus> | undefined,
  nowMs = Date.now(),
): SchedPay[] {
  return pays
    .filter((p) => {
      const hrs = p.remindHours ?? 24;
      if (hrs <= 0) return false;
      const st = statuses?.[p.scheduleId] ?? "pending";
      if (st !== "pending") return false;
      const diff = new Date(p.at).getTime() - nowMs;
      return diff > 0 && diff <= hrs * 3_600_000;
    })
    .sort((a, b) => a.at.localeCompare(b.at));
}
/* ── Finding this wallet's schedules on Hedera (new device, or an unclear result) ── */

export type OnChainSchedule = {
  scheduleId: string;
  to: string;
  amount: number;
  at: string;
  memo: string;
  kind: "payment" | "legacy";
};
export type Discovery = { found: OnChainSchedule[]; unreadable: number; complete: boolean };

const ORION_PAYMENT_MEMO = "orion:v1 scheduled";
const ORION_LEGACY_MEMO = "orion:v1 legacy";

type Field = { no: number; wire: number; value: bigint; bytes: Uint8Array };

/** Minimal protobuf reader: every field of one message, or null when the bytes are malformed. */
function readFields(buf: Uint8Array): Field[] | null {
  const out: Field[] = [];
  let i = 0;
  const varint = (): bigint | null => {
    let shift = 0n;
    let v = 0n;
    for (let n = 0; n < 10; n++) {
      const b = buf[i++];
      if (b === undefined) return null;
      v |= BigInt(b & 0x7f) << shift;
      if (!(b & 0x80)) return v;
      shift += 7n;
    }
    return null;
  };
  while (i < buf.length) {
    const tag = varint();
    if (tag === null) return null;
    const no = Number(tag >> 3n);
    const wire = Number(tag & 7n);
    if (wire === 0) {
      const value = varint();
      if (value === null) return null;
      out.push({ no, wire, value, bytes: new Uint8Array() });
    } else if (wire === 2) {
      const len = varint();
      if (len === null || i + Number(len) > buf.length) return null;
      out.push({ no, wire, value: 0n, bytes: buf.subarray(i, i + Number(len)) });
      i += Number(len);
    } else return null;
  }
  return out;
}

function readAccount(bytes: Uint8Array): string | null {
  const f = readFields(bytes);
  if (!f || f.some((x) => x.wire !== 0 || x.no < 1 || x.no > 3)) return null; // aliases are not accepted
  const part = (no: number) => f.find((x) => x.no === no)?.value ?? 0n;
  return `${part(1)}.${part(2)}.${part(3)}`;
}

/**
 * Read a scheduled transaction body and accept it only when it moves HBAR and
 * nothing else: no tokens, NFTs, allowances, aliases or other transaction types.
 * Returns every sender and recipient, or null when anything cannot be read.
 */
export function decodeHbarMoves(bodyBase64: string): { account: string; tinybars: bigint }[] | null {
  let raw: Uint8Array;
  try {
    raw = Uint8Array.from(atob(bodyBase64.replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
  const body = readFields(raw);
  if (!body || body.some((f) => ![1, 2, 9].includes(f.no))) return null;
  const transfers = body.filter((f) => f.no === 9);
  if (transfers.length !== 1 || transfers[0]!.wire !== 2) return null;
  const crypto = readFields(transfers[0]!.bytes);
  if (!crypto || crypto.length !== 1 || crypto[0]!.no !== 1 || crypto[0]!.wire !== 2) return null;
  const list = readFields(crypto[0]!.bytes);
  if (!list || list.length < 2 || list.some((f) => f.no !== 1 || f.wire !== 2)) return null;
  const moves: { account: string; tinybars: bigint }[] = [];
  for (const entry of list) {
    const f = readFields(entry.bytes);
    if (!f || f.some((x) => x.no === 3 && x.value !== 0n) || f.some((x) => x.no > 3)) return null;
    const acct = f.find((x) => x.no === 1 && x.wire === 2);
    const amt = f.find((x) => x.no === 2 && x.wire === 0);
    if (!acct || !amt) return null;
    const account = readAccount(acct.bytes);
    if (!account) return null;
    moves.push({ account, tinybars: (amt.value >> 1n) ^ -(amt.value & 1n) }); // sint64 zigzag
  }
  if (moves.some((m) => m.tinybars === 0n) || moves.reduce((sum, m) => sum + m.tinybars, 0n) !== 0n) return null;
  return moves;
}

/** Exactly one HBAR payment from `owner` to one other account, or null. */
export function decodeHbarPayment(bodyBase64: string, owner: string): { to: string; tinybars: bigint } | null {
  const moves = decodeHbarMoves(bodyBase64);
  if (!moves || moves.length !== 2) return null;
  const from = moves.find((m) => m.tinybars < 0n);
  const to = moves.find((m) => m.tinybars > 0n);
  if (!from || !to || from.account !== owner || to.account === owner) return null;
  return { to: to.account, tinybars: to.tinybars };
}

const secondsToMs = (t: unknown) => (typeof t === "string" ? Math.floor(Number(t) * 1000) : NaN);

/**
 * List the schedules this account created with Orion that Hedera still holds.
 * Ownership is taken from Hedera (creator and payer), never from the memo alone.
 * `complete` is false when the lookup failed or stopped early; callers must then
 * say so instead of treating a short list as the whole truth.
 */
export async function discoverSchedules(owner: string, nowMs = Date.now()): Promise<Discovery> {
  const found: OnChainSchedule[] = [];
  let unreadable = 0;
  const oldest = nowMs - (HEDERA_SCHEDULE_LIMITS.protocolMaxDays + 1) * 86_400_000;
  let path: string | null = `/api/v1/schedules?account.id=${encodeURIComponent(owner)}&order=desc&limit=100`;
  try {
    for (let page = 0; page < 6 && path; page++) {
      const r: Response = await fetch(`${MIRROR}${path}`);
      if (!r.ok) return { found, unreadable, complete: false };
      const j: { schedules?: Record<string, unknown>[]; links?: { next?: string | null } } = await r.json();
      const rows = j.schedules ?? [];
      let reachedOld = false;
      for (const s of rows) {
        if (secondsToMs(s["consensus_timestamp"]) < oldest) { reachedOld = true; continue; }
        const memo = typeof s["memo"] === "string" ? s["memo"] : "";
        const kind = memo === ORION_LEGACY_MEMO ? "legacy" : memo.startsWith(ORION_PAYMENT_MEMO) ? "payment" : null;
        if (!kind) continue;
        if (s["creator_account_id"] !== owner || s["payer_account_id"] !== owner) continue;
        if (s["deleted"] || s["executed_timestamp"]) continue;
        const atMs = secondsToMs(s["expiration_time"]);
        if (!Number.isFinite(atMs) || atMs <= nowMs) continue;
        const scheduleId = typeof s["schedule_id"] === "string" ? s["schedule_id"] : "";
        const pay = typeof s["transaction_body"] === "string" ? decodeHbarPayment(s["transaction_body"], owner) : null;
        if (!scheduleId || !pay || s["wait_for_expiry"] !== true) { unreadable++; continue; }
        found.push({
          scheduleId,
          to: pay.to,
          amount: Number(pay.tinybars) / 1e8,
          at: new Date(atMs).toISOString(),
          memo: kind === "payment" ? memo.slice(ORION_PAYMENT_MEMO.length).replace(/^ · /, "") : "",
          kind,
        });
      }
      path = reachedOld ? null : (j.links?.next ?? null);
    }
  } catch {
    return { found, unreadable, complete: false };
  }
  return { found, unreadable, complete: path === null };
}

/** Add payments Hedera holds that this device has no record of. Existing records are left untouched. */
export function mergeDiscovered(store: SchedStore, found: OnChainSchedule[]): { store: SchedStore; added: SchedPay[] } {
  const known = new Set(store.pays.map((p) => p.scheduleId));
  const added = found
    .filter((f) => f.kind === "payment" && !known.has(f.scheduleId))
    .map((f): SchedPay => ({ scheduleId: f.scheduleId, to: f.to, amount: f.amount, at: f.at, memo: f.memo, txId: "" }));
  return added.length ? { store: { ...store, pays: [...store.pays, ...added] }, added } : { store, added };
}
