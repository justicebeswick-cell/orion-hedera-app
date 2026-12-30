import { toast } from "sonner";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Eye, EyeOff, Wallet, ArrowDownLeft, ArrowUpRight, ArrowLeftRight, ArrowDownUp, CalendarClock, History, ShieldCheck, Receipt, Coins, BookUser, CreditCard, ChartNoAxesCombined, ImageIcon, Check, X, ChevronDown, ExternalLink, LockKeyhole, Network } from "lucide-react";
import { CROSS_CHAIN_ENABLED } from "@/lib/feature-flags";
import { CrossChain } from "@/components/cross-chain";
import { SwapAmountInput, groupSwapInput, swapDisplayAmount, exactSwapInput } from "@/components/swap-amount";
import { usePreferences, showAuditEvent } from "@/lib/preferences";
import { NftGallery } from "@/components/nft-gallery";
import { ReceivePanel } from "@/components/receive-panel";
import { TokenStudio } from "@/components/token-studio";
import { HbarMarket } from "@/components/hbar-market";
import { HbarEtf } from "@/components/hbar-etf";
import { BuyHbar } from "@/components/buy-hbar";
import { IncomingTokens } from "@/components/incoming-tokens";
import { EmptyBalancePrompt } from "@/components/empty-balance";
import { FirstTimeTip } from "@/components/first-time-tip";
import { SchedulePanel } from "@/components/schedule-panel";
import { VaultDeck } from "@/components/vault-deck";
import { RecipientField, ContactsPanel } from "@/components/contacts";
import { Button } from "@/components/ui/button";
import { Shell, Panel, Label, BindAccount, SignButton } from "@/components/aurion";
import { HbarLogo } from "@/components/hbar";
import { useAccount } from "@/lib/account";
import { getAccount, hbar, hbarUsdLive, HASHSCAN, MIRROR } from "@/lib/hedera";
import { fmtAmount, fmtUsd } from "@/lib/display";
import { heldTokens } from "@/lib/portfolio";
import { REFRESH_MS } from "@/lib/refresh";
import { accountPlaceholder, readCachedRate } from "@/lib/wallet-cache";
import { EVM_RE, isHbarRecipient, normalizeRecipient, parseTypedAccountId } from "@/lib/recipient";
import { parsePaymentRequest } from "@/lib/payment-links";
import { assessTokenSafety, hideToken, unhideToken, useHiddenTokens } from "@/lib/safety";
import { sendHbar, sendToken, signMode, writeAuditRecord, unsignedHbarTransfer } from "@/lib/signer";
import { audit, checkSend, getLimits, setLimits, readAudit, recordSend, type AuditEntry } from "@/lib/guard";
import { useEffect } from "react";
import { HBAR, LP_FEE, SERVICE_FEE, TREASURY, executeSwap, fmtUnits, listTokens, quote, toUnits, tokenBalance, type Step, type SwapToken } from "@/lib/swap";

export const Route = createFileRoute("/vault")({
  validateSearch: (search: Record<string, unknown>): {
    section?: string | undefined;
    scan?: boolean | undefined;
    to?: string | undefined;
    amount?: string | undefined;
    memo?: string | undefined;
    uri?: string | undefined;
  } => ({
    section: typeof search["section"] === "string" ? search["section"] : undefined,
    scan: search["scan"] === true || search["scan"] === "true" ? true : undefined,
    to: typeof search["to"] === "string" ? search["to"] : undefined,
    amount:
      typeof search["amount"] === "string"
        ? search["amount"]
        : typeof search["amount"] === "number" && Number.isFinite(search["amount"])
          ? String(search["amount"])
          : undefined,
    memo: typeof search["memo"] === "string" ? search["memo"] : undefined,
    uri: typeof search["uri"] === "string" ? search["uri"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Vault — Orion" },
      { name: "description", content: "Send, receive, swap, stake, and schedule HBAR payments on Hedera. Approve every payment yourself." },
      { property: "og:title", content: "Vault — Orion" },
      { property: "og:description", content: "Hold HBAR on Hedera. Nothing moves unless you approve it." },
      { property: "og:url", content: "https://orion-hedera.app/vault" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://orion-hedera.app/vault" }],
  }),
  component: Vault,
});

function Vault() {
  const { section, scan, to, amount, memo, uri } = Route.useSearch();
  const { id, ready, bind } = useAccount();
  const parsedUri = uri ? parsePaymentRequest(uri, true) : null;
  const initialTo = parsedUri?.to ?? to;
  const initialAmount = parsedUri?.amount ?? amount;
  const initialMemo = parsedUri?.memo ?? memo;
  const activeSection = section === "holdings" || section === "nfts" ? "assets" : section ?? (initialTo ? "send" : undefined);
  const [visibleSection, setVisibleSection] = useState("send");
  const queryClient = useQueryClient();
  const acct = useQuery({ queryKey: ["acct", id], queryFn: () => { if (!id) throw new Error("No account selected"); return getAccount(id); }, enabled: !!id, retry: false, refetchInterval: REFRESH_MS, placeholderData: () => accountPlaceholder(id, queryClient) });
  if (!ready) return <Shell title="Vault"><div /></Shell>;
  if (!id) return <Shell title="Vault"><BindAccount onBind={bind} /><Link to="/wallet" className="btn mt-3 w-full">Create or connect a wallet</Link></Shell>;

  return (
    <Shell title="Vault" className="vault-workspace">
      <IncomingTokens accountId={id} tinybar={acct.data?.tinybar ?? null} />
      <VaultDeck activeKey={activeSection} onActiveChange={setVisibleSection} pages={[
        { key: "send", label: "Send", icon: ArrowUpRight, content: <Panel className="vault-transfer-tool"><div className="vault-tool-heading"><span className="vault-tool-icon"><ArrowUpRight size={22} /></span><div><h2>Send HBAR</h2><p>From <span className="tnum">{id}</span></p></div><span className="vault-network">Mainnet</span></div><SendForm id={id} tinybar={acct.data?.tinybar ?? null} scan={scan ?? false} initialTo={initialTo} initialAmount={initialAmount} initialMemo={initialMemo} onSent={() => acct.refetch()} /></Panel> },
        { key: "receive", label: "Receive", icon: ArrowDownLeft, content: <ReceivePanel accountId={id} /> },
        { key: "swap", label: "Swap", icon: ArrowLeftRight, content: <SwapPanel id={id} tinybar={acct.data?.tinybar ?? null} onSwapped={() => acct.refetch()} /> },
        ...(CROSS_CHAIN_ENABLED ? [{ key: "cross-chain", label: "Cross Chain", icon: Network, content: <CrossChain active={visibleSection === "cross-chain"} /> }] : []),
        { key: "assets", label: "Assets", icon: Wallet, content: <Assets key={id} id={id} tinybar={acct.data?.tinybar ?? null} initialView={section === "nfts" ? "nfts" : "all"} /> },
        { key: "market", label: "Market & ETF", icon: ChartNoAxesCombined, content: <div className="vault-market-layout"><HbarMarket /><HbarEtf /></div> },
        { key: "buy", label: "Buy", icon: CreditCard, content: <BuyHbar id={id} /> },
        { key: "schedule", label: "Payments", icon: CalendarClock, content: <SchedulePanel id={id} tinybar={acct.data?.tinybar ?? null} /> },
        { key: "contacts", label: "Contacts", icon: BookUser, content: <ContactsPanel /> },
        { key: "limits", label: "Limits", icon: ShieldCheck, content: <LimitsPanel /> },
        { key: "events", label: "Events", icon: History, content: <EventsPanel /> },
      ]} />
    </Shell>
  );
}

const usd = (n: number) => fmtUsd(n);

function Assets({ id, tinybar, initialView }: { id: string; tinybar: number | null; initialView: "all" | "nfts" }) {
  const [view, setView] = useState<"all" | "tokens" | "nfts" | "create">(initialView);
  useEffect(() => setView(initialView), [initialView]);
  return <div className="vault-assets">
    <div className="vault-segment" role="tablist" aria-label="Asset views">
      {([{ key: "all", label: "All assets", icon: Wallet }, { key: "tokens", label: "Tokens", icon: Coins }, { key: "nfts", label: "NFTs", icon: ImageIcon }, { key: "create", label: "Create", icon: Receipt }] as const).map((item) => <Button key={item.key} variant="ghost" role="tab" aria-selected={view === item.key} aria-controls={`assets-${item.key}`} onClick={() => setView(item.key)}><item.icon size={15} />{item.label}</Button>)}
    </div>
    <div id="assets-all" className="vault-assets-content">
      <div id="assets-tokens" hidden={view !== "all" && view !== "tokens"}><Dashboard id={id} tinybar={tinybar} /></div>
      <div id="assets-nfts" hidden={view !== "all" && view !== "nfts"}><NftGallery key={id} accountId={id} /></div>
      <div id="assets-create" hidden={view !== "create"}><TokenStudio key={`studio-${id}`} accountId={id} /></div>
    </div>
  </div>;
}

function Dashboard({ id, tinybar }: { id: string; tinybar: number | null }) {
  const list = useQuery({ queryKey: ["swap-tokens"], queryFn: listTokens, staleTime: 10 * 60_000 });
  const rate = useQuery({ queryKey: ["hbar-usd"], queryFn: hbarUsdLive, refetchInterval: REFRESH_MS, placeholderData: (prev) => prev ?? readCachedRate() });
  const held = useQuery({ queryKey: ["portfolio", id], refetchInterval: REFRESH_MS, queryFn: () => heldTokens(id), placeholderData: (prev) => prev });
  const [sending, setSending] = useState<string | null>(null);
  const hiddenIds = useHiddenTokens();
  const [showHidden, setShowHidden] = useState(false);

  const rows = (held.data ?? []).filter((row) => !row.nft);
  const visibleRows = rows.filter((row) => !hiddenIds.includes(row.token_id));
  const hiddenRows = rows.filter((row) => hiddenIds.includes(row.token_id));
  const hb = tinybar != null ? tinybar / 1e8 : null;
  const px = rate.data;

  return (
    <Panel className="vault-holdings">
        <div className="vault-section-title"><h2>Tokens</h2><span className="vault-subtle tnum">{visibleRows.length + 1} {visibleRows.length === 0 ? "asset" : "assets"}</span></div>

        <ul className="mt-4 divide-y divide-border">
          <li className="vault-asset-row flex items-center gap-3 py-3">
            <span className="vault-asset-symbol"><HbarLogo size={28} /></span>
            <div className="min-w-0 flex-1"><p className="font-semibold">HBAR</p><p className="text-xs text-muted-foreground">Hedera</p></div>
            <div className="text-right"><p className="font-semibold tnum">{tinybar != null ? hbar(tinybar) : "—"}</p><p className="text-xs text-muted-foreground tnum">{hb != null && px ? usd(hb * px) : ""}</p></div>
          </li>
          {visibleRows.map((h) => {
            const t = list.data?.find((x) => x.id === h.token_id);
            const tok: SwapToken = t ?? { id: h.token_id, symbol: h.symbol, name: h.name, decimals: h.decimals };
            const risk = assessTokenSafety({ id: h.token_id, symbol: tok.symbol, name: tok.name, verified: t?.verified });
            const open = sending === h.token_id;
            return (
              <li key={h.token_id} className="vault-asset-row py-3">
                <div className="flex items-center gap-3">
                  <span className="vault-asset-symbol"><TokIcon t={tok} size={30} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate font-semibold">{tok.symbol}</p>
                      {risk.level === "suspicious" && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-destructive/40 bg-destructive/15 px-1.5 py-0.5 text-[10px] font-medium text-destructive">
                          <AlertTriangle size={10} /> Suspicious
                        </span>
                      )}
                      {risk.level === "unknown" && list.isSuccess && (
                        <span className="shrink-0 rounded-full border border-border bg-secondary/40 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                          Unverified
                        </span>
                      )}
                    </div>
                    <a href={`${HASHSCAN}/token/${h.token_id}`} target="_blank" rel="noreferrer" className="font-mono text-xs text-muted-foreground">{h.token_id}</a>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold tnum">{fmtUnits(BigInt(h.balance), h.decimals)}</p>
                    <p className="text-xs text-muted-foreground tnum">{h.inHbar != null && px ? usd(h.inHbar * px) : "no price"}</p>
                  </div>
                  {risk.level !== "verified" && (
                    <Button variant="ghost" size="icon"
                      type="button"
                      aria-label={`Hide ${tok.symbol}`}
                      title="Hide spam or unknown token"
                      onClick={() => hideToken(h.token_id)}
                      className="rounded-full p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
                    >
                      <EyeOff size={14} />
                    </Button>
                  )}
                  <Button variant="ghost" size="icon" title={open ? "Close transfer" : `Send ${tok.symbol}`} aria-label={open ? `Close ${tok.symbol} transfer` : `Send ${tok.symbol}`} onClick={() => setSending(open ? null : h.token_id)}>{open ? <X size={16} /> : <ArrowUpRight size={16} />}</Button>
                </div>
                {open && <TokenSend id={id} tok={tok} balance={BigInt(h.balance)} onSent={() => held.refetch()} />}
              </li>
            );
          })}
        </ul>
        {hiddenRows.length > 0 && (
          <div className="mt-3 border-t border-border/50 pt-2.5 text-xs text-muted-foreground">
            <Button variant="ghost" type="button" onClick={() => setShowHidden((v) => !v)} className="inline-flex items-center gap-1.5 hover:text-foreground">
              <Eye size={13} />
              {showHidden ? "Hide" : "Show"} {hiddenRows.length} hidden token{hiddenRows.length === 1 ? "" : "s"}
            </Button>
            {showHidden && (
              <ul className="mt-2 space-y-1.5">
                {hiddenRows.map((h) => (
                  <li key={h.token_id} className="flex items-center justify-between gap-2 rounded-lg bg-secondary/40 px-2.5 py-1.5">
                    <span className="min-w-0 truncate">{h.symbol} <span className="font-mono text-[11px]">{h.token_id}</span></span>
                    <Button variant="ghost" size="sm" type="button" onClick={() => unhideToken(h.token_id)} className="shrink-0 text-primary">Unhide</Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {held.isError && <p className="text-xs text-destructive">Mirror node: could not load tokens.</p>}
        {!held.isLoading && rows.length === 0 && <p className="text-xs text-muted-foreground">No tokens yet. Anything you swap into shows up here.</p>}
    </Panel>
  );
}

function TokenSend({ id, tok, balance, onSent }: { id: string; tok: SwapToken; balance: bigint; onSent: () => void }) {
  const [to, setTo] = useState("");
  const [amt, setAmt] = useState("");
  const units = toUnits(amt, tok.decimals);
  const over = units > balance;
  const destAccount = parseTypedAccountId(to);
  const ok = !!destAccount && destAccount !== id && units > 0n && !over;
  return (
    <div className="card-surface mt-3 space-y-3 p-3">
      <RecipientField value={to} onChange={setTo} self={id} />
      <div className="relative">
        <input className="field tnum pr-20" inputMode="decimal" placeholder={`Amount ${tok.symbol}`} value={amt} onChange={(e) => setAmt(e.target.value.replace(",", "."))} />
        <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-signal" onClick={() => setAmt(String(Number(balance) / 10 ** tok.decimals))}>Max</button>
      </div>
      {over && <p className="text-xs text-destructive">Not enough {tok.symbol}.</p>}
      <p className="text-xs text-muted-foreground">The other wallet must already hold {tok.symbol} (or allow new tokens), or Hedera returns it.</p>
      <div className="flex items-center justify-between rounded-lg bg-background/40 px-3 py-2 text-xs">
        <span className="text-muted-foreground">Estimated network fee</span>
        <span className="font-medium text-foreground tnum">~0.001 ℏ (&lt; $0.01)</span>
      </div>
      <SignButton
        accountId={id}
        disabled={!ok}
        verb={ok ? `Send ${amt} ${tok.symbol}` : "Send"}
        review={ok ? {
          action: `Send ${tok.symbol}`,
          amount: `${amt} ${tok.symbol}`,
          recipient: to.trim(),
          feeHbar: 0.001,
        } : undefined}
        run={async (pass) => {
        const dest = parseTypedAccountId(to);
        if (!dest) throw new Error("Enter a Hedera account ID.");
        const r = await fetch(`${MIRROR}/api/v1/accounts/${dest}?limit=1`);
        if (!r.ok) throw new Error("Recipient does not exist on mainnet");
        const detail = `${id} → ${dest} ${amt} ${tok.symbol}`;
        try {
          const txId = await sendToken(id, dest, tok.id, units, "", pass);
          audit({ action: "token send", detail, ok: true, txId });
          setAmt(""); setTimeout(onSent, 4000);
          return txId;
        } catch (e) { audit({ action: "token send", detail: `${detail} · ${(e as Error).message}`, ok: false }); throw e; }
      }} done={(txId) => (
        <>
          <p className="font-semibold text-success">Sent on Hedera</p>
          <a className="mt-1 block break-all text-xs text-signal" target="_blank" rel="noreferrer" href={`${HASHSCAN}/transaction/${txId}`}>{txId}</a>
        </>
      )} />
    </div>
  );
}

function SendForm({ id, tinybar, onSent, scan = false, initialTo, initialAmount, initialMemo }: { id: string; tinybar: number | null; onSent: () => void; scan?: boolean; initialTo?: string | undefined; initialAmount?: string | undefined; initialMemo?: string | undefined }) {
  const [to, setTo] = useState(initialTo ?? "");
  const [amt, setAmt] = useState(initialAmount ?? "");
  const [memo, setMemo] = useState(initialMemo ?? "");
  const usdRate = useQuery({ queryKey: ["hbar-usd"], queryFn: hbarUsdLive, refetchInterval: REFRESH_MS, placeholderData: (prev) => prev ?? readCachedRate() });
  useEffect(() => {
    if (initialTo) setTo(initialTo);
    if (initialAmount) setAmt(initialAmount);
    if (initialMemo) setMemo(initialMemo);
  }, [initialTo, initialAmount, initialMemo]);
  const [record, setRecord] = useState(false);
  const [hcs, setHcs] = useState<{ topic: string; seq: string } | null>(null);
  const [hcsErr, setHcsErr] = useState("");
  const n = Number(amt);
  const ok = isHbarRecipient(to) && Number.isFinite(n) && n > 0;
  if (tinybar === 0) {
    return (
      <div>
        <FirstTimeTip tip="send" />
        <EmptyBalancePrompt
          title="You need HBAR to send"
          description="Your wallet has no HBAR yet. Buy or receive HBAR first so you can send payments and cover the small network fee."
        />
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <FirstTimeTip tip="send" />
      <div className="vault-amount-block"><label htmlFor="send-hbar-amount" className="vault-field-label">Amount</label><div className="vault-amount-entry"><input id="send-hbar-amount" aria-label="Send amount in HBAR" className="tnum" inputMode="decimal" placeholder="0.00" value={amt} onChange={(e) => setAmt(e.target.value)} /><span className="vault-currency"><HbarLogo size={22} /> HBAR</span></div><p aria-label="Send equivalent in USD" className="vault-subtle mb-2 tnum">{Number.isFinite(n) && n >= 0 && usdRate.data ? `≈ ${(n * usdRate.data).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: n * usdRate.data > 0 && n * usdRate.data < 0.01 ? 4 : 2 })} USD` : "USD equivalent unavailable"}</p><p className="vault-subtle tnum">Available {tinybar != null ? `${hbar(tinybar)} ℏ` : "—"}</p></div>
      <div className="vault-send-details">
      <label className="vault-field-label mb-2 block">To</label>
      <RecipientField
        value={to}
        onChange={setTo}
        onPaymentRequest={(req) => {
          setTo(req.to);
          if (req.amount) setAmt(req.amount);
          if (req.memo) setMemo(req.memo);
        }}
        self={id}
        allowEvm
        autoScan={scan}
      />
      {EVM_RE.test(to.trim()) && <p className="text-xs text-muted-foreground">Hedera mainnet only. If this is a new wallet address, this HBAR transfer creates its account. Network fees apply.</p>}
      <label className="vault-field-label mt-5 block">Public note <span className="text-muted-foreground">· Optional</span><input className="field mt-2" maxLength={100} placeholder="What’s this payment for?" value={memo} onChange={(e) => setMemo(e.target.value)} /></label>
      {signMode(id).kind === "device" && (
        <label className="flex items-start gap-2 text-xs text-muted-foreground">
          <input type="checkbox" className="mt-0.5" checked={record} onChange={(e) => setRecord(e.target.checked)} />
          <span>Write an audit record to Hedera. You pay a small extra network fee (under $0.01; the first one also opens your record topic).</span>
        </label>
      )}
      <div className="vault-fee-line">
        <span className="text-muted-foreground">Estimated network fee</span>
        <span className="font-medium text-foreground tnum">~0.0001 ℏ (&lt; $0.01)</span>
      </div>
      <SignButton
        accountId={id}
        disabled={!ok}
        unsigned={ok ? () => unsignedHbarTransfer(id, normalizeRecipient(to, true) ?? to.trim(), n, memo) : undefined}
        verb={ok ? `Send ${n} ℏ` : "Send"}
        review={ok ? {
          action: "Send HBAR",
          amount: `${fmtAmount(n, { maximumFractionDigits: 8 })} ℏ`,
          amountHbar: n,
          recipient: normalizeRecipient(to, true) ?? to.trim(),
          feeHbar: record ? 0.0002 : 0.0001,
          note: memo || undefined,
        } : undefined}
        run={async (pass) => {
        const dest = normalizeRecipient(to, true);
        if (!dest) throw new Error("Enter a Hedera account ID or a 0x wallet address.");
        const block = await checkSend(id, dest, n, { allowNewAccount: true });
        if (block) { audit({ action: "blocked", detail: `${id} → ${dest} ${n} ℏ · ${block}`, ok: false }); throw new Error(block); }
        try {
          const txId = await sendHbar(id, dest, n, memo, pass);
          setHcs(null); setHcsErr("");
          let rec: { topic: string; seq: string } | undefined;
          if (record) {
            try { const made = await writeAuditRecord(id, { txId, to: dest, amount: String(n) }, pass); rec = made; setHcs(made); }
            catch (e) { setHcsErr((e as Error).message); }
          }
          audit({ action: "send", detail: `${id} → ${dest} ${n} ℏ`, ok: true, txId, ...(rec ? { hcs: rec } : {}) });
          recordSend({ from: id, amount: n, txId });
          setTimeout(onSent, 4000);
          return txId;
        } catch (e) { audit({ action: "send", detail: `${id} → ${dest} ${n} ℏ · ${(e as Error).message}`, ok: false }); throw e; }
      }} done={(txId) => (
        <>
          <p className="font-semibold text-success">Sent on Hedera</p>
          <a className="mt-1 block break-all text-xs text-signal" target="_blank" rel="noreferrer" href={`${HASHSCAN}/transaction/${txId}`}>{txId}</a>
          {hcs && <AuditBadge hcs={hcs} />}
          {hcsErr && <p className="mt-1 text-xs text-destructive">Sent, but the audit record failed: {hcsErr}</p>}
        </>
      )} />
      </div>
    </div>
  );
}

const POPULAR = ["HBAR", "USDC", "SAUCE", "HBARX", "WBTC", "WETH", "PACK", "HST"];

function TokenPick({ tokens, value, onPick, exclude }: { tokens: SwapToken[]; value: SwapToken; onPick: (t: SwapToken) => void; exclude: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const close = () => { setOpen(false); setQ(""); };
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [open]);
  const needle = q.trim().toLowerCase();
  const list = tokens
    .filter((t) => t.id !== exclude && (!needle || `${t.symbol} ${t.name} ${t.id}`.toLowerCase().includes(needle)))
    .sort((a, b) => (needle ? Number(b.symbol.toLowerCase() === needle) - Number(a.symbol.toLowerCase() === needle) : 0) || Number(!!b.verified) - Number(!!a.verified))
    .slice(0, 120);
  const chips = POPULAR.map((s) => tokens.find((t) => t.symbol === s)).filter((t): t is SwapToken => !!t && t.id !== exclude);
  const pick = (t: SwapToken) => { onPick(t); close(); };
  return (
    <>
      <Button variant="outline" type="button" onClick={() => setOpen(true)} className="vault-token-picker">
        <TokIcon t={value} /> {value.symbol} <ChevronDown size={14} className="text-muted-foreground" />
      </Button>
      {open && typeof document !== "undefined" && createPortal(
        <div role="dialog" aria-modal="true" aria-label="Choose a token" className="fixed inset-0 z-[100] flex items-end justify-center bg-background/70 backdrop-blur-md animate-in fade-in duration-200 sm:items-center" onClick={close}>
          <div className="card-surface flex max-h-[85dvh] w-full max-w-md flex-col rounded-b-none p-4 pb-[max(1rem,env(safe-area-inset-bottom))] animate-in slide-in-from-bottom-8 duration-300 sm:rounded-b-[inherit]" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-foreground/20 sm:hidden" />
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-semibold">Choose a token</p>
              <button type="button" onClick={close} aria-label="Close" className="rounded-full px-2 text-lg text-muted-foreground hover:text-foreground">×</button>
            </div>
            <input autoFocus className="field mb-3" placeholder={`Search ${tokens.length} tokens by name or 0.0.…`} value={q} onChange={(e) => setQ(e.target.value)} />
            {!needle && chips.length > 0 && (
              <div className="mb-3 flex flex-wrap gap-2">
                {chips.map((t) => (
                  <button key={t.id} type="button" onClick={() => pick(t)} className="flex items-center gap-1.5 rounded-full border border-border bg-secondary/60 px-2.5 py-1 text-xs font-semibold transition-all hover:border-primary active:scale-95">
                    <TokIcon t={t} size={16} /> {t.symbol}
                  </button>
                ))}
              </div>
            )}
            <ul className="-mx-2 min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {list.map((t) => (
                <li key={t.id}>
                  <button type="button" className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-secondary" onClick={() => pick(t)}>
                    <TokIcon t={t} size={28} />
                    <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{t.symbol} {t.verified && <span className="text-xs text-success">✓</span>}</span><span className="block truncate text-xs text-muted-foreground">{t.name}</span></span>
                    <span className="font-mono text-xs text-muted-foreground">{t.id === "HBAR" ? "" : t.id}</span>
                  </button>
                </li>
              ))}
              {list.length === 0 && <li className="p-3 text-sm text-muted-foreground">No token with a SaucerSwap market matches.</li>}
            </ul>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

function TokIcon({ t, size = 20 }: { t: SwapToken; size?: number }) {
  const [bad, setBad] = useState(false);
  if (t.id === "HBAR") return <HbarLogo size={size} />;
  if (!t.icon || bad) return <span style={{ width: size, height: size }} className="inline-flex shrink-0 items-center justify-center rounded-full bg-primary/20 text-[10px] font-semibold">{t.symbol.slice(0, 2)}</span>;
  return <img src={t.icon} alt="" width={size} height={size} onError={() => setBad(true)} className="shrink-0 rounded-full" style={{ width: size, height: size }} />;
}

const STEP_LABEL: Record<Step, string> = { approve: "Approving token allowance for SaucerSwap smart contract…", associate: "Adding the token to your account…", quote: "Checking the latest price…", swap: "Swapping…", fee: "Paying the service fee…", done: "Done" };

function SwapPanel({ id, tinybar, onSwapped }: { id: string; tinybar: number | null; onSwapped: () => void }) {
  const tokens = useQuery({ queryKey: ["swap-tokens"], queryFn: listTokens, staleTime: 10 * 60_000 });
  const all = tokens.data ?? [HBAR];
  const [tIn, setIn] = useState<SwapToken>(HBAR);
  const [tOut, setOut] = useState<SwapToken | null>(null);
  const out = tOut ?? all.find((t) => t.symbol === "USDC") ?? all[1] ?? null;
  const [amt, setAmt] = useState("");
  const slip = 0.03; // automatic, hidden tolerance so swaps go through smoothly
  const [step, setStep] = useState<Step | null>(null);
  const [debounced, setDebounced] = useState("");
  useEffect(() => { const t = setTimeout(() => setDebounced(amt), 350); return () => clearTimeout(t); }, [amt]);
  const units = toUnits(debounced, tIn.decimals);
  const q = useQuery({ queryKey: ["quote", tIn.id, out?.id, units.toString()], queryFn: () => { if (!out) throw new Error("Choose a token."); return quote(tIn, out, units); }, enabled: !!out && units > 0n, refetchInterval: 10_000, retry: false });
  const balIn = useQuery({ queryKey: ["tokbal", id, tIn.id], queryFn: () => tokenBalance(id, tIn), refetchInterval: REFRESH_MS });
  const balOut = useQuery({ queryKey: ["tokbal", id, out?.id], queryFn: () => { if (!out) throw new Error("Choose a token."); return tokenBalance(id, out); }, enabled: !!out, refetchInterval: REFRESH_MS });
  const live = debounced === amt && q.data && q.data.amountIn === units ? q.data : null;
  const minOut = live ? (live.out * BigInt(Math.round((1 - slip) * 10000))) / 10000n : 0n;
  const over = balIn.data != null && units > balIn.data;
  const ok = !!live && !over && balIn.isSuccess && balIn.data !== null && !step;
  const flip = () => { if (!out) return; setIn(out); setOut(tIn); setAmt(""); };
  const noHbar = tinybar === 0 || (tIn.id === "HBAR" && balIn.data === 0n);
  const outputDisplay = live && out ? swapDisplayAmount(live.out, out.decimals) : units > 0n ? (q.isError ? "—" : "…") : "0.00";
  const figureLength = Math.max(groupSwapInput(amt).length, outputDisplay.length);
  const amountDensity = figureLength > 13 ? "dense" : figureLength > 9 ? "compact" : "normal";

  return (
    <Panel className="vault-swap-tool">
      <div className="vault-tool-heading"><span className="vault-tool-icon"><ArrowLeftRight size={22} /></span><div><h2>Swap tokens</h2><p>On-chain via SaucerSwap V1</p></div><span className="vault-network">Mainnet</span></div>
      {noHbar && (
        <div className="mb-4">
          <EmptyBalancePrompt
            compact
            title="Add HBAR to start swapping"
            description="You need HBAR in your wallet to swap tokens and pay the small Hedera network fee."
          />
        </div>
      )}
      <div className="vault-swap-leg">
        <div className="flex items-center justify-between text-xs text-muted-foreground"><span>You pay</span>
          <span className="swap-balance flex min-w-0 items-center gap-2"><span className="tnum">Balance {balIn.data != null ? swapDisplayAmount(balIn.data, tIn.decimals) : "—"}</span>
            <Button variant="ghost" type="button" className="vault-max" onClick={() => {
              if (!balIn.data) return;
              // Keep 3 HBAR back for network and service fees when paying in HBAR.
              const max = tIn.id === "HBAR" ? balIn.data - 300_000_000n : balIn.data;
              if (max > 0n) setAmt(exactSwapInput(max, tIn.decimals));
            }}>Max</Button></span></div>
        <div className="swap-figure-row mt-1">
          <SwapAmountInput value={amt} onChange={setAmt} density={amountDensity} />
          <TokenPick tokens={all} value={tIn} exclude={out?.id ?? ""} onPick={(t) => { setIn(t); setAmt(""); }} />
        </div>
      </div>
      <div className="vault-swap-direction">
        <Button variant="outline" size="icon" type="button" aria-label="Flip" title="Reverse token pair" onClick={flip}><ArrowDownUp size={18} /></Button>
      </div>
      <div className="vault-swap-leg">
        <div className="flex items-center justify-between text-xs text-muted-foreground"><span>You get</span><span className="swap-balance tnum">Balance {out && balOut.data != null ? swapDisplayAmount(balOut.data, out.decimals) : "—"}</span></div>
        <div className="swap-figure-row mt-1">
          <p data-density={amountDensity} className={`vault-swap-amount tnum ${live ? "" : "text-muted-foreground"}`} title={live && out ? fmtUnits(live.out, out.decimals, out.decimals) : undefined}>{outputDisplay}</p>
          {out && <TokenPick tokens={all} value={out} exclude={tIn.id} onPick={(t) => { setOut(t); }} />}
        </div>
      </div>

      {q.isError && units > 0n && <p className="mt-3 text-xs text-destructive">{(q.error as Error).message}</p>}
      {over && !noHbar && <p className="mt-3 text-xs text-destructive">Not enough {tIn.symbol}.</p>}
      {balIn.isError && <p className="mt-3 text-xs text-destructive">{balIn.error.message}</p>}
      {live && out && (
        <dl className="mt-4 space-y-2 border-t border-border pt-4 text-xs tnum">
          <Row k="Rate" v={`1 ${tIn.symbol} ≈ ${fmtUnits((live.out * 10n ** BigInt(tIn.decimals)) / live.amountIn, out.decimals)} ${out.symbol}`} />
          <Row k="Price impact" v={`${(live.impact * 100).toFixed(2)}%`} warn={live.impact > 0.03} />
          <Row k="Minimum received" v={`${fmtUnits(minOut, out.decimals)} ${out.symbol}`} />
          <Row k={`Pool fee (${(LP_FEE * 100).toFixed(1)}% × ${live.hops})`} v="included in rate" />
          <Row k={`Orion fee (${SERVICE_FEE * 100}%)`} v={`${fmtUnits(live.fee, 8)} ℏ`} />
          <Row k="Network fee" v={tIn.id === "HBAR" ? "≈ 0.3–0.5 ℏ" : "≈ 1–1.5 ℏ (plus ≈ 0.5 ℏ the first time you allow a token)"} />
          {tIn.id !== "HBAR" && Number(live.hbarValue) / 1e8 < 3 && <p className="text-destructive">This swap is worth less than the network fee to make it. Swapping a bigger amount is cheaper per HBAR.</p>}
          <p className="pt-1 text-muted-foreground">Route: {live.route.join(" → ")} on SaucerSwap. Price refreshes every 10 seconds.</p>
        </dl>
      )}
      {step && step !== "done" && <p className="mt-3 animate-pulse text-xs text-signal">{STEP_LABEL[step]}</p>}

      <div className="mt-3">
        <SignButton
          accountId={id}
          disabled={!ok}
          verb={ok && out ? `Swap ${amt} ${tIn.symbol} for ${out.symbol}` : "Swap"}
          review={ok && out && live ? {
            action: `Swap ${tIn.symbol} for ${out.symbol}`,
            amount: `${amt} ${tIn.symbol} → ≥ ${fmtUnits(minOut, out.decimals)} ${out.symbol}`,
            amountHbar: Number(live.hbarValue) / 1e8,
            feeHbar: tIn.id === "HBAR" ? 0.4 : 1.25,
            serviceFeeHbar: Number(live.fee) / 1e8,
            note: `Route: ${live.route.join(" → ")} on SaucerSwap`,
            warnings: live.impact > 0.03 ? [`High price impact (${(live.impact * 100).toFixed(2)}%). Review the minimum received carefully.`] : undefined,
          } : undefined}
          run={async (pass) => {
          if (!live || !out) throw new Error("No price yet");
          const detail = `${amt} ${tIn.symbol} → ${fmtUnits(live.out, out.decimals)} ${out.symbol}`;
          try {
            setStep("quote");
            const r = await executeSwap(id, tIn, out, live, slip, pass, setStep);
            audit({ action: "swap", detail, ok: true, txId: r.swapTx });
            if (r.feeTx) audit({ action: "swap fee", detail: `${fmtUnits(live.fee, 8)} ℏ → ${TREASURY}`, ok: true, txId: r.feeTx });
            else if (id !== TREASURY) audit({ action: "swap fee", detail: `Fee transfer did not go through`, ok: false });
            setAmt(""); setTimeout(() => { onSwapped(); balIn.refetch(); balOut.refetch(); }, 3000);
            return r.swapTx;
          } catch (e) { audit({ action: "swap", detail: `${detail} · ${(e as Error).message}`, ok: false }); throw e; }
          finally { setStep(null); }
        }} done={(txId) => (
          <>
            <p className="font-semibold text-success">Swapped on Hedera</p>
            <a className="mt-1 block break-all text-xs text-signal" target="_blank" rel="noreferrer" href={`${HASHSCAN}/transaction/${txId}`}>{txId}</a>
          </>
        )} />
      </div>
      {tokens.isError && <p className="mt-2 text-xs text-destructive">{(tokens.error as Error).message}. Token list unavailable.</p>}
      <p className="mt-3 text-xs text-muted-foreground">HTS tokens need an active SaucerSwap V1 market. Tokens with transfer taxes are not supported.</p>
    </Panel>
  );
}

function Row({ k, v, warn }: { k: string; v: string; warn?: boolean }) {
  return <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{k}</dt><dd className={warn ? "text-destructive" : ""}>{v}</dd></div>;
}

function LimitsPanel() {
  const [l, setL] = useState({ perSend: "", perDay: "" });
  const [saved, setSaved] = useState(false);
  useEffect(() => { const g = getLimits(); setL({ perSend: String(g.perSend), perDay: String(g.perDay) }); }, []);
  return (
    <Panel className="vault-limits-tool">
      <div className="vault-tool-heading"><span className="vault-tool-icon"><ShieldCheck size={24} /></span><div><h2>Spending limits</h2><p>Saved on this device</p></div><LockKeyhole size={18} className="ml-auto text-muted-foreground" /></div>
      <div className="grid grid-cols-2 gap-3">
        <label className="vault-limit-amount"><span>Per payment</span><input aria-label="Per send limit in HBAR" className="tnum" inputMode="decimal" value={l.perSend} onChange={(e) => { setL({ ...l, perSend: e.target.value }); setSaved(false); }} /><span>HBAR</span></label>
        <label className="vault-limit-amount"><span>Per 24 hours</span><input aria-label="Daily limit in HBAR" className="tnum" inputMode="decimal" value={l.perDay} onChange={(e) => { setL({ ...l, perDay: e.target.value }); setSaved(false); }} /><span>HBAR</span></label>
      </div>
      <Button className="vault-primary-action mt-5 w-full" disabled={!(Number(l.perSend) > 0 && Number(l.perDay) > 0)}
        onClick={() => { setLimits({ perSend: Number(l.perSend), perDay: Number(l.perDay) }); setSaved(true); }}>{saved ? <><Check size={17} />Limits saved</> : "Save limits"}</Button>
      <p className="mt-3 text-xs text-muted-foreground">Send limits and recipient checks apply. HBAR can activate a new wallet at its 0x address; other transfers require an already-active Hedera account. Deleted and blocked accounts are rejected.</p>
    </Panel>
  );
}

function EventsPanel() {
  const prefs = usePreferences();
  const [rows, setRows] = useState<AuditEntry[]>([]);
  useEffect(() => { setRows(readAudit()); const t = setInterval(() => setRows(readAudit()), 3000); return () => clearInterval(t); }, []);
  const fees = rows.filter((r) => r.action === "swap fee" && r.ok);
  const feesPaid = fees.reduce((s, r) => s + (parseFloat(r.detail) || 0), 0);
  const title = (a: string) => a.charAt(0).toUpperCase() + a.slice(1);
  return (
    <Panel className="vault-events-tool">
      <div className="vault-tool-heading"><span className="vault-tool-icon"><History size={23} /></span><div><h2>Device activity</h2><p>Signed and attempted transactions</p></div><span className="vault-network">Local</span></div>
      {rows.length === 0 ? <div className="vault-empty"><History size={30} /><p>No activity yet</p></div> : (
        <ul className="vault-event-list">
          {rows.filter((r) => showAuditEvent(r.action, prefs)).slice(0, 30).map((r, i) => (
            <li key={i} className="vault-event-row">
              <span className={`vault-event-icon ${r.ok ? "text-success" : "text-destructive"}`}>{r.ok ? <Check size={18} /> : <X size={18} />}</span>
              <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="font-medium text-foreground">{title(r.action)}</span>
                  <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${r.ok ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive"}`}>
                    {r.ok ? "Success" : "Failed"}
                  </span>
                </div>
                <span className="text-muted-foreground tnum">{new Date(r.at).toLocaleString()}</span>
              </div>
              <p className="mt-0.5 break-all text-muted-foreground">{r.detail}</p>
              {r.txId && (
                <a className="mt-0.5 inline-block break-all text-primary hover:underline" target="_blank" rel="noreferrer" href={`${HASHSCAN}/transaction/${r.txId}`}>
                  View on HashScan ↗
                </a>
              )}
              {r.hcs && <AuditBadge hcs={r.hcs} />}</div>
            </li>
          ))}
        </ul>
      )}
      {fees.length > 0 && <p className="mt-3 text-xs text-muted-foreground tnum">Service fees paid: {fmtAmount(feesPaid, { minimumFractionDigits: 2, maximumFractionDigits: 4 })} ℏ over {fees.length} swap{fees.length === 1 ? "" : "s"}</p>}
    </Panel>
  );
}

function AuditBadge({ hcs }: { hcs: { topic: string; seq: string } }) {
  return (
    <a className="mt-1 inline-flex items-center gap-1 rounded-full border border-success/40 px-2 py-0.5 text-[11px] text-success" target="_blank" rel="noreferrer" href={`${HASHSCAN}/topic/${hcs.topic}`}>
      ✓ Verified on Hedera · record #{hcs.seq}
    </a>
  );
}
