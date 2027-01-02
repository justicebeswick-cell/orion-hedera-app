import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { BindAccount, Shell } from "@/components/aurion";
import { HbarLogo } from "@/components/hbar";
import { HomeAssets } from "@/components/home-assets";
import { PerformanceChart } from "@/components/performance-chart";
import { useAccount } from "@/lib/account";
import { fmtUsd, fmtUsdParts } from "@/lib/display";
import { getAccount, hbar, hbarUsdLive } from "@/lib/hedera";
import { heldTokens, totalInHbar } from "@/lib/portfolio";
import { balanceChange, rangePoints } from "@/lib/portfolio-history";
import { usePortfolioHistoryDetails } from "@/lib/use-portfolio-history";
import { usePreferences } from "@/lib/preferences";
import { REFRESH_MS } from "@/lib/refresh";
import { useSecurityPreferences } from "@/lib/security-preferences";
import {
  balanceDelta,
  PERFORMANCE_TABS,
  performanceTab,
  readRangeCache,
  writeRangeCache,
  type PerformanceTabId,
} from "@/lib/performance-view";

export const Route = createFileRoute("/performance")({
  head: () => ({
    meta: [
      { title: "Performance — Orion" },
      { name: "description", content: "See how this wallet's portfolio value moved over the selected timeframe." },
      { property: "og:title", content: "Performance — Orion" },
      { property: "og:description", content: "See how this wallet's portfolio value moved over the selected timeframe." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PerformancePage,
});

function signedUsd(value: number) {
  const formatted = fmtUsd(Math.abs(value));
  if (formatted === "••••") return formatted;
  if (value > 0) return `+${formatted}`;
  if (value < 0) return `-${formatted}`;
  return formatted;
}

function PerformancePage() {
  const prefs = usePreferences();
  const security = useSecurityPreferences();
  const { id, ready, bind } = useAccount();
  const [tabId, setTabId] = useState<PerformanceTabId>("1W");
  const tab = performanceTab(tabId);
  const acct = useQuery({
    queryKey: ["acct", id],
    queryFn: () => { if (!id) throw new Error("No account selected"); return getAccount(id); },
    enabled: !!id,
    retry: 5,
    placeholderData: (prev) => prev,
    refetchInterval: REFRESH_MS,
  });
  const rate = useQuery({ queryKey: ["hbar-usd"], queryFn: hbarUsdLive, refetchInterval: REFRESH_MS, retry: 5, placeholderData: (prev) => prev });
  const portfolio = useQuery({
    queryKey: ["portfolio", id],
    enabled: !!id,
    queryFn: () => { if (!id) throw new Error("No account selected"); return heldTokens(id); },
    refetchInterval: REFRESH_MS,
    placeholderData: (prev) => prev,
  });
  const history = usePortfolioHistoryDetails(id ?? "");
  const livePoints = useMemo(() => rangePoints(history.points, tab.range, Date.now()), [history.points, tab.range]);
  const [cachedPoints, setCachedPoints] = useState(() => (id ? readRangeCache(id, tab.range) : []));

  useEffect(() => {
    setCachedPoints(id ? readRangeCache(id, tab.range) : []);
  }, [id, tab.range]);

  useEffect(() => {
    if (!id || !livePoints.length) return;
    writeRangeCache(id, tab.range, livePoints);
  }, [id, tab.range, livePoints]);

  const points = livePoints.length ? livePoints : cachedPoints;
  const change = balanceChange(points);
  const delta = balanceDelta(points);
  const total = totalInHbar(acct.data ? acct.data.tinybar / 1e8 : null, portfolio.data ?? []);
  const parts = total !== null && rate.data ? fmtUsdParts(total * rate.data) : null;
  const hbarUsd = acct.data && rate.data ? (acct.data.tinybar / 1e8) * rate.data : null;
  const unrealized = delta;
  const realized = 0;

  if (!ready) return <Shell title="Performance" hideBranding className="performance-screen"><div /></Shell>;
  if (!id) return <Shell title="Performance"><BindAccount onBind={bind} /></Shell>;

  return (
    <Shell title="Performance" hideBranding className="performance-screen">
      <header className="performance-header">
        <Link data-back to="/" className="performance-back" aria-label="Back to Home"><ArrowLeft size={22} strokeWidth={1.7} /></Link>
        <h1>Performance</h1>
        <span className="performance-header-spacer" aria-hidden="true" />
      </header>

      <div className="performance-balance">
        <p className="performance-balance-number tnum">
          {parts ? <>{parts.main}{parts.frac ? <span className="performance-balance-cents">{parts.frac}</span> : null}</> : "—"}
        </p>
        <p className="performance-change tnum">
          {!security.hideBalance && (
            <span className={change === null ? "text-muted-foreground" : change >= 0 ? "text-success" : "text-destructive"}>
              {change === null ? "0.00" : `${change >= 0 ? "+" : ""}${change.toFixed(2)}`}%
            </span>
          )}
          <span className="text-muted-foreground">
            {delta === null || security.hideBalance ? `·  ${tab.period}` : `${signedUsd(delta)}  ·  ${tab.period}`}
          </span>
        </p>
      </div>

      <PerformanceChart points={points} hidden={security.hideBalance} />

      <div className="performance-tabs" role="tablist" aria-label="Performance timeframe">
        {PERFORMANCE_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tabId === item.id}
            className={tabId === item.id ? "performance-tab is-selected" : "performance-tab"}
            onClick={() => setTabId(item.id)}
          >
            {item.id}
          </button>
        ))}
      </div>

      <section className="performance-pnl" aria-labelledby="performance-pnl-heading">
        <h2 id="performance-pnl-heading">Profit and loss</h2>
        <div className="performance-pnl-card">
          <div>
            <p>Unrealized</p>
            <strong className={unrealized === null || security.hideBalance ? "" : unrealized > 0 ? "text-success" : unrealized < 0 ? "text-destructive" : ""}>
              {security.hideBalance ? "••••" : unrealized === null ? "—" : signedUsd(unrealized)}
            </strong>
          </div>
          <div>
            <p>Realized</p>
            <strong className="performance-realized">{security.hideBalance ? "••••" : fmtUsd(realized)}</strong>
          </div>
        </div>
      </section>

      <section className="performance-assets" aria-labelledby="performance-assets-heading">
        <h2 id="performance-assets-heading">Assets</h2>
        <Link to="/vault" search={{ section: "market" }} className="home-asset performance-asset" aria-label="HBAR holdings">
          <span className="performance-hbar-icon"><HbarLogo size={28} className="hbar-asset-glyph" /></span>
          <span className="shrink-0"><span className="block font-semibold">HBAR</span><span className="block text-xs text-muted-foreground">Hedera</span></span>
          <span className="min-w-0 flex-1 text-right">
            <span className="block text-sm font-semibold tnum">{acct.data ? `${hbar(acct.data.tinybar)} ℏ` : "—"}</span>
            {prefs.showPrices && <span className="block text-xs text-muted-foreground tnum">{hbarUsd !== null ? fmtUsd(hbarUsd) : "—"}</span>}
          </span>
          <ChevronRight size={14} className="text-muted-foreground" />
        </Link>
        <HomeAssets accountId={id} />
      </section>
    </Shell>
  );
}
