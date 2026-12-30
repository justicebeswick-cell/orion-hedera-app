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

  return (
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
                <stop offset="0%" stopColor="#8660EB" />
                <stop offset="100%" stopColor="#C4B5FD" />
              </linearGradient>
              <linearGradient id={`${ids}-fill`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#C4B5FD" stopOpacity={0.2} />
                <stop offset="100%" stopColor="#C4B5FD" stopOpacity={0} />
              </linearGradient>
              <filter id={`${ids}-glow`} x="-8%" y="-20%" width="116%" height="140%">
                <feGaussianBlur stdDeviation="4.5" />
              </filter>
            </defs>
            <path d={plot.area} fill={`url(#${ids}-fill)`} />
            <line x1="0" x2={plot.width} y1={plot.baselineY} y2={plot.baselineY} stroke="rgb(196 181 253 / 0.28)" strokeWidth="1" strokeDasharray="2 5" />
            <path d={plot.line} fill="none" stroke={`url(#${ids}-line)`} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" opacity="0.45" filter={`url(#${ids}-glow)`} />
            <path d={plot.line} fill="none" stroke={`url(#${ids}-line)`} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={plot.end.x} cy={plot.end.y} r="6.5" fill="none" stroke="#C4B5FD" strokeWidth="1.2" />
            <circle cx={plot.end.x} cy={plot.end.y} r="3.1" fill="#C4B5FD" />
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
  );
}
