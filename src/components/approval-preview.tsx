import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Fingerprint, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmtAmount, fmtUsd } from "@/lib/display";
import { hbarUsdLive } from "@/lib/hedera";
import { addressEdges, isKnownAddress, type ApprovalSummary } from "@/lib/safety";
import { useSecurityPreferences } from "@/lib/security-preferences";
import type { SignMode } from "@/lib/signer";

function fiatLine(hbarAmt: number, rate?: number): string | null {
  if (!rate || !Number.isFinite(hbarAmt)) return null;
  const v = hbarAmt * rate;
  if (v > 0 && v < 0.01) return "< $0.01";
  return `≈ ${fmtUsd(v)}`;
}

export function ApprovalModal({
  open,
  accountId,
  summary,
  mode,
  bio,
  busy,
  error,
  verb,
  onClose,
  onApprove,
}: {
  open: boolean;
  accountId: string | null;
  summary: ApprovalSummary;
  mode: SignMode;
  bio: boolean;
  busy: boolean;
  error: string;
  verb: string;
  onClose: () => void;
  onApprove: (useBio: boolean, pass: string) => void;
}) {
  const prefs = useSecurityPreferences();
  const rate = useQuery({ queryKey: ["hbar-usd"], queryFn: hbarUsdLive, staleTime: 30_000, enabled: open });
  const [pass, setPass] = useState("");
  const [confirmedNewAddr, setConfirmedNewAddr] = useState(false);
  const [confirmedLarge, setConfirmedLarge] = useState(false);

  useEffect(() => {
    if (!open) {
      setPass("");
      setConfirmedNewAddr(false);
      setConfirmedLarge(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);

  if (!open || typeof document === "undefined") return null;

  const recipientInfo = summary.recipient ? isKnownAddress(summary.recipient, accountId) : null;
  const isUnknownRecipient = !!summary.recipient && !!recipientInfo && !recipientInfo.known;
  const needsNewAddrConfirm = isUnknownRecipient && prefs.warnNewAddress;
  const edges = summary.recipient ? addressEdges(summary.recipient) : null;

  const totalFeeHbar = summary.feeHbar + (summary.serviceFeeHbar ?? 0);
  const totalHbar = summary.amountHbar != null ? summary.amountHbar + totalFeeHbar : totalFeeHbar;
  const needsLargeConfirm =
    prefs.confirmAboveHbar > 0 &&
    summary.amountHbar != null &&
    summary.amountHbar >= prefs.confirmAboveHbar;

  const checksDone = (!needsNewAddrConfirm || confirmedNewAddr) && (!needsLargeConfirm || confirmedLarge);
  const px = rate.data;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="What you're approving"
      className="fixed inset-0 z-[100] flex items-end justify-center bg-background/80 p-3 backdrop-blur-md animate-in fade-in duration-150 sm:items-center"
      onClick={() => { if (!busy) onClose(); }}
    >
      <div
        className="panel max-h-[90dvh] w-full max-w-md overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-primary">Review before signing</p>
            <h2 className="mt-1 text-lg font-semibold text-foreground">What you&apos;re approving</h2>
          </div>
          <button
            type="button"
            aria-label="Close review"
            disabled={busy}
            onClick={onClose}
            className="rounded-full p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X size={18} />
          </button>
        </div>

        <dl className="divide-y divide-border/70 rounded-xl border border-border bg-background/60 px-3.5 text-sm">
          <div className="flex items-center justify-between gap-3 py-2.5">
            <dt className="text-muted-foreground">Action</dt>
            <dd className="text-right font-semibold text-foreground">{summary.action}</dd>
          </div>

          {summary.amount && (
            <div className="flex items-start justify-between gap-3 py-2.5">
              <dt className="text-muted-foreground">Amount</dt>
              <dd className="text-right">
                <span className="block font-semibold text-foreground tnum">{summary.amount}</span>
                {summary.amountHbar != null && fiatLine(summary.amountHbar, px) && (
                  <span className="block text-xs text-muted-foreground tnum">{fiatLine(summary.amountHbar, px)}</span>
                )}
              </dd>
            </div>
          )}

          {summary.recipient && (
            <div className="flex items-start justify-between gap-3 py-2.5">
              <dt className="shrink-0 text-muted-foreground">Recipient</dt>
              <dd className="min-w-0 text-right">
                {recipientInfo?.name ? (
                  <>
                    <span className="block font-semibold text-success">{recipientInfo.name}</span>
                    <span className="block break-all font-mono text-xs text-muted-foreground">{summary.recipient}</span>
                  </>
                ) : (
                  <span className="block break-all font-mono text-xs text-foreground">{summary.recipient}</span>
                )}
              </dd>
            </div>
          )}

          <div className="flex items-start justify-between gap-3 py-2.5">
            <dt className="text-muted-foreground">Network fee</dt>
            <dd className="text-right">
              <span className="block font-medium text-foreground tnum">
                ~{fmtAmount(summary.feeHbar, { maximumFractionDigits: 4 })} ℏ
              </span>
              {fiatLine(summary.feeHbar, px) && (
                <span className="block text-xs text-muted-foreground tnum">{fiatLine(summary.feeHbar, px)}</span>
              )}
            </dd>
          </div>

          {summary.serviceFeeHbar != null && summary.serviceFeeHbar > 0 && (
            <div className="flex items-start justify-between gap-3 py-2.5">
              <dt className="text-muted-foreground">Service fee</dt>
              <dd className="text-right">
                <span className="block font-medium text-foreground tnum">
                  {fmtAmount(summary.serviceFeeHbar, { maximumFractionDigits: 4 })} ℏ
                </span>
                {fiatLine(summary.serviceFeeHbar, px) && (
                  <span className="block text-xs text-muted-foreground tnum">{fiatLine(summary.serviceFeeHbar, px)}</span>
                )}
              </dd>
            </div>
          )}

          <div className="flex items-start justify-between gap-3 py-2.5">
            <dt className="font-medium text-foreground">Estimated total</dt>
            <dd className="text-right">
              <span className="block font-semibold text-foreground tnum">
                {summary.amountHbar != null
                  ? `${fmtAmount(totalHbar, { maximumFractionDigits: 4 })} ℏ`
                  : summary.amount
                    ? `${summary.amount} + ~${fmtAmount(totalFeeHbar, { maximumFractionDigits: 4 })} ℏ`
                    : `~${fmtAmount(totalFeeHbar, { maximumFractionDigits: 4 })} ℏ`}
              </span>
              {fiatLine(totalHbar, px) && (
                <span className="block text-xs text-muted-foreground tnum">{fiatLine(totalHbar, px)}</span>
              )}
            </dd>
          </div>

          {summary.note && (
            <div className="flex items-start justify-between gap-3 py-2.5">
              <dt className="shrink-0 text-muted-foreground">Note</dt>
              <dd className="min-w-0 break-words text-right text-xs text-muted-foreground">{summary.note}</dd>
            </div>
          )}
        </dl>

        {summary.warnings && summary.warnings.length > 0 && (
          <div className="mt-3 space-y-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
            {summary.warnings.map((w, i) => (
              <p key={i} className="flex items-start gap-2">
                <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-400" />
                <span>{w}</span>
              </p>
            ))}
          </div>
        )}

        {needsNewAddrConfirm && edges && (
          <div className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
            <div className="flex items-start gap-2 font-semibold text-amber-300">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <span>New, unknown address</span>
            </div>
            <p className="mt-1 text-muted-foreground">
              This address isn&apos;t in your address book. Hedera transfers can&apos;t be reversed. Check the start and end:
            </p>
            <p className="mt-2 rounded-md bg-background/70 px-2.5 py-1.5 font-mono text-xs text-foreground">
              Starts with <strong className="text-amber-300">{edges.start}</strong> · Ends with <strong className="text-amber-300">{edges.end}</strong>
            </p>
            <label className="mt-2.5 flex cursor-pointer items-start gap-2 text-foreground">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={confirmedNewAddr}
                onChange={(e) => setConfirmedNewAddr(e.target.checked)}
              />
              <span>I checked this new address ({edges.compact})</span>
            </label>
          </div>
        )}

        {needsLargeConfirm && (
          <div className="mt-3 rounded-xl border border-primary/40 bg-primary/10 p-3 text-xs">
            <div className="flex items-start gap-2 font-semibold text-primary">
              <ShieldCheck size={15} className="mt-0.5 shrink-0" />
              <span>Spending confirmation ({prefs.confirmAboveHbar.toLocaleString()} ℏ threshold)</span>
            </div>
            <label className="mt-2 flex cursor-pointer items-start gap-2 text-foreground">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={confirmedLarge}
                onChange={(e) => setConfirmedLarge(e.target.checked)}
              />
              <span>I confirmed the amount and recipient for this payment</span>
            </label>
          </div>
        )}

        <div className="mt-4 space-y-2.5">
          {mode.kind === "device" && bio && (
            <Button
              className="w-full"
              disabled={busy || !checksDone}
              onClick={() => onApprove(true, "")}
            >
              <Fingerprint size={16} />
              {busy ? "Waiting for Hedera…" : `Approve with Face ID / fingerprint`}
            </Button>
          )}
          {mode.kind === "device" && (
            <input
              type="password"
              className="field"
              aria-label="Device passphrase"
              placeholder="Device passphrase"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
            />
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button>
            <Button
              disabled={busy || !checksDone || (mode.kind === "device" && !pass)}
              onClick={() => onApprove(false, pass)}
            >
              {busy ? (mode.kind === "wallet" ? `Approve in ${mode.name}…` : "Waiting…") : verb}
            </Button>
          </div>
          {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
        </div>
      </div>
    </div>,
    document.body,
  );
}