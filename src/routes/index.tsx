import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight, ChevronDown, ChevronRight, Coins, CreditCard, Eye, EyeOff, Network, TrendingDown, TrendingUp, Copy, Pencil, ImageIcon, RefreshCw } from "lucide-react";
import { PortfolioTracker } from "@/components/portfolio-tracker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { listSavedAccounts, rememberAccount, renameSavedAccount } from "@/lib/keystore";
import { HomeAssets } from "@/components/home-assets";
import { HomeNfts } from "@/components/home-nfts";
import { HomeUnfoldedChart } from "@/components/home-unfolded-chart";
import { Shell, AurionLogo } from "@/components/aurion";
import { HbarLogo } from "@/components/hbar";
import { SignBackIn } from "@/components/signin";
import { ClaimRewards } from "@/components/claim-rewards";
import { HelloGreeting } from "@/components/hello-greeting";
import { OrionName } from "@/components/orion-name";
import { OrionOverview } from "@/components/orion-overview";
import { IncomingTokens } from "@/components/incoming-tokens";
import { EmptyBalancePrompt } from "@/components/empty-balance";
import { BackupReminder } from "@/components/backup-reminder";
import { PwaInstallBanner } from "@/components/pwa-status";
import { useAccount } from "@/lib/account";
import { getAccount, getAccountTokens, getLag, getTransactions, netAmount, txLabel, fmtTs, HASHSCAN, hbar, hbarUsdLive } from "@/lib/hedera";
import { fmtAmount, fmtUsd, fmtUsdParts } from "@/lib/display";
import { heldTokens, totalInHbar } from "@/lib/portfolio";
import { balanceChange, rangePoints, type PortfolioRange } from "@/lib/portfolio-history";
import { usePortfolioHistory } from "@/lib/use-portfolio-history";
import { useUnfoldedHome } from "@/lib/use-unfolded-home";

/** Last balance seen on this device, shown while a fresh read is retried. */
function cachedAcct(id: string | null) {
  return readCachedAccount(id);
}
import { usePreferences } from "@/lib/preferences";
import { displayAccountId } from "@/lib/hip15";
import { saveSecurityPreferences, useSecurityPreferences } from "@/lib/security-preferences";
import { showTransaction } from "@/lib/event-display";
import { readAudit, readBlocklist } from "@/lib/guard";
import { REFRESH_MS } from "@/lib/refresh";
import { useMirrorWarning } from "@/lib/mirror-warning";
import { readCachedAccount, readCachedRate, writeCachedAccount } from "@/lib/wallet-cache";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Orion — Securely hold and earn on your HBAR, effortlessly." },
      {
        name: "description",
        content:
          "Your HBAR, secured by you alone. Bank-grade encryption, Face ID protection and effortless staking — your keys never leave this device. Store, stake, and swap on Hedera — approve every payment yourself, with a fingerprint or passphrase.",
      },
      { property: "og:title", content: "Orion — Securely hold and earn on your HBAR, effortlessly." },
      {
        property: "og:description",
        content:
          "Your HBAR, secured by you alone. Bank-grade encryption, Face ID protection and effortless staking — your keys never leave this device. Stake with any Hedera node, swap tokens, schedule payments up to 60 days ahead, and approve every payment yourself with a fingerprint or passphrase.",
      },
      { property: "og:url", content: "https://orion-hedera.app/" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Orion — Securely hold and earn on your HBAR, effortlessly." },
      {
        name: "twitter:description",
        content:
          "Store, stake, swap, and schedule HBAR payments on Hedera. Approve every payment yourself with a fingerprint or passphrase.",
      },
    ],
    links: [{ rel: "canonical", href: "https://orion-hedera.app/" }],
  }),
  component: Home,
});

const usd = (n: number) => fmtUsd(n);

function Home() {
  const prefs = usePreferences();
  const security = useSecurityPreferences();
  const { id, ready, bind } = useAccount();
  const acct = useQuery({ queryKey: ["acct", id], queryFn: () => { if (!id) throw new Error("No account selected"); return getAccount(id).then((a) => { writeCachedAccount(id, a); return a; }); }, enabled: !!id, retry: 5, retryDelay: (n) => Math.min(800 * 2 ** n, 8000), placeholderData: (prev) => prev ?? cachedAcct(id), refetchInterval: REFRESH_MS });
  const txs = useQuery({ queryKey: ["txs", id], queryFn: () => { if (!id) throw new Error("No account selected"); return getTransactions(id); }, enabled: !!id, refetchInterval: REFRESH_MS });
  const lag = useQuery({ queryKey: ["lag"], queryFn: getLag, refetchInterval: 30000, retry: 4, retryDelay: (n) => Math.min(800 * 2 ** n, 8000), placeholderData: (prev) => prev });
  const mirrorWarning = useMirrorWarning(lag.isError && acct.isError, !!acct.data);
  const rate = useQuery({ queryKey: ["hbar-usd"], queryFn: hbarUsdLive, refetchInterval: REFRESH_MS, retry: 5, retryDelay: (n) => Math.min(800 * 2 ** n, 8000), placeholderData: (prev) => prev ?? readCachedRate() });
  const portfolio = useQuery({ queryKey: ["portfolio", id], enabled: !!id, queryFn: () => { if (!id) throw new Error("No account selected"); return heldTokens(id); }, refetchInterval: REFRESH_MS, retry: 3, retryDelay: (n) => Math.min(800 * 2 ** n, 8000), placeholderData: (prev) => prev });
  const tokenCount = useQuery({
    queryKey: ["tok-count", id],
    enabled: !!id,
    refetchInterval: REFRESH_MS,
    queryFn: async () => {
      const j = await getAccountTokens(id!);
      return ((j.tokens ?? []) as { balance: number }[]).filter((t) => t.balance > 0).length;
    },
  });
  const range: PortfolioRange = "1 HR";
  const historyPoints = usePortfolioHistory(id ?? "");
  const unfolded = useUnfoldedHome();
  const [holdingsView, setHoldingsView] = useState<"tokens" | "nfts">("tokens");
  const [watchOnly, setWatchOnly] = useState(false);
  const [walletName, setWalletName] = useState("");
  const [nameDraft, setNameDraft] = useState("");
  const [editingName, setEditingName] = useState(false);
  useEffect(() => {
    setWalletName(id ? listSavedAccounts().find((account) => account.id === id)?.label ?? "" : "");
  }, [id]);
  useEffect(() => {
    import("@/lib/signer").then((m) => setWatchOnly(m.signMode(id).kind === "none"));
  }, [id]);

  if (!ready) return <Shell title="Home"><div /></Shell>;
  if (!id)
    return (
      <Shell title="Home" hideBranding>
        <div className="relative mb-10 flex min-h-[18rem] items-center justify-center">
          <div className="relative w-full text-center">
            <div className="mx-auto mb-7 flex w-full max-w-sm flex-col items-center justify-center gap-5">
              <OrionName className="welcome-wordmark relative -mt-12 mb-12 translate-y-6 w-40 sm:w-44" />
              <AurionLogo className="h-28 w-28" sizes="112px" crisp />
            </div>
            <HelloGreeting />
            <h1 className="mx-auto mt-5 max-w-md text-lg font-medium leading-snug text-foreground">
              Your HBAR, secured by you alone. Bank-grade encryption, Face ID protection and effortless staking — your keys never leave this device.
            </h1>
            <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-muted-foreground">
              Approve every payment yourself, with a fingerprint or passphrase.
            </p>
          </div>
        </div>
        <div className="welcome-actions mx-auto w-full max-w-md space-y-3">
          <SignBackIn onIn={bind} />
          <Link to="/wallet" className="btn w-full">Create or connect a wallet</Link>
          <button type="button" className="btn-ghost w-full text-sm" onClick={() => { bind("0.0.800"); toast("Demo: watching Hedera's public reward account. Read-only.") }}>
            Try a demo first
          </button>
          <p className="text-center text-xs text-muted-foreground">The demo shows a real public Hedera account. Nothing can be sent.</p>
        </div>
        <OrionOverview compact />
        <footer className="mt-10 border-t border-border/60 pt-5 text-center text-xs text-muted-foreground">
          <nav aria-label="Legal and security" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            <Link to="/security" className="hover:text-foreground">Security</Link>
            <Link to="/terms" className="hover:text-foreground">Terms</Link>
            <Link to="/privacy" className="hover:text-foreground">Privacy Policy</Link>
            <Link to="/changelog" className="hover:text-foreground">Changelog</Link>
          </nav>
        </footer>
      </Shell>
    );

  const signOut = () => {
    if (confirm("Sign out of this account on this device? Your saved key stays, so you can sign back in.")) bind(null);
  };

  const total = totalInHbar(acct.data ? acct.data.tinybar / 1e8 : null, portfolio.data ?? []);
  const parts = total !== null && rate.data ? fmtUsdParts(total * rate.data) : null;
  const hbarText = total !== null ? fmtAmount(total, { maximumFractionDigits: 2 }) : "—";
  const effChars = (parts ? parts.main.length : 1) + (parts ? parts.frac.length * 0.6 : 0) + hbarText.length;
  const numberDensity = effChars <= 18 ? "regular" : effChars <= 22 ? "compact" : effChars <= 26 ? "dense" : "small";
  // A small raised currency sign beside the digits, whatever the chosen currency.
  const symbolMatch = parts ? /^([^\d•-]+)(.*)$/.exec(parts.main) : null;
  const balanceSymbol = symbolMatch?.[1]?.trim() ?? "";
  const balanceDigits = symbolMatch?.[2] ?? parts?.main ?? "";
  const change = balanceChange(rangePoints(historyPoints, range, Date.now()));

  return (
    <Shell title="Home" className={`home-classic home-chart-hidden${unfolded ? " home-unfolded" : ""}`} hideBuy>
      <PortfolioTracker key={id} accountId={id} />
      {lag.data !== undefined && lag.data > 120 && (
        <p className="mb-4 rounded-md border border-destructive/40 p-3 text-xs text-destructive">
          Hedera network data is {Math.round(lag.data / 60)} minutes behind. Balances may take a moment to update.
        </p>
      )}
      {mirrorWarning && <p className="mb-4 text-xs text-muted-foreground">{mirrorWarning}</p>}

      <div className="home-account-bar mb-3 flex items-center gap-1">
        <div className="home-account inline-flex min-w-0 max-w-full items-center rounded-full px-3.5 py-1.5">
          <Link to="/wallet" className="inline-flex min-w-0 items-center gap-2" aria-label="Switch account">
            <span className="truncate text-[13px] font-semibold leading-none text-foreground">{walletName || (watchOnly ? "Watch-only" : "Main")}</span>
            <span className="shrink-0 font-mono text-xs leading-none text-muted-foreground">{displayAccountId(id, prefs.showChecksum)}</span>
            <ChevronDown size={13} className="shrink-0 text-muted-foreground" />
          </Link>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full text-muted-foreground hover:text-foreground" title="Name wallet" aria-label="Name wallet" onClick={() => { setNameDraft(walletName); setEditingName(true); }}><Pencil size={12} /></Button>
          <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full text-muted-foreground hover:text-foreground" title="Copy account ID" aria-label="Copy account ID" onClick={async () => { try { await navigator.clipboard.writeText(displayAccountId(id, prefs.showChecksum)); toast.success("Account ID copied"); } catch { toast.error("Copy failed"); } }}><Copy size={12} /></Button>
        </div>
      </div>
      <Dialog open={editingName} onOpenChange={setEditingName}>
        <DialogContent>
          <DialogTitle>Name your wallet</DialogTitle>
          <DialogDescription>Saved on this device. Your account ID stays the same.</DialogDescription>
          <form className="space-y-4" onSubmit={async (event) => {
            event.preventDefault();
            const name = nameDraft.trim();
            await rememberAccount(id);
            await renameSavedAccount(id, name);
            setWalletName(name);
            setEditingName(false);
            toast.success("Wallet name saved");
          }}>
            <Input aria-label="Wallet name" placeholder="Wallet name" value={nameDraft} onChange={(event) => setNameDraft(event.target.value)} autoFocus />
            <Button type="submit" className="w-full">Save</Button>
          </form>
        </DialogContent>
      </Dialog>
      <IncomingTokens accountId={id} tinybar={acct.data?.tinybar ?? null} />
      <BackupReminder accountId={id} />
      <PwaInstallBanner />
      {acct.data?.tinybar === 0 && (
        <div className="mb-4">
          <EmptyBalancePrompt
            title="Your wallet has no HBAR yet"
            description="Buy or receive HBAR to start sending, staking, swapping, or scheduling payments."
          />
        </div>
      )}
      <div className="home-overview">
      <div className="home-summary">
      {prefs.showWorth && (
        <div className="home-balance home-balance-compact">
          <div className="home-balance-caption">
            <span>Portfolio</span>
            <span className="home-balance-currency">{prefs.currency}</span>
            <button type="button" className="home-balance-eye" aria-label={security.hideBalance ? "Show balance" : "Hide balance"} aria-pressed={security.hideBalance} onClick={() => saveSecurityPreferences({ hideBalance: !security.hideBalance })}>
              {security.hideBalance ? <EyeOff size={15} strokeWidth={1.7} /> : <Eye size={15} strokeWidth={1.7} />}
            </button>
          </div>
          <div className="home-balance-figure">
            <Link to="/vault" search={{ section: "holdings" }} className="home-balance-number tnum" aria-label="Portfolio holdings" data-density={numberDensity}>
              {parts ? <>{balanceSymbol ? <span className="home-balance-symbol">{balanceSymbol}</span> : null}{balanceDigits}{parts.frac ? <span className="home-balance-cents">{parts.frac}</span> : null}</> : "—"}
            </Link>
          </div>
          <Link to="/performance" className="home-balance-change tnum" aria-label="Portfolio performance">
            {!security.hideBalance && <span className="home-balance-trend" data-trend={change === null ? "flat" : change >= 0 ? "up" : "down"}>
              {change !== null && (change >= 0 ? <TrendingUp size={13} strokeWidth={2} /> : <TrendingDown size={13} strokeWidth={2} />)}
              {change === null ? "0.00" : `${change >= 0 ? "+" : ""}${change.toFixed(2)}`}%
            </span>}
            <span className="home-balance-period">Past {range}</span>
          </Link>
        </div>
      )}

      {unfolded && (
        <div className="home-holdings-switch home-holdings-switch-unfolded">
          <Button type="button" variant={holdingsView === "tokens" ? "secondary" : "ghost"} size="sm" className="rounded-lg" aria-pressed={holdingsView === "tokens"} onClick={() => setHoldingsView("tokens")}><Coins size={16} />Tokens{tokenCount.data ? <span className="tnum text-muted-foreground">{tokenCount.data}</span> : null}</Button>
          <Button type="button" variant={holdingsView === "nfts" ? "secondary" : "ghost"} size="sm" aria-pressed={holdingsView === "nfts"} onClick={() => setHoldingsView("nfts")}><ImageIcon size={16} />NFTs</Button>
        </div>
      )}

      <div className="home-actions home-actions-compact">
        <Button asChild variant="send" className="home-action-compact"><Link to="/vault" search={{ section: "send" }}><span className="home-action-icon"><ArrowUpRight strokeWidth={1.6} /></span><span>Send</span></Link></Button>
        <Button asChild variant="swap" className="home-action-compact"><Link to="/vault" search={{ section: "swap" }}><span className="home-action-icon"><ArrowLeftRight strokeWidth={1.6} /></span><span>Swap</span></Link></Button>
        <Button asChild variant="receive" className="home-action-compact"><Link to="/vault" search={{ section: "receive" }}><span className="home-action-icon"><ArrowDownLeft strokeWidth={1.6} /></span><span>Receive</span></Link></Button>
        <Button asChild variant="secondary" className="home-action-compact"><Link to="/vault" search={{ section: "buy" }}><span className="home-action-icon"><CreditCard strokeWidth={1.6} /></span><span>Buy</span></Link></Button>
      </div>
      {unfolded && <HomeUnfoldedChart accountId={id} />}
      </div>
      <div className="home-holdings">
      <div className="home-holdings-assets">
      {!unfolded && <div className="home-holdings-switch mb-2 flex items-center justify-between">
        <div className="flex gap-1"><Button asChild variant="secondary" size="sm" className="rounded-lg"><Link to="/vault" search={{ section: "holdings" }}><Coins size={16} />Tokens{tokenCount.data ? <span className="tnum text-muted-foreground">{tokenCount.data}</span> : null}</Link></Button>
        <Button asChild variant="ghost" size="sm"><Link to="/vault" search={{ section: "nfts" }}><ImageIcon size={16} />NFTs</Link></Button></div>
      </div>}
      {acct.isError && <p className="py-4 text-xs text-destructive">{(acct.error as Error).message}</p>}
      {(!unfolded || holdingsView === "tokens") && <>
      <Link to="/vault" search={{ section: "market" }} aria-label="HBAR price chart and history" className="home-asset pt-6">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center"><HbarLogo size={32} className="hbar-asset-glyph" /></span>
        <span className="shrink-0"><span className="block font-semibold">HBAR</span><span className="block text-xs text-muted-foreground">Hedera</span></span>
        <span className="min-w-0 flex-1 text-right"><span className="block text-sm font-semibold tnum [overflow-wrap:anywhere] sm:text-lg">{acct.data ? hbar(acct.data.tinybar) : "—"} ℏ</span>{prefs.showPrices && <span className="block text-xs text-muted-foreground tnum">{rate.data ? `${usd(rate.data)} per HBAR` : "—"}</span>}</span>
        <ChevronRight size={14} className="text-muted-foreground" />
      </Link>
      <HomeAssets accountId={id} />
      </>}
      {unfolded && holdingsView === "nfts" && <HomeNfts accountId={id} />}
      </div>
      <div className="home-staking mt-4 border-t border-border">
        <Link to="/stake" className="flex items-center gap-3 py-3 text-sm"><Network size={16} className="text-primary" /><span className="flex-1">{acct.data?.stakedNode != null ? `Staked to node ${acct.data.stakedNode}` : "Choose a staking node"}</span><ChevronRight size={15} className="text-muted-foreground" /></Link>
        <div className="home-rewards"><ClaimRewards key={id} compact accountId={id} pendingReward={acct.isError ? undefined : acct.data?.pendingReward} /></div>
      </div>
      </div>
      <div className="home-activity">
      <Updated at={acct.dataUpdatedAt} fetching={acct.isFetching} />
      <div className="home-activity-heading mb-3 mt-9 flex items-center justify-between">
        <h2 className="text-xs uppercase tracking-[0.25em] text-muted-foreground">Recent events</h2>
        <Button variant="ghost" size="icon" aria-label="Refresh activity" disabled={txs.isFetching} onClick={() => txs.refetch()}>
          <RefreshCw size={16} className={txs.isFetching ? "animate-spin" : ""} />
        </Button>
      </div>
      <div className="home-receipts panel divide-y divide-border overflow-hidden">
        {txs.isPending && <p className="px-5 py-5 text-sm text-muted-foreground">Loading receipts…</p>}
        {txs.isError && <p className="px-5 py-5 text-sm text-destructive">{(txs.error as Error).message}</p>}
        {txs.data?.length === 0 && <p className="px-5 py-5 font-sans text-sm text-muted-foreground">No receipts yet.</p>}
        {txs.data?.filter((t) => showTransaction(t, id, prefs, readBlocklist(), readAudit().filter((r) => r.action === "swap fee" && r.ok).flatMap((r) => r.txId ? [r.txId] : []))).map((t) => {
          const n = netAmount(t, id);
          const received = n > 0;
          const ok = !t.result || t.result === "SUCCESS";
          return (
            <a key={t.transaction_id + t.consensus_timestamp} href={`${HASHSCAN}/transaction/${t.consensus_timestamp}`} target="_blank" rel="noreferrer"
              className="flex items-center gap-3 px-5 py-4 transition-colors hover:bg-secondary/40">
              <span className={`shrink-0 ${received ? "text-foreground" : "text-muted-foreground"}`}>
                {received ? <ArrowDownLeft size={20} strokeWidth={1.8} /> : <ArrowUpRight size={20} strokeWidth={1.8} />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="home-receipt-title font-sans text-sm font-medium leading-tight text-foreground">{received ? "Received" : n < 0 ? "Sent" : txLabel(t.name)}</p>
                  <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${ok ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive"}`}>
                    {ok ? "Success" : "Failed"}
                  </span>
                </div>
                <p className="mt-1 break-words font-sans text-[11px] text-muted-foreground tnum">
                  {fmtTs(t.consensus_timestamp)} · <span className="text-primary">HashScan ↗</span>
                </p>
              </div>
              <span className={`home-receipt-amount shrink-0 whitespace-nowrap text-right font-sans text-sm font-medium tnum ${received ? "text-success" : "text-muted-foreground"}`}>
                {received ? "+" : ""}{hbar(n)} ℏ
              </span>
            </a>
          );
        })}
      </div>
      </div>
      </div>
      <Button variant="outline" onClick={signOut} className="mt-9 w-full text-muted-foreground">
        Sign out
      </Button>
    </Shell>
  );
}

function Updated({ at, fetching }: { at: number; fetching: boolean }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  if (!at) return null;
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  return (
    <p className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground tnum">
      <span className={`h-1.5 w-1.5 rounded-full bg-success ${fetching ? "animate-ping" : ""}`} />
      {s < 5 ? "Updated just now" : `Updated ${s}s ago`}
    </p>
  );
}
