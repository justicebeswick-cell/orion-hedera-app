import { useId, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { HbarLogo } from "@/components/hbar";

const RANGES = [
  { key: "1H", interval: "1m", limit: 60 },
  { key: "1D", interval: "15m", limit: 96 },
  { key: "1W", interval: "1h", limit: 168 },
  { key: "1M", interval: "4h", limit: 180 },
  { key: "3M", interval: "12h", limit: 180 },
  { key: "6M", interval: "1d", limit: 182 },
  { key: "1Y", interval: "1d", limit: 365 },
  { key: "5Y", interval: "1w", limit: 261 },
  { key: "All", interval: "1w", limit: 1000 },
] as const;
type RangeKey = (typeof RANGES)[number]["key"];

type Pt = { t: number; p: number; high?: number; low?: number };

// Public market-data mirror: free, CORS-enabled, not region-blocked.
async function fetchCandles(interval: string, limit: number): Promise<Pt[]> {
  const r = await fetch(
    `https://data-api.binance.vision/api/v3/klines?symbol=HBARUSDT&interval=${interval}&limit=${limit}`,
  );
  if (!r.ok) throw new Error("Price feed unreachable.");
  const rows = (await r.json()) as [number, string, string, string, string][];
  return rows.map((k) => ({ t: k[0], p: Number(k[4]), high: Number(k[2]), low: Number(k[3]) }));
}

const fmtPrice = (n: number) => `$${n < 1 ? n.toFixed(4) : n.toFixed(3)}`;
const fmtTime = (t: number, key: RangeKey) =>
  new Date(t).toLocaleString(undefined,
    key === "1H" || key === "1D"
      ? { hour: "numeric", minute: "2-digit" }
      : key === "1W" || key === "1M"
        ? { month: "short", day: "numeric", hour: "numeric" }
        : { month: "short", day: "numeric", year: "numeric" });

const W = 320;
const H = 160;

export function HbarMarket() {
  const [range, setRange] = useState<RangeKey>("1D");
  const [hover, setHover] = useState<number | null>(null);
  const gid = useId();
  const cfg = RANGES.find((r) => r.key === range) ?? RANGES[1];
  const q = useQuery({
    queryKey: ["hbar-market", range],
    queryFn: () => fetchCandles(cfg.interval, cfg.limit),
    refetchInterval: range === "1H" ? 30000 : 120000,
    staleTime: 20000,
  });
  const pts = q.data ?? [];
  const stats = useQuery({
    queryKey: ["hbar-market-stats"],
    queryFn: async () => {
      const response = await fetch("https://api.coinpaprika.com/v1/tickers/hbar-hedera-hashgraph");
      if (!response.ok) throw new Error("Market statistics unavailable.");
      const data = await response.json() as { quotes?: { USD?: { volume_24h?: number; market_cap?: number } } };
      const usd = data.quotes?.USD;
      if (typeof usd?.volume_24h !== "number" || !Number.isFinite(usd.volume_24h) || usd.volume_24h < 0 ||
          typeof usd.market_cap !== "number" || !Number.isFinite(usd.market_cap) || usd.market_cap < 0) {
        throw new Error("Market statistics unavailable.");
      }
      return { volume: usd.volume_24h, marketCap: usd.market_cap };
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  const fmtMarketValue = (value: number) => `$${new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(value)}`;
  const extremes = useMemo(() => {
    if (!pts.length) return null;
    return {
      high: Math.max(...pts.map((point) => point.high ?? point.p)),
      low: Math.min(...pts.map((point) => point.low ?? point.p)),
    };
  }, [pts]);

  const geo = useMemo(() => {
    if (pts.length < 2) return null;
    const ps = pts.map((x) => x.p);
    const min = Math.min(...ps);
    const max = Math.max(...ps);
    const span = max - min || 1;
    const xy: [number, number][] = pts.map((x, i) => [
      (i / (pts.length - 1)) * W,
      H - 8 - ((x.p - min) / span) * (H - 16),
    ]);
    const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
    return { xy, line, area: `${line}L${W},${H}L0,${H}Z` };
  }, [pts]);

  const last = pts.at(-1)?.p;
  const first = pts[0]?.p;
  const shown = hover != null ? pts[hover] : pts.at(-1);
  const change = last && first ? ((((shown?.p ?? last) - first) / first) * 100) : null;
  const up = (change ?? 0) >= 0;
  const rangeUp = last && first ? last >= first : true;

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!pts.length) return;
    const b = e.currentTarget.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (e.clientX - b.left) / b.width));
    setHover(Math.round(f * (pts.length - 1)));
  };

  return (
    <section className="panel vault-market-tool p-5">
      <div className="vault-tool-heading"><span className="vault-tool-icon"><HbarLogo size={23} /></span><div><h2>Hedera</h2><p>HBAR / USD</p></div><span className="vault-network">Market</span></div>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="vault-market-price tnum">
            {shown ? fmtPrice(shown.p) : "—"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground tnum">
            {change != null && (
              <span className={up ? "text-success" : "text-destructive"}>
                {up ? "▲" : "▼"} {Math.abs(change).toFixed(2)}%
              </span>
            )}{" "}
            {hover != null && shown ? fmtTime(shown.t, range) : range === "All" ? "all time" : `past ${range}`}
          </p>
        </div>
      </div>

      <div data-no-swipe className={`vault-market-chart relative mt-4 transition-colors duration-500 ${rangeUp ? "text-success" : "text-destructive"}`}>
        {q.isError ? (
          <p className="pt-10 text-center text-sm text-destructive">Price feed unreachable.</p>
        ) : geo ? (
          <svg
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className="h-full w-full touch-pan-y transition-opacity duration-300"
            style={{ opacity: q.isFetching && !q.isRefetching ? 0.4 : 1 }}
            onPointerMove={onMove}
            aria-label="HBAR price history"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); onMove(e); }}
            onPointerLeave={() => setHover(null)}
            onPointerUp={(e) => e.pointerType !== "mouse" && setHover(null)}
            onPointerCancel={() => setHover(null)}
          >
            <defs>
              <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.35" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={geo.area} fill={`url(#${gid})`} />
            <path d={geo.line} fill="none" stroke="currentColor" strokeWidth="1.8" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            {hover != null && geo.xy[hover] && (
              <>
                <line x1={geo.xy[hover][0]} x2={geo.xy[hover][0]} y1="0" y2={H} stroke="currentColor" strokeOpacity="0.35" vectorEffect="non-scaling-stroke" strokeDasharray="3 3" />
                <circle cx={geo.xy[hover][0]} cy={geo.xy[hover][1]} r="3.5" fill="currentColor" />
              </>
            )}
          </svg>
        ) : (
          <div className="h-full w-full animate-pulse rounded-xl bg-muted/30" />
        )}
      </div>

      <div className="vault-market-ranges mt-4" role="tablist" aria-label="Price range">
        {RANGES.map((r) => (
          <Button variant="ghost"
            key={r.key}
            role="tab"
            aria-selected={range === r.key}
            onClick={() => { setRange(r.key); setHover(null); }}
            className="tnum"
          >
            {r.key}
          </Button>
        ))}
      </div>
      <dl aria-label={`${range} price extremes`} className="mt-5 grid grid-cols-2 gap-4 border-t border-border/50 pt-4">
        <div>
          <dt className="text-xs text-muted-foreground">High</dt>
          <dd aria-label="Timeframe high" className="mt-1 text-base font-medium text-foreground tnum">{extremes ? fmtPrice(extremes.high) : "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Low</dt>
          <dd aria-label="Timeframe low" className="mt-1 text-base font-medium text-foreground tnum">{extremes ? fmtPrice(extremes.low) : "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">24h volume</dt>
          <dd aria-label="24 hour volume" className="mt-1 text-base font-medium text-foreground tnum">{stats.data ? fmtMarketValue(stats.data.volume) : "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Market cap</dt>
          <dd aria-label="Market capitalization" className="mt-1 text-base font-medium text-foreground tnum">{stats.data ? fmtMarketValue(stats.data.marketCap) : "—"}</dd>
        </div>
      </dl>
      <p className="mt-3 text-[10px] text-muted-foreground">{stats.isError && !stats.data ? "Market statistics unavailable · " : ""}Market statistics · CoinPaprika · USD</p>
    </section>
  );
}
