import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bell, Calendar, CalendarClock, Info, List, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel, Label, SignButton } from "@/components/aurion";
import { HbarLogo } from "@/components/hbar";
import { EmptyBalancePrompt } from "@/components/empty-balance";
import { FirstTimeTip } from "@/components/first-time-tip";
import { RecipientField } from "@/components/contacts";
import { ScheduleCalendar } from "@/components/schedule-calendar";
import { HASHSCAN } from "@/lib/hedera";
import { parseTypedAccountId } from "@/lib/recipient";
import { armSwitch, deleteSchedule } from "@/lib/signer";
import { audit, checkSend } from "@/lib/guard";
import {
  HEDERA_SCHEDULE_LIMITS,
  computeOnChainDates,
  describeScheduleSummary,
  discoverSchedules,
  mergeDiscovered,
  fetchScheduleStatus,
  readSched,
  scheduleHorizon,
  upcomingReminders,
  writeSched,
  type EndMode,
  type Freq,
  type SchedPay,
  type SchedStore,
  type ScheduleStatus,
} from "@/lib/schedules";

const STATUS_STYLE: Record<ScheduleStatus, { label: string; cls: string }> = {
  unknown: { label: "Unknown", cls: "bg-secondary text-muted-foreground" },
  pending: { label: "Pending", cls: "bg-primary/15 text-signal" },
  executed: { label: "Executed", cls: "bg-success/15 text-success" },
  failed: { label: "Failed", cls: "bg-destructive/15 text-destructive" },
  canceled: { label: "Canceled", cls: "bg-secondary text-muted-foreground" },
};

const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const dayKey = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function ConfirmMonthDay({ series, onConfirm }: { series: Series; onConfirm: (day: number) => void }) {
  const [day, setDay] = useState(String(new Date(series.next).getDate()));
  const n = Number(day);
  const valid = Number.isInteger(n) && n >= 1 && n <= 31;
  return (
    <div className="card-surface mt-4 p-3">
      <p className="text-sm">
        Your monthly {series.amount} ℏ to <span className="font-mono">{series.to}</span> was set up before Orion saved its payment day. Confirm the day of the month it should pay on before scheduling more payments.
      </p>
      <label className="mt-3 block text-xs">Day of the month (1–31)
        <input aria-label="Day of the month" inputMode="numeric" value={day} onChange={(e) => setDay(e.target.value.replace(/\D/g, "").slice(0, 2))} className="mt-1 h-11 w-24 rounded-md border border-border bg-transparent px-3 text-sm" />
      </label>
      <p className="mt-2 text-xs text-muted-foreground">Shorter months pay on their last day.</p>
      <Button className="mt-3" size="sm" disabled={!valid} onClick={() => onConfirm(n)}>Confirm payment day</Button>
    </div>
  );
}

export function SchedulePanel({ id, tinybar }: { id: string; tinybar: number | null }) {
  const [to, setTo] = useState("");
  const [amt, setAmt] = useState("");
  const [memo, setMemo] = useState("");
  const [freq, setFreq] = useState<Freq>("once");
  const [when, setWhen] = useState("");
  const [endMode, setEndMode] = useState<EndMode>("none");
  const [endCount, setEndCount] = useState("6");
  const [endDate, setEndDate] = useState("");
  const [remindHours, setRemindHours] = useState<number>(24);
  const [view, setView] = useState<"timeline" | "calendar">("timeline");
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [editing, setEditing] = useState<SchedPay | null>(null);
  const [editAmt, setEditAmt] = useState("");
  const [editWhen, setEditWhen] = useState("");
  const [editMemo, setEditMemo] = useState("");
  const [data, setData] = useState<SchedStore>({ pays: [], series: [] });
  const [recovery, setRecovery] = useState("");
  const [progress, setProgress] = useState("");
  const [notifState, setNotifState] = useState<string>("unsupported");

  useEffect(() => {
    setData(readSched());
    if (typeof window !== "undefined" && "Notification" in window) {
      setNotifState(Notification.permission);
    }
  }, []);
  const save = (v: SchedStore) => {
    writeSched(v);
    setData(v);
  };

  const statuses = useQuery({
    queryKey: ["sched-status", data.pays.map((p) => p.scheduleId).join()],
    queryFn: async () =>
      Object.fromEntries(await Promise.all(data.pays.map(async (p) => [p.scheduleId, await fetchScheduleStatus(p.scheduleId)] as const))),
    enabled: data.pays.length > 0,
    refetchInterval: 30_000,
  });

  // Hedera is the record of truth: payments made on another device, or whose
  // confirmation never reached this one, are found there and added to the list.
  const onChain = useQuery({
    queryKey: ["sched-discover", id],
    queryFn: () => discoverSchedules(id),
    refetchInterval: 60_000,
  });
  const [restored, setRestored] = useState(0);
  useEffect(() => {
    if (!onChain.data) return;
    const merged = mergeDiscovered(readSched(), onChain.data.found);
    if (!merged.added.length) return;
    writeSched(merged.store);
    setData(merged.store);
    setRestored((count) => count + merged.added.length);
  }, [onChain.data]);

  const min = new Date(Date.now() + HEDERA_SCHEDULE_LIMITS.minLeadMinutes * 60_000);
  const max = new Date(scheduleHorizon());
  const at = when ? new Date(when) : null;
  const n = Number(amt);
  const dest = parseTypedAccountId(to) ?? "";
  const parsedCount = Number(endCount);
  const validEnd =
    freq === "once" ||
    endMode === "none" ||
    (endMode === "count" && Number.isInteger(parsedCount) && parsedCount >= 1 && parsedCount <= 120) ||
    (endMode === "until" && !!endDate && (!at || new Date(`${endDate}T23:59:59`) >= at));
  const ok = !!dest && dest !== id && n > 0 && !!at && at >= min && at <= max && validEnd;

  const plan = at
    ? computeOnChainDates(at, freq, { endMode, endCount: parsedCount, endDate })
    : { dates: [], nextAfter: null, remainingAfter: 0 };
  const summary = describeScheduleSummary({ amount: n, freq, firstDate: at, endMode, endCount: parsedCount, endDate });

  const scheduleAll = async (dates: Date[], payTo: string, amount: number, note: string, pass: string, series?: string, remind = remindHours) => {
    const made: SchedPay[] = [];
    for (const [i, d] of dates.entries()) {
      setProgress(`Scheduling payment ${i + 1} of ${dates.length}…`);
      const days = (d.getTime() - Date.now()) / 86_400_000;
      let r;
      try { r = await armSwitch(id, payTo, amount, days, pass, `orion:v1 scheduled${note ? " · " + note.slice(0, 60) : ""}`); } catch (error) { setProgress(""); setRecovery(`${made.length} payment(s) confirmed before this failure. Orion is checking Hedera for any payment that was created without a confirmation; wait for that check before retrying the batch.`); void onChain.refetch(); throw error; }
      made.push({ scheduleId: r.scheduleId, to: payTo, amount, at: r.expiry, memo: note, series, txId: r.txId, remindHours: remind });
      // Save every confirmed schedule immediately so partial batches remain cancelable.
      const current = readSched();
      save({ ...current, pays: [...current.pays.filter((p) => p.scheduleId !== r.scheduleId), made[made.length - 1]!] });
      audit({ action: "schedule", detail: `${amount} ℏ → ${payTo} on ${new Date(r.expiry).toLocaleString()} · ${r.scheduleId}`, ok: true, txId: r.txId });
    }
    setProgress("");
    return made;
  };

  const upcoming = [...data.pays]
    .filter((p) => new Date(p.at).getTime() > Date.now() - 86_400_000 * 14)
    .sort((a, b) => a.at.localeCompare(b.at));
  const visiblePays = selectedDay ? upcoming.filter((p) => dayKey(p.at) === selectedDay) : upcoming;
  const dueSeries = data.series.filter((s) => new Date(s.next).getTime() <= scheduleHorizon());
  const reminders = upcomingReminders(data.pays, statuses.data);

  const enableNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const res = await Notification.requestPermission();
    setNotifState(res);
  };

  const startEdit = (p: SchedPay) => {
    setEditing(p);
    setEditAmt(String(p.amount));
    setEditWhen(localInput(new Date(p.at)));
    setEditMemo(p.memo);
  };

  return (
    <Panel className="vault-payments-tool">
      {recovery && <p role="alert" className="mb-3 text-sm text-destructive">{recovery}</p>}
      {restored > 0 && (
        <p role="status" className="mb-3 rounded-xl border border-border/70 bg-secondary/30 p-3 text-xs text-foreground">
          Found {restored} scheduled payment{restored === 1 ? "" : "s"} on Hedera that this device had no record of. {restored === 1 ? "It is" : "They are"} listed below and can be cancelled here. Repeat settings are not stored on Hedera, so set a repeat up again if you want more payments after these.
        </p>
      )}
      {(onChain.isError || (onChain.data && !onChain.data.complete)) && (
        <div role="alert" className="mb-3 rounded-xl border border-border/70 bg-secondary/30 p-3 text-xs text-foreground">
          <p>Orion could not finish checking Hedera for scheduled payments made on another device. The list below may be incomplete.</p>
          <Button type="button" variant="outline" size="sm" className="mt-2" disabled={onChain.isFetching} onClick={() => void onChain.refetch()}>
            {onChain.isFetching ? "Checking Hedera…" : "Check Hedera again"}
          </Button>
        </div>
      )}
      {!!onChain.data?.unreadable && (
        <p role="status" className="mb-3 rounded-xl border border-border/70 bg-secondary/30 p-3 text-xs text-foreground">
          {onChain.data.unreadable} scheduled action{onChain.data.unreadable === 1 ? "" : "s"} from this wallet could not be read as a simple HBAR payment, so {onChain.data.unreadable === 1 ? "it is" : "they are"} not listed here.{" "}
          <a className="text-signal" target="_blank" rel="noreferrer" href={`${HASHSCAN}/account/${id}`}>Review this account on HashScan</a>.
        </p>
      )}
      <div className="vault-tool-heading"><span className="vault-tool-icon"><CalendarClock size={23} /></span><div><h2>Plan a payment</h2><p>One-time or recurring</p></div><span className="vault-network">Mainnet</span></div>
      <FirstTimeTip tip="schedule" />
      <p className="mb-3 text-xs text-muted-foreground">
        Pick a date or repeating schedule and Hedera sends the HBAR automatically — even if this app is closed.
      </p>

      {reminders.length > 0 && (
        <div className="mb-4 rounded-xl border border-primary/40 bg-primary/10 p-3 text-xs">
          <p className="flex items-center gap-1.5 font-medium text-foreground">
            <Bell size={14} className="text-signal" />
            Upcoming payment reminder ({reminders.length})
          </p>
          <ul className="mt-1.5 space-y-1 text-muted-foreground">
            {reminders.map((r) => (
              <li key={r.scheduleId} className="tnum">
                {r.amount} ℏ to <span className="font-mono">{r.to}</span> on {new Date(r.at).toLocaleString()}
              </li>
            ))}
          </ul>
        </div>
      )}

      {tinybar === 0 ? (
        <EmptyBalancePrompt
          title="Add HBAR to schedule payments"
          description="Scheduling a payment requires HBAR in your wallet for the transfer and a small network fee (~0.1 ℏ)."
        />
      ) : (
        <div className="vault-payment-form space-y-4">
          <RecipientField value={to} onChange={setTo} self={id} />
          <div className="relative">
            <input aria-label="Scheduled payment amount in HBAR" className="field vault-payment-amount tnum pr-10" inputMode="decimal" placeholder="0.00" value={amt} onChange={(e) => setAmt(e.target.value)} />
            <HbarLogo size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
          </div>
          <div className="vault-segment" role="group" aria-label="Payment frequency">
            {(["once", "daily", "weekly", "monthly"] as const).map((f) => (
              <Button variant="ghost"
                key={f}
                type="button"
                onClick={() => setFreq(f)}
                aria-pressed={freq === f} className="capitalize"
              >
                {f === "once" ? "One time" : f}
              </Button>
            ))}
          </div>
          <div>
            <p className="mb-1 text-xs text-muted-foreground">{freq === "once" ? "Send on" : "First payment on"}</p>
            <input aria-label="Payment date and time" type="datetime-local" className="field tnum" min={localInput(min)} max={localInput(max)} value={when} onChange={(e) => setWhen(e.target.value)} />
          </div>

          {freq !== "once" && (
            <div className="space-y-2 rounded-xl border border-border/80 p-3">
              <p className="text-xs font-medium text-foreground">When should it end?</p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ["none", "No end"],
                    ["count", "After count"],
                    ["until", "End date"],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setEndMode(mode)}
                    className={`rounded-lg border px-2 py-1.5 text-xs ${
                      endMode === mode ? "border-primary bg-primary/15 text-foreground" : "border-border text-muted-foreground"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {endMode === "count" && (
                <input
                  type="number"
                  min={1}
                  max={120}
                  className="field tnum"
                  placeholder="Number of payments (e.g. 12)"
                  value={endCount}
                  onChange={(e) => setEndCount(e.target.value)}
                />
              )}
              {endMode === "until" && (
                <input type="date" className="field tnum" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              )}
            </div>
          )}

          <input className="field" maxLength={HEDERA_SCHEDULE_LIMITS.memoMaxLength} placeholder="Note, like Rent or Allowance (optional)" value={memo} onChange={(e) => setMemo(e.target.value)} />

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 px-3 py-2 text-xs">
            <label className="flex items-center gap-2 text-muted-foreground">
              <Bell size={13} className="text-signal" />
              <span>Reminder</span>
              <select
                aria-label="Reminder timing"
                value={remindHours}
                onChange={(e) => setRemindHours(Number(e.target.value))}
                className="rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground"
              >
                <option value={24}>24 hours before</option>
                <option value={72}>3 days before</option>
                <option value={0}>Off</option>
              </select>
            </label>
            {notifState === "default" && (
              <button type="button" onClick={enableNotifications} className="text-signal underline underline-offset-4">
                Enable alerts
              </button>
            )}
          </div>

          {(n > 0 || at) && (
            <p className="rounded-xl bg-secondary/50 px-3 py-2 text-xs font-medium text-foreground">{summary}</p>
          )}

          {at && (at < min || at > max) && (
            <p className="text-xs text-destructive">
              Pick a time between {HEDERA_SCHEDULE_LIMITS.minLeadMinutes} minutes and {HEDERA_SCHEDULE_LIMITS.windowDays} days from now.
            </p>
          )}
          {progress && <p className="animate-pulse text-xs text-signal">{progress}</p>}

          <SignButton
            accountId={id}
            disabled={!ok}
            verb={ok ? (freq === "once" ? `Schedule ${n} ℏ` : `Start ${freq} ${n} ℏ`) : "Schedule"}
            review={ok ? {
              action: freq === "once" ? "Schedule HBAR payment" : `Start ${freq} recurring payment (${plan.dates.length} now)`,
              amount: `${n} ℏ${freq !== "once" ? ` × ${plan.dates.length}` : ""}`,
              amountHbar: n * plan.dates.length,
              recipient: dest,
              feeHbar: HEDERA_SCHEDULE_LIMITS.typicalFeeHbar * plan.dates.length,
              note: memo || undefined,
            } : undefined}
            run={async (pass) => {
              const block = await checkSend(id, dest, n);
              if (block) throw new Error(block);
              const sid = freq === "once" ? undefined : crypto.randomUUID();
              const made = await scheduleAll(plan.dates, dest, n, memo, pass, sid, remindHours);
              const cur = readSched();
              const nextSeries =
                sid && freq !== "once" && plan.nextAfter
                  ? [
                      ...cur.series,
                      {
                        id: sid,
                        to: dest,
                        amount: n,
                        memo,
                        freq,
                        next: plan.nextAfter.toISOString(),
                        endMode,
                        endCount: endMode === "count" ? parsedCount : undefined,
                        endDate: endMode === "until" ? endDate : undefined,
                        scheduledCount: made.length,
                        monthDay: at?.getDate(),
                        remindHours,
                      },
                    ]
                  : cur.series;
              save({ pays: cur.pays, series: nextSeries });
              setAmt("");
              setWhen("");
              setMemo("");
              return made[0]!.txId;
            }}
            done={() => <p className="font-semibold text-success">Scheduled on Hedera</p>}
          />
        </div>
      )}

      <div className="mt-4 rounded-xl border border-border/70 bg-secondary/30 p-3 text-xs text-muted-foreground">
        <p className="flex items-center gap-1.5 font-medium text-foreground">
          <Info size={13} className="text-signal" />
          Hedera scheduled payment limits
        </p>
        <p className="mt-1 leading-relaxed">
          Hedera holds scheduled transactions for up to {HEDERA_SCHEDULE_LIMITS.protocolMaxDays} days (Orion schedules up to{" "}
          {HEDERA_SCHEDULE_LIMITS.windowDays} days ahead, up to {HEDERA_SCHEDULE_LIMITS.maxBatchCount} at once). Repeating plans
          past {HEDERA_SCHEDULE_LIMITS.windowDays} days schedule the upcoming window now and prompt you here to approve the next
          batch. Typical network fee is ~{HEDERA_SCHEDULE_LIMITS.typicalFeeHbar} ℏ each; keep enough HBAR in your wallet on
          execution day.
        </p>
      </div>

      {dueSeries.map((s) => {
        // Plans saved before Orion kept the payment day cannot be renewed on a guessed date: the owner confirms it first.
        if (s.freq === "monthly" && s.monthDay == null) {
          return <ConfirmMonthDay key={s.id} series={s} onConfirm={(day) => { const cur = readSched(); save({ pays: cur.pays, series: cur.series.map((x) => (x.id === s.id ? { ...x, monthDay: day } : x)) }); }} />;
        }
        const batch = computeOnChainDates(new Date(s.next), s.freq, {
          endMode: s.endMode,
          endCount: s.endCount,
          endDate: s.endDate,
          alreadyScheduled: s.scheduledCount ?? 0,
          monthDay: s.monthDay,
        });
        if (!batch.dates.length) return null;
        return (
          <div key={s.id} className="card-surface mt-4 p-3">
            <p className="text-sm">
              Your {s.freq} {s.amount} ℏ to <span className="font-mono">{s.to}</span> has {batch.dates.length} more payment
              {batch.dates.length === 1 ? "" : "s"} ready inside the {HEDERA_SCHEDULE_LIMITS.windowDays}-day window.
            </p>
            <div className="mt-2">
              <SignButton
                accountId={id}
                verb="Schedule next batch"
                review={{
                  action: `Schedule next ${batch.dates.length} recurring payment${batch.dates.length === 1 ? "" : "s"}`,
                  amount: `${s.amount} ℏ × ${batch.dates.length}`,
                  amountHbar: s.amount * batch.dates.length,
                  recipient: s.to,
                  feeHbar: HEDERA_SCHEDULE_LIMITS.typicalFeeHbar * batch.dates.length,
                  note: s.memo || undefined,
                }}
                run={async (pass) => {
                  const made = await scheduleAll(batch.dates, s.to, s.amount, s.memo, pass, s.id, s.remindHours ?? 24);
                  const cur = readSched();
                  const updatedSeries = batch.nextAfter
                    ? cur.series.map((x) =>
                        x.id === s.id
                          ? { ...x, next: batch.nextAfter!.toISOString(), scheduledCount: (x.scheduledCount ?? 0) + made.length }
                          : x,
                      )
                    : cur.series.filter((x) => x.id !== s.id);
                  save({ pays: cur.pays, series: updatedSeries });
                  return made[0]!.txId;
                }}
                done={() => <p className="font-semibold text-success">Next batch scheduled.</p>}
              />
            </div>
          </div>
        );
      })}

      {data.series.length > 0 && (
        <div className="mt-4 space-y-1.5">
          <p className="text-xs uppercase tracking-widest text-muted-foreground">Active repeating series</p>
          {data.series.map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-2 rounded-lg border border-border/60 px-3 py-2 text-xs">
              <div className="min-w-0">
                <p className="font-medium text-foreground">
                  {describeScheduleSummary({ amount: s.amount, freq: s.freq, firstDate: new Date(s.next), endMode: s.endMode, endCount: s.endCount, endDate: s.endDate })}
                </p>
                <p className="text-muted-foreground">
                  To <span className="font-mono">{s.to}</span>
                  {s.memo && ` · ${s.memo}`}
                </p>
              </div>
              <button
                type="button"
                className="shrink-0 text-xs text-destructive"
                onClick={() => {
                  if (confirm("Stop repeating? Payments already scheduled on Hedera stay until you cancel them below.")) {
                    const cur = readSched();
                    save({ ...cur, series: cur.series.filter((x) => x.id !== s.id) });
                  }
                }}
              >
                Stop
              </button>
            </div>
          ))}
        </div>
      )}

      {upcoming.length > 0 && (
        <div className="mt-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs uppercase tracking-widest text-muted-foreground">Upcoming &amp; recent ({upcoming.length})</p>
            <div className="inline-flex rounded-lg border border-border p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setView("timeline")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 ${view === "timeline" ? "bg-primary/20 text-foreground" : "text-muted-foreground"}`}
              >
                <List size={12} /> Timeline
              </button>
              <button
                type="button"
                onClick={() => setView("calendar")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 ${view === "calendar" ? "bg-primary/20 text-foreground" : "text-muted-foreground"}`}
              >
                <Calendar size={12} /> Calendar
              </button>
            </div>
          </div>

          {view === "calendar" && (
            <ScheduleCalendar pays={upcoming} statuses={statuses.data} selectedDay={selectedDay} onSelectDay={setSelectedDay} />
          )}

          <ul className="mt-3 divide-y divide-border text-sm">
            {visiblePays.length === 0 && <li className="py-3 text-xs text-muted-foreground">No scheduled payments on this date.</li>}
            {visiblePays.map((p) => {
              const st = statuses.data?.[p.scheduleId] ?? "unknown";
              const badge = STATUS_STYLE[st];
              const isEditing = editing?.scheduleId === p.scheduleId;
              const editAt = editWhen ? new Date(editWhen) : null;
              const editN = Number(editAmt);
              const editOk = editN > 0 && !!editAt && editAt >= min && editAt <= max;
              return (
                <li key={p.scheduleId} className="py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium tnum">
                        {p.amount} ℏ → <span className="font-mono">{p.to}</span>
                        {p.memo && <span className="font-normal text-muted-foreground"> · {p.memo}</span>}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground tnum">
                        {new Date(p.at).toLocaleString()} ·{" "}
                        <a className="text-signal" target="_blank" rel="noreferrer" href={`${HASHSCAN}/schedule/${p.scheduleId}`}>
                          {p.scheduleId}
                        </a>
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${badge.cls}`}>{badge.label}</span>
                  </div>

                  {st === "pending" && !isEditing && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(p)}
                        className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs text-foreground hover:bg-secondary"
                      >
                        <Pencil size={12} /> Edit
                      </button>
                      <div className="flex-1 min-w-[160px]">
                        <SignButton
                          accountId={id}
                          verb="Cancel payment"
                          review={{
                            action: "Cancel scheduled payment",
                            amount: `${p.amount} ℏ`,
                            recipient: p.to,
                            feeHbar: 0.001,
                            note: `Schedule ${p.scheduleId}`,
                          }}
                          run={async (pass) => {
                            await deleteSchedule(id, p.scheduleId, pass);
                            audit({ action: "schedule", detail: `Canceled · ${p.scheduleId}`, ok: true });
                            statuses.refetch();
                            return p.scheduleId;
                          }}
                          done={() => <p className="text-xs text-muted-foreground">Canceled. Nothing will be sent.</p>}
                        />
                      </div>
                    </div>
                  )}

                  {isEditing && (
                    <div className="mt-3 space-y-2 rounded-xl border border-border p-3">
                      <p className="text-xs text-muted-foreground">
                        Hedera schedules can&apos;t be edited in place — saving cancels {p.scheduleId} and creates a new schedule.
                      </p>
                      <input className="field tnum" inputMode="decimal" placeholder="Amount ℏ" value={editAmt} onChange={(e) => setEditAmt(e.target.value)} />
                      <input type="datetime-local" className="field tnum" min={localInput(min)} max={localInput(max)} value={editWhen} onChange={(e) => setEditWhen(e.target.value)} />
                      <input className="field" maxLength={HEDERA_SCHEDULE_LIMITS.memoMaxLength} placeholder="Note (optional)" value={editMemo} onChange={(e) => setEditMemo(e.target.value)} />
                      <div className="flex items-center gap-2">
                        <div className="flex-1">
                          <SignButton
                            accountId={id}
                            disabled={!editOk}
                            verb="Save updated payment"
                            review={editOk ? {
                              action: "Update scheduled payment",
                              amount: `${editN} ℏ`,
                              amountHbar: editN,
                              recipient: p.to,
                              feeHbar: HEDERA_SCHEDULE_LIMITS.typicalFeeHbar + 0.001,
                              note: `Replaces ${p.scheduleId}${editMemo ? ` · ${editMemo}` : ""}`,
                            } : undefined}
                            run={async (pass) => {
                              await deleteSchedule(id, p.scheduleId, pass);
                              const canceled = readSched();
                              save({ ...canceled, pays: canceled.pays.filter((x) => x.scheduleId !== p.scheduleId) });
                              setRecovery(`Schedule ${p.scheduleId} was canceled. A replacement is not yet confirmed. Check Hedera before retrying, then use Schedule payment to recreate it.`);
                              const days = (editAt!.getTime() - Date.now()) / 86_400_000;
                              const r = await armSwitch(id, p.to, editN, days, pass, `orion:v1 scheduled${editMemo ? " · " + editMemo.slice(0, 60) : ""}`);
                              const cur = readSched();
                              save({
                                ...cur,
                                pays: [...cur.pays, { ...p, scheduleId: r.scheduleId, amount: editN, at: r.expiry, memo: editMemo, txId: r.txId }],
                              });
                              setRecovery("");
                              setEditing(null);
                              statuses.refetch();
                              return r.txId;
                            }}
                            done={() => <p className="text-xs text-success">Updated on Hedera.</p>}
                          />
                        </div>
                        <button type="button" onClick={() => setEditing(null)} className="text-xs text-muted-foreground">
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Panel>
  );
}