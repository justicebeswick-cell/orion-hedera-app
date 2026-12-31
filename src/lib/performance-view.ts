import { validPoints, type PortfolioPoint, type PortfolioRange } from "@/lib/portfolio-history";

export const PERFORMANCE_TABS = [
  { id: "1H", range: "1 HR" as PortfolioRange, period: "Past hour" },
  { id: "1D", range: "1D" as PortfolioRange, period: "Past day" },
  { id: "1W", range: "1W" as PortfolioRange, period: "Past week" },
  { id: "1M", range: "1M" as PortfolioRange, period: "Past month" },
  { id: "1Y", range: "1Y" as PortfolioRange, period: "Past year" },
  { id: "All", range: "All" as PortfolioRange, period: "All time" },
] as const;

export type PerformanceTabId = typeof PERFORMANCE_TABS[number]["id"];

export function performanceTab(id: string | undefined) {
  return PERFORMANCE_TABS.find((tab) => tab.id === id) ?? PERFORMANCE_TABS[2];
}

export function balanceDelta(points: PortfolioPoint[]): number | null {
  const first = points[0];
  const last = points.at(-1);
  if (points.length < 2 || !first || !last) return null;
  return last.value - first.value;
}

function cacheKey(accountId: string, range: PortfolioRange) {
  return `orion.performance.range.${accountId}.${range}`;
}

export function readRangeCache(accountId: string, range: PortfolioRange): PortfolioPoint[] {
  try { return validPoints(JSON.parse(localStorage.getItem(cacheKey(accountId, range)) ?? "[]")); } catch { return []; }
}

export function writeRangeCache(accountId: string, range: PortfolioRange, points: PortfolioPoint[]) {
  if (!points.length) return;
  try { localStorage.setItem(cacheKey(accountId, range), JSON.stringify(points)); } catch { /* Storage unavailable. */ }
}

export type ChartPlot = {
  width: number;
  height: number;
  coords: { x: number; y: number; at: number; value: number }[];
  line: string;
  area: string;
  baselineY: number;
  end: { x: number; y: number };
  high: { x: number; y: number; value: number };
  low: { x: number; y: number; value: number };
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

type XY = { x: number; y: number };

/** Largest-triangle thinning: keeps the observations that carry the shape, plus any that must stay (high and low). */
function thinSeries<T extends XY>(points: T[], limit: number, keep: T[]): T[] {
  if (points.length <= limit) return points;
  const picked = new Set<T>([points[0]!, points.at(-1)!, ...keep]);
  const bucket = (points.length - 2) / (limit - 2);
  let anchor = points[0]!;
  for (let i = 0; i < limit - 2; i++) {
    const start = Math.floor(i * bucket) + 1;
    const end = Math.min(points.length - 1, Math.floor((i + 1) * bucket) + 1);
    const nextEnd = Math.min(points.length, Math.floor((i + 2) * bucket) + 1);
    let avgX = 0;
    let avgY = 0;
    const span = Math.max(1, nextEnd - end);
    for (let j = end; j < nextEnd; j++) { avgX += points[j]!.x; avgY += points[j]!.y; }
    if (nextEnd <= end) { avgX = points.at(-1)!.x; avgY = points.at(-1)!.y; } else { avgX /= span; avgY /= span; }
    let best = points[start]!;
    let bestArea = -1;
    for (let j = start; j < end; j++) {
      const point = points[j]!;
      const area = Math.abs((anchor.x - avgX) * (point.y - anchor.y) - (anchor.x - point.x) * (avgY - anchor.y));
      if (area > bestArea) { bestArea = area; best = point; }
    }
    picked.add(best);
    anchor = best;
  }
  return points.filter((point) => picked.has(point));
}

/** A smooth curve that never overshoots the observations it joins. */
function smoothPath(points: XY[]): string {
  const n = points.length;
  const at = (i: number) => points[i]!;
  const f = (value: number) => value.toFixed(2);
  if (n < 3) return points.map((point, index) => `${index === 0 ? "M" : "L"}${f(point.x)} ${f(point.y)}`).join(" ");
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(at(i + 1).x - at(i).x);
    slope.push((at(i + 1).y - at(i).y) / Math.max(dx[i]!, 0.0001));
  }
  const tangent: number[] = [slope[0]!];
  for (let i = 1; i < n - 1; i++) {
    const a = slope[i - 1]!;
    const b = slope[i]!;
    if (a * b <= 0) { tangent.push(0); continue; }
    const wa = 2 * dx[i]! + dx[i - 1]!;
    const wb = dx[i]! + 2 * dx[i - 1]!;
    tangent.push((wa + wb) / (wa / a + wb / b));
  }
  tangent.push(slope[n - 2]!);
  let path = `M${f(at(0).x)} ${f(at(0).y)}`;
  for (let i = 0; i < n - 1; i++) {
    const step = dx[i]! / 3;
    path += ` C${f(at(i).x + step)} ${f(at(i).y + tangent[i]! * step)} ${f(at(i + 1).x - step)} ${f(at(i + 1).y - tangent[i + 1]! * step)} ${f(at(i + 1).x)} ${f(at(i + 1).y)}`;
  }
  return path;
}

/** Map a balance series onto a full-bleed chart with room for High/Low chips. */
export function plotPerformanceChart(points: PortfolioPoint[], width: number, height: number, compact = false): ChartPlot | null {
  if (points.length < 2 || width < 8 || height < 8) return null;
  const values = points.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const padX = compact ? 6 : 16;
  const padTop = compact ? 16 : 28;
  const padBottom = compact ? 16 : 28;
  const innerW = Math.max(1, width - padX * 2);
  const innerH = Math.max(1, height - padTop - padBottom);
  const span = Math.max(max - min, max * 0.002, 0.000001);
  const yFor = (value: number) => padTop + ((max - value) / span) * innerH;
  const xFor = (index: number) => padX + (index / (points.length - 1)) * innerW;
  const coords = points.map((point, index) => ({ x: xFor(index), y: yFor(point.value), at: point.at, value: point.value }));
  const first = coords[0]!;
  const last = coords.at(-1)!;
  let high = coords[0]!;
  let low = coords[0]!;
  for (const point of coords) {
    if (point.value > high.value) high = point;
    if (point.value < low.value) low = point;
  }
  // The drawn line passes through real observations only; dense series are thinned so it reads as one clean stroke.
  const drawn = thinSeries(coords, clamp(Math.round(innerW / 3.5), 24, 160), [high, low]);
  const line = smoothPath(drawn);
  const area = `${line} L${last.x.toFixed(2)} ${height} L${first.x.toFixed(2)} ${height} Z`;
  return {
    width,
    height,
    coords,
    line,
    area,
    baselineY: yFor(points[0]!.value),
    end: { x: last.x, y: last.y },
    high: { x: high.x, y: high.y, value: high.value },
    low: { x: low.x, y: low.y, value: low.value },
  };
}

export function clampChipX(center: number, chipWidth: number, screenWidth: number, margin = 8) {
  return clamp(center - chipWidth / 2, margin, Math.max(margin, screenWidth - chipWidth - margin));
}
