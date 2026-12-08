import { useEffect, useId, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { fmtUsd } from "@/lib/display";
import { balanceChange, PORTFOLIO_RANGES, rangePoints, type PortfolioPoint, type PortfolioRange } from "@/lib/portfolio-history";
import { usePortfolioHistoryDetails } from "@/lib/use-portfolio-history";

const MONTH_MS = 30 * 86_400_000;
function formatPointTime(at: number): string {
  const olderThanMonth = Date.now() - at > MONTH_MS;
  return new Date(at).toLocaleString(
    undefined,
    olderThanMonth
      ? { month: "short", day: "numeric", year: "numeric" }
      : { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" },
  );
}

export function PortfolioPerformance({ accountId, hidden, range, onRangeChange, hideCaption }: { accountId: string; hidden: boolean; range: PortfolioRange; onRangeChange: (range: PortfolioRange) => void; hideCaption?: boolean }) {
  const { points, hasChainHistory, isLoading } = usePortfolioHistoryDetails(accountId);
  const gradient = useId().replace(/:/g, "");
  const visible = rangePoints(points, range, Date.now());
  const change = balanceChange(visible);
  // Show small real market changes clearly in the hour view; never add synthetic points.
  // Hour view: gently average neighbouring minutes for a flowing line; the latest point stays exact.
  const plotted = range === "1 HR" && visible.length > 4
    ? visible.map((point, i) => {
        if (i === visible.length - 1) return point;
        const window = visible.slice(Math.max(0, i - 3), Math.min(visible.length, i + 4));
        return { ...point, value: window.reduce((sum, p) => sum + p.value, 0) / window.length };
      })
    : visible;
  const values = plotted.map((point) => point.value);
  const minimum = values.length ? Math.min(...values) : 0;
  const maximum = values.length ? Math.max(...values) : 0;
  const hourPadding = Math.max((maximum - minimum) * 0.18, maximum * 0.0001, 0.000001);
  const reduceMotion = useReducedMotion();
  const previous = useRef<{ accountId: string; value: number } | null>(null);
  const [movement, setMovement] = useState<"up" | "down" | "rest">("rest");
  const lastValue = points.at(-1)?.value;
  useEffect(() => {
    if (hidden || lastValue === undefined) { previous.current = null; setMovement("rest"); return; }
    const old = previous.current;
    previous.current = { accountId, value: lastValue };
    if (!old || old.accountId !== accountId || old.value === lastValue) { setMovement("rest"); return; }
    setMovement(lastValue > old.value ? "up" : "down");
    const timer = window.setTimeout(() => setMovement("rest"), 6500);
    return () => window.clearTimeout(timer);
  }, [accountId, lastValue, hidden]);
  return <section className="portfolio-performance" aria-label="Portfolio performance">
    {!hideCaption && <div className="performance-caption flex min-h-6 items-center justify-start gap-2 text-xs">
      {!hidden && <span className={`performance-change tnum ${change === null ? "text-muted-foreground" : change >= 0 ? "text-success" : "text-destructive"}`}>{change === null ? "0.00" : `${change >= 0 ? "+" : ""}${change.toFixed(2)}`}%</span>}
      <span className="text-muted-foreground">{range === "All" ? "All time" : `Past ${range}`}</span>
    </div>}
    <div className="portfolio-plot portfolio-live" data-movement={movement} role="img" aria-label={hidden ? "Portfolio balance hidden" : `Portfolio value, ${range} timeframe, ${visible.length} observations`}>
      {!hidden && visible.length > 1 ? <ResponsiveContainer width="100%" height="100%">
        <AreaChart key={`${accountId}-${range}`} data={plotted} margin={{ top: 12, right: 14, bottom: 0, left: 6 }}>
          <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--chart-line)" stopOpacity={0.2} /><stop offset="55%" stopColor="var(--chart-line)" stopOpacity={0.06} /><stop offset="100%" stopColor="var(--chart-line)" stopOpacity={0} /></linearGradient></defs>
          <XAxis hide dataKey="at" type="number" domain={["dataMin", "dataMax"]} />
          <YAxis hide domain={range === "1 HR" ? [Math.max(0, minimum - hourPadding), maximum + hourPadding] : [(low: number) => Math.max(0, low - Math.max(1, low * 0.015)), (high: number) => high + Math.max(1, high * 0.015)]} />
          <Tooltip cursor={{ stroke: "var(--glass-edge)", strokeDasharray: "3 5" }} content={({ active, payload }) => {
            const point = payload?.[0]?.payload as PortfolioPoint | undefined;
            return active && point ? <div className="performance-tooltip"><p className="font-medium tnum">{fmtUsd(point.value)}</p><p className="text-[11px] text-muted-foreground">{formatPointTime(point.at)}</p></div> : null;
          }} />
          <Area type="monotone" dataKey="value" stroke="var(--chart-line)" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" fill={`url(#${gradient})`} dot={(p: { index?: number; cx?: number; cy?: number }) => p.index === plotted.length - 1 ? <g key="end"><circle className="portfolio-live-halo" cx={p.cx} cy={p.cy} r={6} fill="none" stroke="var(--chart-line)" strokeWidth={1} /><circle className="portfolio-live-dot" cx={p.cx} cy={p.cy} r={2.5} fill="var(--foreground)" stroke="var(--chart-line)" strokeWidth={1.5} /></g> : <g key={p.index} />} activeDot={{ r: 3, fill: "var(--chart-line)", stroke: "var(--background)", strokeWidth: 2 }} isAnimationActive={!reduceMotion} animationDuration={2400} animationEasing="ease-in-out" />
        </AreaChart>
      </ResponsiveContainer> : <>
        <svg className="performance-empty-line" viewBox="0 0 600 200" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id={`${gradient}-empty`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--chart-line)" stopOpacity={0.2} /><stop offset="100%" stopColor="var(--chart-line)" stopOpacity={0} /></linearGradient></defs><path d="M0 115H600V200H0Z" fill={`url(#${gradient}-empty)`} /><path d="M0 115H600" stroke="var(--chart-line)" strokeWidth="1.5" strokeOpacity={0.45} /></svg>
        <div className="performance-empty">{hidden ? "Balance hidden" : isLoading ? "Loading portfolio history…" : "Awaiting performance history"}</div>
      </>}
    </div>
    <div className="performance-ranges" role="group" aria-label="Portfolio timeframe">{PORTFOLIO_RANGES.map((r) => <Button key={r} size="sm" variant="ghost" aria-pressed={range === r} onClick={() => onRangeChange(r)} className={range === r ? "performance-range is-selected" : "performance-range"}>{r}</Button>)}</div>
    {!hidden && <p className="performance-note text-[10px] text-muted-foreground">{hasChainHistory ? "On-chain HBAR history & live updates · Includes deposits and withdrawals" : "Since tracking on this device · Includes deposits and withdrawals"}</p>}
  </section>;
}