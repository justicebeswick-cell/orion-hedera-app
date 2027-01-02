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