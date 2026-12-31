import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { fmtUsd } from "@/lib/display";
import { clampChipX, plotPerformanceChart } from "@/lib/performance-view";
import type { PortfolioPoint } from "@/lib/portfolio-history";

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

/** Four evenly spaced time marks under the chart, ending at Now. */
function axisLabels(coords: { at: number }[]): string[] {
  const first = coords[0]?.at ?? 0;
  const last = coords.at(-1)?.at ?? 0;
  const span = last - first;
  if (span <= 0) return [];
  const format: Intl.DateTimeFormatOptions = span <= 2 * 86_400_000 ? { hour: "numeric", minute: "2-digit" } : span <= 400 * 86_400_000 ? { month: "short", day: "numeric" } : { month: "short", year: "numeric" };
  return [0, 1 / 3, 2 / 3].map((step) => new Date(first + span * step).toLocaleString(undefined, format)).concat("Now");
}

export function PerformanceChart({ points, hidden, compact = false }: { points: PortfolioPoint[]; hidden: boolean; compact?: boolean }) {
  const frame = useRef<HTMLDivElement>(null);
  const activePointer = useRef<number | null>(null);
  const [size, setSize] = useState({ width: 390, height: compact ? 85 : 195 });
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const ids = useId().replace(/:/g, "");
  const firstAt = points[0]?.at ?? 0;
  const lastAt = points.at(-1)?.at ?? 0;

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const update = () => setSize({ width: node.clientWidth || 390, height: node.clientHeight || (compact ? 85 : 195) });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [compact]);

  useEffect(() => {
    activePointer.current = null;
    setSelectedIndex(null);
  }, [firstAt, lastAt, points.length]);

  const plot = hidden ? null : plotPerformanceChart(points, size.width, size.height, compact);
  const selected = !compact && selectedIndex !== null ? plot?.coords[selectedIndex] ?? null : null;
  const highLabel = plot ? `High ${fmtUsd(plot.high.value)}` : "";
  const lowLabel = plot ? `Low ${fmtUsd(plot.low.value)}` : "";
  const highWidth = Math.max(72, highLabel.length * 6.4);
  const lowWidth = Math.max(68, lowLabel.length * 6.4);
  const hintId = `${ids}-scrub-hint`;

  const selectAt = (clientX: number, element: HTMLDivElement) => {
    if (compact || !plot) return;
    const bounds = element.getBoundingClientRect();
    if (bounds.width <= 0) return;
    const fraction = Math.min(1, Math.max(0, (clientX - bounds.left) / bounds.width));
    setSelectedIndex(Math.round(fraction * (plot.coords.length - 1)));
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (compact || !plot) return;
    activePointer.current = event.pointerId;
    if (typeof event.currentTarget.setPointerCapture === "function") event.currentTarget.setPointerCapture(event.pointerId);
    selectAt(event.clientX, event.currentTarget);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" || activePointer.current === event.pointerId) selectAt(event.clientX, event.currentTarget);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!plot || compact) return;
    const last = plot.coords.length - 1;
    let next: number | null;
    if (event.key === "ArrowLeft" || event.key === "ArrowDown") next = Math.max(0, (selectedIndex ?? last) - 1);
    else if (event.key === "ArrowRight" || event.key === "ArrowUp") next = Math.min(last, (selectedIndex ?? last) + 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else if (event.key === "Escape") next = null;
    else return;
    event.preventDefault();
    setSelectedIndex(next);
  };

  const axis = !compact && plot ? axisLabels(plot.coords) : [];

  return (
    <>
    <div
      ref={frame}
      className={compact ? "performance-chart performance-chart-compact" : "performance-chart"}
      data-no-swipe={!compact && plot ? "" : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => { if (activePointer.current === event.pointerId) activePointer.current = null; }}
      onPointerCancel={() => { activePointer.current = null; setSelectedIndex(null); }}
      onPointerLeave={(event) => { if (event.pointerType === "mouse" && activePointer.current === null) setSelectedIndex(null); }}
    >
      {plot ? (
        <>
          <svg viewBox={`0 0 ${plot.width} ${plot.height}`} width="100%" height="100%" role="img" aria-label="Portfolio value chart">
            <defs>
              <linearGradient id={`${ids}-line`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#7C5CE0" />
                <stop offset="60%" stopColor="#A78BFA" />
                <stop offset="100%" stopColor="#DDD6FE" />
              </linearGradient>
              <linearGradient id={`${ids}-fill`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#8660EB" stopOpacity={0.34} />
                <stop offset="55%" stopColor="#8660EB" stopOpacity={0.08} />
                <stop offset="100%" stopColor="#8660EB" stopOpacity={0} />
              </linearGradient>
              <filter id={`${ids}-glow`} x="-8%" y="-30%" width="116%" height="160%">
                <feGaussianBlur stdDeviation="3" />
              </filter>
              <linearGradient id={`${ids}-edges`} gradientUnits="userSpaceOnUse" x1={plot.coords[0]?.x ?? 0} x2={plot.end.x} y1="0" y2="0">
                <stop offset="0%" stopColor="#fff" stopOpacity={0} />
                <stop offset="7%" stopColor="#fff" stopOpacity={1} />
                <stop offset="93%" stopColor="#fff" stopOpacity={1} />
                <stop offset="100%" stopColor="#fff" stopOpacity={0} />
              </linearGradient>
              <mask id={`${ids}-fade`} maskUnits="userSpaceOnUse" x="0" y="0" width={plot.width} height={plot.height}>
                <rect x="0" y="0" width={plot.width} height={plot.height} fill={`url(#${ids}-edges)`} />
              </mask>
            </defs>
            {!compact && [0.25, 0.5, 0.75].map((step) => <line key={step} x1="0" x2={plot.width} y1={plot.height * step} y2={plot.height * step} stroke="var(--foreground)" strokeOpacity="0.045" strokeWidth="1" />)}
            <path d={plot.area} fill={`url(#${ids}-fill)`} mask={`url(#${ids}-fade)`} />
            <line x1="0" x2={plot.width} y1={plot.baselineY} y2={plot.baselineY} stroke="rgb(196 181 253 / 0.22)" strokeWidth="1" strokeDasharray="1 6" strokeLinecap="round" />
            <path d={plot.line} fill="none" stroke={`url(#${ids}-line)`} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity="0.28" filter={`url(#${ids}-glow)`} />
            <path d={plot.line} fill="none" stroke={`url(#${ids}-line)`} strokeWidth={compact ? 1.6 : 1.8} strokeLinecap="round" strokeLinejoin="round" />
            <circle className="performance-pulse" cx={plot.end.x} cy={plot.end.y} r="9" fill="#C4B5FD" />
            <circle cx={plot.end.x} cy={plot.end.y} r="3.4" fill="#EDE9FE" stroke="#8660EB" strokeWidth="1.2" />
            {!compact && !selected && <circle cx={plot.high.x} cy={plot.high.y} r="2.2" fill="#C4B5FD" />}
            {!compact && !selected && <circle cx={plot.low.x} cy={plot.low.y} r="2.2" fill="#9a96a3" />}
            {selected && (
              <>
                <line x1={selected.x} x2={selected.x} y1="0" y2={plot.height} stroke="var(--foreground)" strokeOpacity="0.38" strokeWidth="1" strokeDasharray="3 4" />
                <circle cx={selected.x} cy={selected.y} r="6" fill="var(--background)" stroke="var(--foreground)" strokeWidth="1.5" />
                <circle cx={selected.x} cy={selected.y} r="2.5" fill="var(--foreground)" />
              </>
            )}
          </svg>
          {!selected && <span className="performance-chip performance-chip-high" style={{ left: clampChipX(plot.high.x, highWidth, plot.width), top: Math.max(4, plot.high.y - 26) }}>{highLabel}</span>}
          {!selected && <span className="performance-chip performance-chip-low" style={{ left: clampChipX(plot.low.x, lowWidth, plot.width), top: Math.min(plot.height - 22, plot.low.y + 8) }}>{lowLabel}</span>}
          {selected && (
            <div
              className="performance-scrub-tooltip"
              data-testid="portfolio-chart-selection"
              style={{ left: clampChipX(selected.x, 176, plot.width), top: 4 }}
            >
              <strong className="tnum">{fmtUsd(selected.value)}</strong>
              <span className="tnum">{formatPointTime(selected.at)}</span>
            </div>
          )}
          {!compact && (
            <>
              <div
                className="performance-chart-scrubber"
                role="slider"
                tabIndex={0}
                aria-label="Portfolio price viewer"
                aria-valuemin={0}
                aria-valuemax={Math.max(0, points.length - 1)}
                aria-valuenow={selected && selectedIndex !== null ? selectedIndex : Math.max(0, points.length - 1)}
                aria-valuetext={selected ? `${fmtUsd(selected.value)} at ${formatPointTime(selected.at)}` : "Latest portfolio value"}
                aria-describedby={hintId}
                onKeyDown={onKeyDown}
                onBlur={() => setSelectedIndex(null)}
              />
              <span id={hintId} className="sr-only">Slide across the chart or use arrow keys to view past prices.</span>
            </>
          )}
        </>
      ) : (
        <p className="performance-chart-empty" role="img" aria-label={hidden ? "Portfolio balance hidden" : "Portfolio value chart"}>{hidden ? "Balance hidden" : "Awaiting performance history"}</p>
      )}
    </div>
    {axis.length > 0 && <div className="performance-axis tnum" aria-hidden="true">{axis.map((label, index) => <span key={index}>{label}</span>)}</div>}
    </>
  );
}
