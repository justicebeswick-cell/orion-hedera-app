import { apiUrl } from "@/lib/api-base";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw, Copy, Check, ExternalLink, ShieldAlert, CreditCard, ChartNoAxesCombined } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RateFeed } from "@/lib/exchange-rates";
import { EXCHANGES } from "@/lib/exchanges";
import { hbarUsdLive } from "@/lib/hedera";
import { fmtAmount } from "@/lib/display";
import { usePreferences } from "@/lib/preferences";
import { displayAccountId } from "@/lib/hip15";
import {
  DEFAULT_ONRAMP_ID,
  ONRAMP_PROVIDERS,
  estimatePurchase,
  getOnRampProvider,
  validateBuyAmount,
  type OnRampProviderId,
} from "@/lib/onramp";
import { Panel, Label } from "@/components/aurion";

const PRESET_USD = [50, 100, 250, 500] as const;

/** Buy HBAR via a swappable fiat on-ramp provider (prefilled with your wallet address) or compare exchange rates. */
export function BuyHbar({ id }: { id: string }) {
  return (
    <div className="space-y-4">
      <DirectOnRamp id={id} />
      <BuyOnExchange id={id} />
    </div>
  );
}

function DirectOnRamp({ id }: { id: string }) {
  const [providerId, setProviderId] = useState<OnRampProviderId>(DEFAULT_ONRAMP_ID);
  const [rawAmount, setRawAmount] = useState("100");
  const [copied, setCopied] = useState(false);

  const priceQuery = useQuery({
    queryKey: ["hbar-usd"],
    queryFn: hbarUsdLive,
    refetchInterval: 30_000,
    retry: 2,
  });

  const provider = getOnRampProvider(providerId);
  const check = validateBuyAmount(rawAmount, provider);
  const estimate = check.ok ? estimatePurchase(check.amount, priceQuery.data ?? null, provider) : null;
  const checkoutUrl = check.ok ? provider.buildUrl({ accountId: id, fiatAmount: check.amount, fiatCurrency: "USD" }) : null;

  const shownId = displayAccountId(id, usePreferences().showChecksum);
  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(shownId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Panel className="vault-onramp-tool">
      <div className="vault-tool-heading"><span className="vault-tool-icon"><CreditCard size={23} /></span><div><h2>Buy HBAR</h2><p>Delivered to your wallet</p></div><span className="vault-network">USD</span></div>
      <p className="mb-4 text-sm text-muted-foreground">
        Buy HBAR with Apple Pay, Google Pay, card, or bank transfer. Your Hedera address is prefilled automatically.
      </p>

      <div className="mb-3">
        <p className="mb-1.5 text-xs text-muted-foreground">Amount (USD)</p>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">$</span>
          <input
            aria-label="Purchase amount in USD"
            className="field vault-purchase-amount pl-7 tnum"
            inputMode="decimal"
            placeholder="100"
            value={rawAmount}
            onChange={(e) => setRawAmount(e.target.value.replace(",", "."))}
          />
        </div>
        <div className="vault-segment mt-3">
          {PRESET_USD.map((preset) => (
            <Button variant="ghost"
              key={preset}
              type="button"
              data-no-swipe
              onClick={() => setRawAmount(String(preset))}
              aria-pressed={rawAmount === String(preset)} className="tnum"
            >
              ${preset}
            </Button>
          ))}
        </div>
        {!check.ok && <p role="alert" className="mt-2 text-xs text-destructive">{check.error}</p>}
      </div>

      <div className="mb-4">
        <p className="mb-1.5 text-xs text-muted-foreground">Payment provider</p>
        <div className="vault-provider-options" role="radiogroup" aria-label="Choose a payment provider">
          {ONRAMP_PROVIDERS.map((p) => {
            const active = p.id === provider.id;
            return (
              <Button variant="outline"
                key={p.id}
                type="button"
                role="radio"
                aria-checked={active}
                data-no-swipe
                onClick={() => setProviderId(p.id)}
                className="vault-provider-option"
              >
                <span className="block text-xs font-semibold">{p.name}</span>
                <span className="mt-0.5 block text-[10px] text-muted-foreground">{p.badge}</span>
              </Button>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">
          {provider.paymentMethods.join(" · ")} — {provider.tradeoff}
        </p>
      </div>

      <div className="mb-4 rounded-xl border border-border/80 bg-secondary/40 p-3 text-xs">
        <div className="flex items-center justify-between gap-2 pb-2">
          <span className="text-muted-foreground">Delivering to</span>
          <Button variant="ghost" size="sm" type="button" data-no-swipe onClick={copyAddress} className="inline-flex items-center gap-1 font-mono text-foreground">
            <span>{shownId}</span>
            {copied ? <Check size={12} /> : <Copy size={12} />}
          </Button>
        </div>
        {estimate && (
          <dl className="space-y-1.5 border-t border-border/60 pt-2 tnum">
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Estimated provider fee (~{(provider.estimatedFeePct * 100).toFixed(1)}%)</dt>
              <dd>${estimate.estimatedFeeUsd.toFixed(2)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Estimated Hedera network fee</dt>
              <dd>&lt; $0.01</dd>
            </div>
            <div className="flex justify-between gap-2 border-t border-border/60 pt-2 text-sm font-semibold">
              <dt>Estimated HBAR received</dt>
              <dd className="text-primary">
                {priceQuery.isPending
                  ? "Loading…"
                  : estimate.estimatedHbar !== null
                    ? `~${fmtAmount(estimate.estimatedHbar, { maximumFractionDigits: 2 })} ℏ`
                    : "Calculated at checkout"}
              </dd>
            </div>
          </dl>
        )}
      </div>

      {checkoutUrl ? (
        <Button asChild className="h-11 w-full">
          <a data-no-swipe href={checkoutUrl} target="_blank" rel="noopener noreferrer">
            Continue to {provider.name}
            <ExternalLink size={15} />
          </a>
        </Button>
      ) : (
        <Button className="h-11 w-full" disabled>
          Enter a valid amount to continue
        </Button>
      )}

      <div className="mt-3 flex items-start gap-2 rounded-lg border border-border/70 bg-background/40 p-2.5 text-[11px] leading-relaxed text-muted-foreground">
        <ShieldAlert size={14} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
        <p>
          Payment, identity verification (KYC), and HBAR delivery are handled by <strong className="font-medium text-foreground">{provider.name}</strong>, not Orion. Final fees and exchange rate are confirmed on {provider.name}&apos;s checkout screen before you pay.
        </p>
      </div>
    </Panel>
  );
}

function BuyOnExchange({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  const feed = useQuery<RateFeed>({
    queryKey: ["exchange-hbar-rates"],
    queryFn: async ({ signal }) => {
      const response = await fetch(apiUrl("/api/hbar-rates"), { cache: "no-store", signal });
      if (!response.ok) throw new Error("Exchange prices unavailable");
      const data = await response.json();
      if (!Array.isArray(data.rates) || typeof data.at !== "number") throw new Error("Exchange prices unavailable");
      return data;
    },
    refetchInterval: 30000,
    retry: false,
  });
  const priced = EXCHANGES.map((e) => {
    const rate = feed.data?.rates.find((r) => r.id === e.id);
    return { ...e, price: rate?.price ?? null, detail: rate?.detail ?? "Loading…" };
  });
  const best = Math.min(...priced.map((p) => p.price ?? Infinity));

  const shownId = displayAccountId(id, usePreferences().showChecksum);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shownId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { setCopied(false); }
  };

  return (
    <Panel className="vault-exchanges-tool">
      <div className="vault-tool-heading"><span className="vault-tool-icon"><ChartNoAxesCombined size={22} /></span><div><h2>Exchange prices</h2><p>Compare HBAR markets</p></div></div>
      <p className="mb-4 text-sm text-muted-foreground">Prefer your own exchange? Copy your wallet address and compare live HBAR market prices below.</p>

      <Button variant="outline" data-no-swipe onClick={copy} className="mb-4 flex h-auto w-full items-center justify-between px-3 py-3 text-left">
        <span className="font-mono text-sm">{shownId}</span>
        <span className="flex items-center gap-1.5 text-xs font-medium text-primary"><Copy />{copied ? "Copied" : "Copy"}</span>
      </Button>

      <div className="mb-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <div className="min-w-0"><p>Price per HBAR (USD)</p><p aria-live="polite" className="mt-1">{feed.isError ? "Refresh failed · try again" : feed.isFetching ? "Refreshing…" : feed.data ? `Updated ${new Date(feed.data.at).toLocaleTimeString()} · every 30s` : "Loading…"}</p></div>
        <Button data-no-swipe variant="outline" size="icon" aria-label="Refresh live rates" title="Refresh live rates" disabled={feed.isFetching} onClick={() => void feed.refetch()}><RefreshCw className={feed.isFetching ? "animate-spin motion-reduce:animate-none" : ""} /></Button>
      </div>
      <ul className="vault-exchange-list divide-y divide-border overflow-hidden">
        {priced.map((e) => (
          <li key={e.id}>
            <div className="flex items-center justify-between gap-3 px-3 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-sm font-medium">
                  {e.name}
                  {e.price !== null && e.price === best && <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">Lowest listed</span>}
                </div>
                <div className="text-xs text-muted-foreground">{feed.isError ? "Previous rate · refresh failed" : e.detail}</div>
              </div>
              <div className="shrink-0 text-right">
                <div className="font-mono text-sm">{e.price !== null ? `$${e.price.toFixed(5)}` : "—"}</div>
                <Button asChild variant="link" size="sm" className="h-6 px-0 text-xs"><a data-no-swipe href={e.url} target="_blank" rel="noopener noreferrer" aria-label={`Visit ${e.name}`} title={`Open ${e.name} · ${new URL(e.url).hostname}`}>Visit <ExternalLink /></a></Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">Market prices are not final purchase quotes. Payment fees, spreads and withdrawal fees can change the total. Payment methods depend on your country and provider.</p>
    </Panel>
  );
}
