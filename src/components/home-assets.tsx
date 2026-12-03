import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { AlertTriangle, ChevronRight, Eye, EyeOff } from "lucide-react";
import { MIRROR } from "@/lib/hedera";
import { fmtAmount } from "@/lib/display";
import { REFRESH_MS } from "@/lib/refresh";
import { assessTokenSafety, hideToken, unhideToken, useHiddenTokens } from "@/lib/safety";
import { listTokens } from "@/lib/swap";

function AssetLogo({ symbol, icon }: { symbol: string; icon?: string | undefined }) {
  const [failed, setFailed] = useState(false);
  const safeIcon = icon?.startsWith("https://") ? icon : undefined;
  return <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary text-foreground">
    {safeIcon && !failed
      ? <img src={safeIcon} alt={`${symbol} logo`} width={44} height={44} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="h-full w-full object-contain" />
      : <span className="text-sm font-semibold" aria-label={`${symbol} logo unavailable`}>{symbol.slice(0, 2).toUpperCase()}</span>}
  </span>;
}

export function HomeAssets({ accountId }: { accountId: string }) {
  // Share the existing market catalog with Vault; a catalog outage never hides balances.
  const artwork = useQuery({ queryKey: ["swap-tokens"], queryFn: listTokens, staleTime: 10 * 60_000 });
  const icons = new Map(artwork.data?.map((token) => [token.id, token.icon]));
  const verifiedIds = new Set(artwork.data?.filter((token) => token.verified).map((token) => token.id));
  const hiddenIds = useHiddenTokens();
  const [showHidden, setShowHidden] = useState(false);
  const query = useQuery({
    queryKey: ["home-assets", accountId], refetchInterval: REFRESH_MS,
    queryFn: async () => {
      const response = await fetch(`${MIRROR}/api/v1/accounts/${accountId}/tokens?limit=100`);
      if (!response.ok) throw new Error("Token balances unavailable.");
      const data = await response.json() as { tokens: { token_id: string; balance: number }[] };
      return Promise.all(data.tokens.filter((t) => t.balance > 0).map(async (token) => {
        const result = await fetch(`${MIRROR}/api/v1/tokens/${token.token_id}`);
        if (!result.ok) return { ...token, symbol: token.token_id, name: "HTS token", decimals: 0, known: false };
        const meta = await result.json();
        return { ...token, symbol: String(meta.symbol), name: String(meta.name), decimals: Number(meta.decimals), known: true, nft: meta.type === "NON_FUNGIBLE_UNIQUE" };
      }));
    },
  });
  const allTokens = query.data ?? [];
  const visibleTokens = allTokens.filter((token) => !hiddenIds.includes(token.token_id));
  const hiddenTokens = allTokens.filter((token) => hiddenIds.includes(token.token_id));
  return <>
    {query.isPending && <div className="h-16 animate-pulse bg-muted/20" />}
    {query.isError && <p role="alert" className="py-4 text-sm text-destructive">Token balances unavailable.</p>}
    {allTokens.length === 0 && !query.isPending && <Link to="/vault" search={{ section: "swap" }} className="home-asset text-sm text-muted-foreground">
      <span className="flex-1">No custom tokens yet. <span className="text-primary">Explore HTS assets</span></span>
      <ChevronRight size={14} className="shrink-0" />
    </Link>}
    {visibleTokens.map((token) => {
      const risk = assessTokenSafety({
        id: token.token_id,
        symbol: token.symbol,
        name: token.name,
        verified: verifiedIds.has(token.token_id),
      });
      return (
        <div key={token.token_id} className="home-asset">
          <Link to="/vault" search={{ section: "nft" in token && token.nft ? "nfts" : "holdings" }} className="flex min-w-0 flex-1 items-center gap-3">
            <AssetLogo key={icons.get(token.token_id) ?? token.token_id} symbol={token.symbol} icon={icons.get(token.token_id)} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className="truncate font-semibold">{token.symbol}</span>
                {risk.level === "suspicious" && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-destructive/40 bg-destructive/15 px-1.5 py-0.5 text-[10px] font-medium text-destructive">
                    <AlertTriangle size={10} /> Suspicious
                  </span>
                )}
                {risk.level === "unknown" && artwork.isSuccess && (
                  <span className="shrink-0 rounded-full border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                    Unverified
                  </span>
                )}
              </span>
              <span className="block truncate text-xs text-muted-foreground">{token.name}</span>
            </span>
            <span className="min-w-0 max-w-[42%] break-words text-right text-sm font-medium tnum">{token.known ? fmtAmount(token.balance / 10 ** token.decimals, { maximumFractionDigits: 8 }) : "—"}</span>
          </Link>
          {risk.level !== "verified" && (
            <button
              type="button"
              aria-label={`Hide ${token.symbol}`}
              title="Hide spam or unknown token"
              onClick={() => hideToken(token.token_id)}
              className="shrink-0 rounded-full p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <EyeOff size={14} />
            </button>
          )}
          <ChevronRight size={14} className="shrink-0 text-muted-foreground" />
        </div>
      );
    })}
    {hiddenTokens.length > 0 && (
      <div className="border-t border-border/50 px-1 py-2.5 text-xs text-muted-foreground">
        <button
          type="button"
          onClick={() => setShowHidden((v) => !v)}
          className="inline-flex items-center gap-1.5 hover:text-foreground"
        >
          <Eye size={13} />
          {showHidden ? "Hide" : "Show"} {hiddenTokens.length} hidden token{hiddenTokens.length === 1 ? "" : "s"}
        </button>
        {showHidden && (
          <ul className="mt-2 space-y-1.5">
            {hiddenTokens.map((token) => (
              <li key={token.token_id} className="flex items-center justify-between gap-2 rounded-lg bg-secondary/40 px-2.5 py-1.5">
                <span className="min-w-0 truncate">{token.symbol} <span className="font-mono text-[11px]">{token.token_id}</span></span>
                <button type="button" onClick={() => unhideToken(token.token_id)} className="shrink-0 text-primary hover:underline">Unhide</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    )}
  </>;
}