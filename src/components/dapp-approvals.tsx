import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ShieldCheck, Globe, Fingerprint } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDappWallet } from "@/components/dapp-browser";
import { trackEvent } from "@/lib/analytics";
import { contactFor } from "@/lib/contacts";
import { fmtAmount, fmtUsd } from "@/lib/display";
import { hbarUsdLive } from "@/lib/hedera";
import { addressEdges } from "@/lib/safety";
import { useSecurityPreferences } from "@/lib/security-preferences";
import { WC_PROJECT_ID } from "@/lib/walletconnect";

/** Global approval sheet for WalletConnect connection and signing requests. */
/** The connecting app's own picture, or a globe when it sends none or it fails to load. */
function AppIcon({ icon }: { icon?: string | undefined }) {
  const [failed, setFailed] = useState(false);
  return icon && !failed ? <img src={icon} alt="" referrerPolicy="no-referrer" className="size-10 rounded-lg" onError={() => setFailed(true)} /> : <Globe size={32} />;
}

export function DappApprovals() {
  const { mod, state } = useDappWallet();
  const [account, setAccount] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [bio, setBio] = useState(false);
  const [confirmNewAddr, setConfirmNewAddr] = useState(false);
  const security = useSecurityPreferences();
  const [hold, setHold] = useState(0);
  const head = state.pending[0];
  const risky = head?.kind === "request" ? Boolean(head.preview.danger) : false;
  useEffect(() => {
    if (!risky) { setHold(0); return; }
    setHold(3);
    const t = setInterval(() => setHold((h) => (h > 0 ? h - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [risky, head?.id]);
  const rate = useQuery({ queryKey: ["hbar-usd"], queryFn: hbarUsdLive, staleTime: 60_000 });
  useEffect(() => {
    if (mod && WC_PROJECT_ID && localStorage.getItem("orion.wc.wallet-used")) mod.startWallet().catch(() => {});
    import("@/lib/keystore").then((k) => setAccount(k.readKeystoreMeta()?.accountId ?? null));
    import("@/lib/biometric").then((b) => setBio(b.bioEnrolled()));
    setConfirmNewAddr(false);
  }, [mod, state.pending.length]);
  const p = state.pending[0];
  if (!p || !mod) return null;

  const act = async (fn: () => Promise<void>) => {
    setBusy(true); setErr("");
    try { await fn(); setCode(""); localStorage.setItem("orion.wc.wallet-used", "1"); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const sign = (useBio: boolean) => act(async () => {
    if (p.kind !== "request" || p.preview.blocked || !account) throw new Error("No device key on this device");
    const pass = useBio ? await (await import("@/lib/biometric")).bioPassphrase() : code;
    await mod.approveRequest(p, account, pass);
  });

  const reqPreview = p.kind === "request" ? p.preview : null;
  const contact = reqPreview?.recipient ? contactFor(reqPreview.recipient) : undefined;
  const isUnknownRecipient = Boolean(reqPreview?.recipient && !contact && security.warnNewAddress);
  const isLargeSpend = Boolean(
    reqPreview?.amountHbar &&
    security.confirmAboveHbar > 0 &&
    reqPreview.amountHbar >= security.confirmAboveHbar,
  );
  const feeHbar = reqPreview?.feeHbar ?? 0.001;
  const totalHbar = reqPreview?.amountHbar !== undefined ? reqPreview.amountHbar + feeHbar : undefined;
  const addrEdges = reqPreview?.recipient ? addressEdges(reqPreview.recipient) : null;
  const needsAddrConfirm = isUnknownRecipient && !confirmNewAddr;

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-background/70 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true" aria-label={p.kind === "proposal" ? "Connection request" : "Signature request"}>
      <div className="panel m-3 w-full max-w-md p-5">
        {p.kind === "proposal" ? (<>
          <div className="mb-4 flex items-center gap-3">
            <AppIcon icon={p.icon} />
            <div className="min-w-0"><p className="font-medium">{p.name} wants to connect</p><p className="truncate text-xs text-muted-foreground">{p.url}</p></div>
          </div>
          {p.verify === "verified" ? <p className="mb-3 flex items-center gap-2 text-xs text-emerald-400"><ShieldCheck size={14} /> Domain verified</p>
            : <div role="alert" className="mb-3 rounded-xl border border-destructive/60 bg-destructive/15 p-3 text-xs font-medium text-destructive">
                {p.verify === "scam" ? "Known phishing site. Connecting is blocked." : p.verify === "mismatch" ? "Domain mismatch: this request doesn't come from the site it claims." : "Unverified site. Orion couldn't confirm where this request comes from."}
              </div>}
          <p className="mb-2 text-sm">It will see account <span className="font-mono">{account ?? "—"}</span> on Hedera mainnet and may ask you to:</p>
          <ul className="mb-4 list-disc pl-5 text-xs text-muted-foreground">{[...new Set(p.methods)].map((m) => <li key={m}>{m.replace("hedera_", "").replace(/([A-Z])/g, " $1").toLowerCase()}</li>)}</ul>
          <p className="mb-4 text-xs text-muted-foreground">Connecting does not move funds. Every transaction asks you again.</p>
          {!account && <p className="mb-3 text-sm text-destructive">Connect failed: this device has no signing key. Create or import a wallet first.</p>}
          {err && <p className="mb-3 text-sm text-destructive">{err}</p>}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="ghost" disabled={busy} onClick={() => act(() => mod.rejectProposal(p))}>Reject</Button>
            <Button disabled={busy || !account || p.verify === "scam"} onClick={() => act(async () => { await mod.approveProposal(p, account!); trackEvent("feature_dapp_connected"); })}><ShieldCheck /> Connect</Button>
          </div>
        </>) : (<>
          <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-primary">Review before signing</p>
          <h2 className="mt-1 text-lg font-semibold">What you&apos;re approving</h2>
          {reqPreview?.danger && <div role="alert" className="mb-3 rounded-xl border border-destructive/60 bg-destructive/15 p-3 text-sm font-medium text-destructive"><AlertTriangle size={16} className="mb-1" />High-risk request. {reqPreview.danger}</div>}
          <p className="mb-3 text-xs text-muted-foreground">Requested by <strong className="text-foreground">{p.dapp}</strong> · Hedera mainnet</p>
          <dl className="mb-3 divide-y divide-border/70 rounded-xl border border-border bg-background/60 px-3 text-xs">
            <div className="flex items-center justify-between gap-3 py-2">
              <dt className="text-muted-foreground">From account</dt>
              <dd className="font-mono text-foreground">{account ?? "—"}</dd>
            </div>
            <div className="flex items-start justify-between gap-3 py-2">
              <dt className="shrink-0 text-muted-foreground">Action</dt>
              <dd className="text-right font-medium text-foreground">{reqPreview?.action ?? p.lines[0] ?? "App signature request"}</dd>
            </div>
            {reqPreview?.amountHbar !== undefined && (
              <div className="flex items-start justify-between gap-3 py-2">
                <dt className="shrink-0 text-muted-foreground">Amount</dt>
                <dd className="text-right tnum">
                  <span className="font-semibold text-foreground">{fmtAmount(reqPreview.amountHbar, { maximumFractionDigits: 8 })} ℏ</span>
                  {rate.data && <span className="block text-[11px] text-muted-foreground">≈ {fmtUsd(reqPreview.amountHbar * rate.data)}</span>}
                </dd>
              </div>
            )}
            {reqPreview?.recipient && (
              <div className="flex items-start justify-between gap-3 py-2">
                <dt className="shrink-0 text-muted-foreground">Recipient</dt>
                <dd className="min-w-0 text-right">
                  {contact && <span className="block font-medium text-foreground">{contact.name}</span>}
                  {addrEdges && (
                    <span className="break-all font-mono text-[11px] text-foreground">
                      {reqPreview.recipient}
                      <span className="block text-[10px] text-muted-foreground">Check ends: {addrEdges.compact}</span>
                    </span>
                  )}
                </dd>
              </div>
            )}
            <div className="flex items-start justify-between gap-3 py-2">
              <dt className="shrink-0 text-muted-foreground">{reqPreview?.feeHbar ? "Max network fee" : "Estimated fee"}</dt>
              <dd className="text-right tnum text-foreground">
                ~{fmtAmount(feeHbar, { maximumFractionDigits: 6 })} ℏ
                {rate.data && <span className="block text-[11px] text-muted-foreground">≈ {fmtUsd(feeHbar * rate.data)}</span>}
              </dd>
            </div>
            {totalHbar !== undefined && (
              <div className="flex items-start justify-between gap-3 py-2">
                <dt className="shrink-0 font-medium text-foreground">Total</dt>
                <dd className="text-right font-semibold tnum text-foreground">
                  {fmtAmount(totalHbar, { maximumFractionDigits: 8 })} ℏ
                  {rate.data && <span className="block text-[11px] font-normal text-muted-foreground">≈ {fmtUsd(totalHbar * rate.data)}</span>}
                </dd>
              </div>
            )}
            {p.lines.length > 1 && (
              <div className="py-2">
                <dt className="mb-1 text-muted-foreground">Details</dt>
                <dd className="space-y-1 break-words text-foreground">{p.lines.slice(1).map((l, i) => <p key={i}>{l}</p>)}</dd>
              </div>
            )}
          </dl>
          {(isUnknownRecipient || isLargeSpend || (reqPreview?.warnings.length ?? 0) > 0) && (
            <div className="mb-3 space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-foreground">
              {isUnknownRecipient && (
                <p className="flex items-start gap-2">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-400" />
                  <span>New address not in your contacts. Verify the highlighted start and end characters before approving.</span>
                </p>
              )}
              {isLargeSpend && (
                <p className="flex items-start gap-2">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-400" />
                  <span>This request exceeds your {security.confirmAboveHbar} HBAR large-spend threshold.</span>
                </p>
              )}
              {reqPreview?.warnings.map((w, i) => (
                <p key={i} className="flex items-start gap-2">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-400" />
                  <span>{w}</span>
                </p>
              ))}
              {isUnknownRecipient && (
                <label className="mt-1 flex items-center gap-2 pt-1 font-medium">
                  <input type="checkbox" checked={confirmNewAddr} onChange={(e) => setConfirmNewAddr(e.target.checked)} />
                  <span>I checked the recipient address</span>
                </label>
              )}
            </div>
          )}
          {err && <p className="mb-3 text-sm text-destructive">{err}</p>}
          {bio && <Button className="mb-2 w-full" disabled={busy || !!reqPreview?.blocked || needsAddrConfirm || hold > 0} onClick={() => sign(true)}><Fingerprint /> Approve with biometrics</Button>}
          <input type="password" inputMode="numeric" aria-label="Device code" placeholder="Device code" className="mb-2 w-full rounded-md border border-border bg-background px-3 py-2 text-sm" value={code} onChange={(e) => setCode(e.target.value)} />
          <div className="grid grid-cols-2 gap-2">
            <Button variant="ghost" disabled={busy} onClick={() => act(() => mod.rejectRequest(p))}>Reject</Button>
            <Button disabled={busy || !!reqPreview?.blocked || !code || needsAddrConfirm || hold > 0} onClick={() => sign(false)}>{busy ? "Signing…" : hold > 0 ? `Wait ${hold}s` : "Approve"}</Button>
          </div>
        </>)}
      </div>
    </div>
  );
}
