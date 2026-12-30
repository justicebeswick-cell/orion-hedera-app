import { useEffect, useId, useRef, useState } from "react";
import { fmtUsd } from "@/lib/display";
import { clampChipX, plotPerformanceChart } from "@/lib/performance-view";
import type { PortfolioPoint } from "@/lib/portfolio-history";

export function PerformanceChart({ points, hidden, compact = false }: { points: PortfolioPoint[]; hidden: boolean; compact?: boolean }) {
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 390, height: compact ? 85 : 195 });
  const ids = useId().replace(/:/g, "");
  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const update = () => setSize({ width: node.clientWidth || 390, height: node.clientHeight || (compact ? 85 : 195) });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [compact]);
  const plot = hidden ? null : plotPerformanceChart(points, size.width, size.height, compact);
  const highLabel = plot ? `High ${fmtUsd(plot.high.value)}` : "";
  const lowLabel = plot ? `Low ${fmtUsd(plot.low.value)}` : "";
  const highWidth = Math.max(72, highLabel.length * 6.4);
  const lowWidth = Math.max(68, lowLabel.length * 6.4);
  return (
    <div ref={frame} className={compact ? "performance-chart performance-chart-compact" : "performance-chart"} role="img" aria-label={hidden ? "Portfolio balance hidden" : "Portfolio value chart"}>
      {plot ? (
        <>
          <svg viewBox={`0 0 ${plot.width} ${plot.height}`} width="100%" height="100%" aria-hidden="true">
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
          </svg>
          <span className="performance-chip performance-chip-high" style={{ left: clampChipX(plot.high.x, highWidth, plot.width), top: Math.max(4, plot.high.y - 26) }}>{highLabel}</span>
          <span className="performance-chip performance-chip-low" style={{ left: clampChipX(plot.low.x, lowWidth, plot.width), top: Math.min(plot.height - 22, plot.low.y + 8) }}>{lowLabel}</span>
        </>
      ) : (
        <p className="performance-chart-empty">{hidden ? "Balance hidden" : "Awaiting performance history"}</p>
      )}
    </div>
  );
}
