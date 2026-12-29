import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight, ChevronDown, ChevronRight, Coins, Network, Copy, Pencil, ImageIcon, RefreshCw } from "lucide-react";
import { PortfolioPerformance } from "@/components/portfolio-performance";
import { PortfolioTracker } from "@/components/portfolio-tracker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { listSavedAccounts, rememberAccount, renameSavedAccount } from "@/lib/keystore";
import { HomeAssets } from "@/components/home-assets";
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
import { MIRROR, getAccount, getLag, getTransactions, netAmount, txLabel, fmtTs, HASHSCAN, hbar, hbarUsdLive } from "@/lib/hedera";
import { fmtAmount, fmtUsd, fmtUsdParts } from "@/lib/display";
import { heldTokens, totalInHbar } from "@/lib/portfolio";
import { balanceChange, rangePoints, type PortfolioRange } from "@/lib/portfolio-history";
import { usePortfolioHistory } from "@/lib/use-portfolio-history";

/** Last balance seen on this device, shown while a fresh read is retried. */
function cachedAcct(id: string | null) {
  if (!id || typeof window === "undefined") return undefined;
  try { const v = localStorage.getItem(`orion.lastAcct.${id}`); return v ? JSON.parse(v) as Awaited<ReturnType<typeof getAccount>> : undefined; } catch { return undefined; }
}
import { usePreferences } from "@/lib/preferences";
import { useSecurityPreferences } from "@/lib/security-preferences";
import { showTransaction } from "@/lib/event-display";
import { readAudit, readBlocklist } from "@/lib/guard";
import { REFRESH_MS } from "@/lib/refresh";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Orion — Earn on your HBAR without giving up your keys" },
      {
        name: "description",
        content:
          "Your HBAR, secured by you alone. Bank-grade encryption, Face ID protection and effortless staking — your keys never leave this device. Store, stake, and swap on Hedera — approve every payment yourself, with a fingerprint or passphrase.",
      },
      { property: "og:title", content: "Orion — Earn on your HBAR without giving up your keys" },
      {
        property: "og:description",
        content:
          "Your HBAR, secured by you alone. Bank-grade encryption, Face ID protection and effortless staking — your keys never leave this device. Stake with any Hedera node, swap tokens, schedule payments up to 60 days ahead, and approve every payment yourself with a fingerprint or passphrase.",
      },
      { property: "og:url", content: "https://orion-hedera.app/" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Orion — Earn on your HBAR without giving up your keys" },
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
  const acct = useQuery({ queryKey: ["acct", id], queryFn: () => { if (!id) throw new Error("No account selected"); return getAccount(id).then((a) => { try { localStorage.setItem(`orion.lastAcct.${id}`, JSON.stringify(a)); } catch { /* storage full */ } return a; }); }, enabled: !!id, retry: 5, retryDelay: (n) => Math.min(800 * 2 ** n, 8000), placeholderData: (prev) => prev ?? cachedAcct(id), refetchInterval: REFRESH_MS });
  const txs = useQuery({ queryKey: ["txs", id], queryFn: () => { if (!id) throw new Error("No account selected"); return getTransactions(id); }, enabled: !!id, refetchInterval: REFRESH_MS });
  const lag = useQuery({ queryKey: ["lag"], queryFn: getLag, refetchInterval: 30000 });
  const rate = useQuery({ queryKey: ["hbar-usd"], queryFn: hbarUsdLive, refetchInterval: REFRESH_MS, retry: 5, retryDelay: (n) => Math.min(800 * 2 ** n, 8000), placeholderData: (prev) => prev });
  const portfolio = useQuery({ queryKey: ["portfolio", id], enabled: !!id, queryFn: () => { if (!id) throw new Error("No account selected"); return heldTokens(id); }, refetchInterval: REFRESH_MS, retry: 3, retryDelay: (n) => Math.min(800 * 2 ** n, 8000), placeholderData: (prev) => prev });
  const tokenCount = useQuery({
    queryKey: ["tok-count", id],
    enabled: !!id,
    refetchInterval: REFRESH_MS,
    queryFn: async () => {
      const r = await fetch(`${MIRROR}/api/v1/accounts/${id}/tokens?limit=100`);
      if (!r.ok) throw new Error(`Mirror node returned ${r.status}`);
      const j = await r.json();
      return ((j.tokens ?? []) as { balance: number }[]).filter((t) => t.balance > 0).length;
    },
  });
  const [range, setRange] = useState<PortfolioRange>("1 HR");
  const historyPoints = usePortfolioHistory(id ?? "");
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
  const change = balanceChange(rangePoints(historyPoints, range, Date.now()));

  return (
    <Shell title="Home" className={prefs.showChart ? "home-classic" : "home-classic home-chart-hidden"}>
      <PortfolioTracker key={id} accountId={id} />
      {lag.data !== undefined && lag.data > 120 && (
        <p className="mb-4 rounded-md border border-destructive/40 p-3 text-xs text-destructive">
          Hedera network data is {Math.round(lag.data / 60)} minutes behind. Balances may take a moment to update.
        </p>
      )}
      {lag.isError && <p className="mb-4 text-xs text-destructive">Hedera unreachable.</p>}

      <div className="mb-3 flex items-center gap-1">
        <div className="home-account inline-flex min-w-0 max-w-full items-center rounded-full px-3.5 py-1.5">
          <Link to="/wallet" className="inline-flex min-w-0 items-center gap-2" aria-label="Switch account">
            <span className="truncate text-[13px] font-semibold leading-none text-foreground">{walletName || (watchOnly ? "Watch-only" : "Main")}</span>
            <span className="shrink-0 font-mono text-xs leading-none text-muted-foreground">{id}</span>
            <ChevronDown size={13} className="shrink-0 text-muted-foreground" />
          </Link>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full text-muted-foreground hover:text-foreground" title="Name wallet" aria-label="Name wallet" onClick={() => { setNameDraft(walletName); setEditingName(true); }}><Pencil size={12} /></Button>
          <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full text-muted-foreground hover:text-foreground" title="Copy account ID" aria-label="Copy account ID" onClick={async () => { try { await navigator.clipboard.writeText(id); toast.success("Account ID copied"); } catch { toast.error("Copy failed"); } }}><Copy size={12} /></Button>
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
      {prefs.showWorth && prefs.showChart && (
        <Link to="/vault" search={{ section: "holdings" }} className="home-balance group relative mb-1 block transition-opacity duration-300 active:opacity-80">
          <span className="home-balance-main min-w-0">
            <span className="home-balance-label block text-[11px] font-medium uppercase text-muted-foreground">Total balance</span>
            <span data-density={numberDensity} className="home-balance-number mt-2 block leading-none text-foreground tnum">
              {parts ? <>{parts.main}{parts.frac ? <span className="text-[0.5em] font-extralight text-muted-foreground">{parts.frac}</span> : null}</> : "—"}
            </span>
          </span>
          <span className="home-balance-side">
            <span className="flex items-center justify-end gap-1.5 text-sm font-light text-muted-foreground tnum">
              <HbarLogo size={13} /><span>{hbarText.split(".")[0]}</span><span className="text-xs uppercase tracking-[0.18em]">HBAR</span>
            </span>
            <span className="mt-1.5 flex items-center justify-end gap-1.5 text-xs tnum">
              {!security.hideBalance && <span className={change === null ? "text-muted-foreground" : change >= 0 ? "text-success" : "text-destructive"}>{change === null ? "0.00" : `${change >= 0 ? "+" : ""}${change.toFixed(2)}`}%</span>}
              <span className="text-muted-foreground">{range === "All" ? "All time" : `Past ${range}`}</span>
            </span>
          </span>
        </Link>
      )}
      {prefs.showWorth && !prefs.showChart && (
        <Link to="/vault" search={{ section: "holdings" }} className="home-balance home-balance-compact group relative mb-1 block transition-opacity duration-300 active:opacity-80">
          <span className="home-balance-label block text-[11px] font-medium uppercase text-muted-foreground">Total balance</span>
          <span data-density={numberDensity} className="home-balance-number mt-2 block leading-none text-foreground tnum">
            {parts ? <>{parts.main}{parts.frac ? <span className="text-[0.5em] font-extralight text-muted-foreground">{parts.frac}</span> : null}</> : "—"}
          </span>
          <span className="home-balance-hbar mt-2 flex items-center justify-center gap-1.5 text-sm font-light text-muted-foreground tnum">
            <HbarLogo size={13} /><span>{hbarText}</span><span className="text-xs uppercase tracking-[0.18em]">HBAR</span>
          </span>
          <span className="home-balance-change mt-2 flex items-center justify-center gap-1.5 text-xs tnum">
            <span className="text-muted-foreground">{prefs.currency}</span>
            {!security.hideBalance && <span className={change === null ? "text-muted-foreground" : change >= 0 ? "text-success" : "text-destructive"}>{change === null ? "0.00" : `${change >= 0 ? "+" : ""}${change.toFixed(2)}`}%</span>}
            <span className="text-muted-foreground">{range === "All" ? "All time" : `Past ${range}`}</span>
          </span>
        </Link>
      )}

      {prefs.showChart && <div className="home-chart"><PortfolioPerformance key={id} accountId={id} hidden={security.hideBalance} range={range} onRangeChange={setRange} hideCaption={prefs.showWorth} /></div>}
      {prefs.showChart ? (
      <div className="home-actions mb-6 grid grid-cols-3 gap-2">
        <Button asChild variant="send" className="h-12 rounded-lg"><Link to="/vault" search={{ section: "send" }}><ArrowUpRight />Send</Link></Button>
        <Button asChild variant="swap" className="h-12 rounded-lg"><Link to="/vault" search={{ section: "swap" }}><ArrowLeftRight />Swap</Link></Button>
        <Button asChild variant="receive" className="h-12 rounded-lg"><Link to="/vault" search={{ section: "receive" }}><ArrowDownLeft />Receive</Link></Button>
      </div>
      ) : (
      <div className="home-actions home-actions-compact mb-6">
        <Button asChild variant="send" className="home-action-compact"><Link to="/vault" search={{ section: "send" }}><span className="home-action-icon"><ArrowUpRight /></span><span>Send</span></Link></Button>
        <Button asChild variant="swap" className="home-action-compact"><Link to="/vault" search={{ section: "swap" }}><span className="home-action-icon"><ArrowLeftRight /></span><span>Swap</span></Link></Button>
        <Button asChild variant="receive" className="home-action-compact"><Link to="/vault" search={{ section: "receive" }}><span className="home-action-icon"><ArrowDownLeft /></span><span>Receive</span></Link></Button>
      </div>
      )}
      </div>
      <div className="home-holdings">
      <div className="home-holdings-assets">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex gap-1"><Button asChild variant="secondary" size="sm" className="rounded-lg"><Link to="/vault" search={{ section: "holdings" }}><Coins size={16} />Tokens{tokenCount.data ? <span className="tnum text-muted-foreground">{tokenCount.data}</span> : null}</Link></Button>
        <Button asChild variant="ghost" size="sm"><Link to="/vault" search={{ section: "nfts" }}><ImageIcon size={16} />NFTs</Link></Button></div>
      </div>
      {acct.isError && <p className="py-4 text-xs text-destructive">{(acct.error as Error).message}</p>}
      <Link to="/vault" search={{ section: "market" }} aria-label="HBAR price chart and history" className="home-asset pt-6">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center text-primary"><HbarLogo size={32} /></span>
        <span className="shrink-0"><span className="block font-semibold">HBAR</span><span className="block text-xs text-muted-foreground">Hedera</span></span>
        <span className="min-w-0 flex-1 text-right"><span className="block text-sm font-semibold tnum [overflow-wrap:anywhere] sm:text-lg">{acct.data ? hbar(acct.data.tinybar) : "—"} ℏ</span>{prefs.showPrices && <span className="block text-xs text-muted-foreground tnum">{rate.data ? `${usd(rate.data)} per HBAR` : "—"}</span>}</span>
        <ChevronRight size={14} className="text-muted-foreground" />
      </Link>
      <HomeAssets accountId={id} />
      </div>
      <div className="home-staking mt-4 border-t border-border">
        <Link to="/stake" className="flex items-center gap-3 py-3 text-sm"><Network size={16} className="text-primary" /><span className="flex-1">{acct.data?.stakedNode != null ? `Staked to node ${acct.data.stakedNode}` : "Choose a staking node"}</span><ChevronRight size={15} className="text-muted-foreground" /></Link>
        <div className="home-rewards"><ClaimRewards key={id} compact accountId={id} pendingReward={acct.isError ? undefined : acct.data?.pendingReward} /></div>
      </div>
      </div>
      <div className="home-activity">
      <Updated at={acct.dataUpdatedAt} fetching={acct.isFetching} />
      <div className="home-activity-heading mb-3 mt-9 flex items-center justify-between">
        <h2 className="text-xs uppercase tracking-[0.25em] text-muted-foreground">Recent activity</h2>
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
