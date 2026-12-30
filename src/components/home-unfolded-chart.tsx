import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { PerformanceChart } from "@/components/performance-chart";
import { rangePoints } from "@/lib/portfolio-history";
import { usePortfolioHistoryDetails } from "@/lib/use-portfolio-history";
import { useSecurityPreferences } from "@/lib/security-preferences";
import { PERFORMANCE_TABS, performanceTab, readRangeCache, writeRangeCache, type PerformanceTabId } from "@/lib/performance-view";

export function HomeUnfoldedChart({ accountId }: { accountId: string }) {
  const security = useSecurityPreferences();
  const [tabId, setTabId] = useState<PerformanceTabId>("1H");
  const tab = performanceTab(tabId);
  const history = usePortfolioHistoryDetails(accountId);
  const livePoints = useMemo(() => rangePoints(history.points, tab.range, Date.now()), [history.points, tab.range]);
  const [cachedPoints, setCachedPoints] = useState(() => readRangeCache(accountId, tab.range));

  useEffect(() => {
    setCachedPoints(readRangeCache(accountId, tab.range));
  }, [accountId, tab.range]);

  useEffect(() => {
    if (!livePoints.length) return;
    writeRangeCache(accountId, tab.range, livePoints);
  }, [accountId, tab.range, livePoints]);

  const points = livePoints.length ? livePoints : cachedPoints;
  return (
    <div className="home-unfold-chart">
      <Link to="/performance" className="home-unfold-chart-link" aria-label="Open performance chart">
        <PerformanceChart points={points} hidden={security.hideBalance} compact />
      </Link>
      <div className="performance-tabs home-unfold-tabs" role="tablist" aria-label="Home chart timeframe">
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
    </div>
  );
}
