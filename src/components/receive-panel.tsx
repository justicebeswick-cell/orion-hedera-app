import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, Link2, Share2, ArrowDownLeft } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label, Panel } from "@/components/aurion";
import { HbarLogo } from "@/components/hbar";
import { NftReceive } from "@/components/nft-receive";
import { trackEvent } from "@/lib/analytics";
import { fmtUsd } from "@/lib/display";
import { hbarUsdLive } from "@/lib/hedera";
import { buildPaymentRequestUrl, buildShareText } from "@/lib/payment-links";
import { REFRESH_MS } from "@/lib/refresh";

/** Shareable Receive screen with optional "Request HBAR" amount, note, QR code, and deep link. */
export function ReceivePanel({ accountId }: { accountId: string }) {
  const [copiedId, setCopiedId] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [amount, setAmount] = useState("");
  const [memo, setMemo] = useState("");
  const rate = useQuery({ queryKey: ["hbar-usd"], queryFn: hbarUsdLive, refetchInterval: REFRESH_MS });

  const parsedAmt = Number(amount);
  const hasAmount = amount.trim().length > 0 && Number.isFinite(parsedAmt) && parsedAmt > 0;
  const amountInvalid = amount.trim().length > 0 && (!Number.isFinite(parsedAmt) || parsedAmt <= 0);
  const hasRequestDetails = hasAmount || memo.trim().length > 0;

  const origin = typeof window !== "undefined" && window.location.origin.startsWith("http")
    ? window.location.origin
    : undefined;

  const paymentUrl = buildPaymentRequestUrl(
    {
      to: accountId,
      ...(hasAmount ? { amount: amount.trim() } : {}),
      ...(memo.trim() ? { memo: memo.trim() } : {}),
    },
    origin,
  );

  const qrValue = hasRequestDetails ? paymentUrl : accountId;

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(accountId);
      setCopiedId(true);
      toast.success("Account ID copied");
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      toast.error("Could not copy account ID");
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(paymentUrl);
      setCopiedLink(true);
      trackEvent("feature_receive_link_copied");
      toast.success(hasAmount ? "Request link copied" : "Payment link copied");
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      toast.error("Could not copy link");
    }
  };

  const shareRequest = async () => {
    const text = buildShareText(
      {
        to: accountId,
        ...(hasAmount ? { amount: amount.trim() } : {}),
        ...(memo.trim() ? { memo: memo.trim() } : {}),
      },
      paymentUrl,
    );
    trackEvent("feature_receive_shared");
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: hasAmount ? `Request ${amount.trim()} HBAR` : "Receive HBAR on Orion",
          text,
          url: paymentUrl,
        });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    await copyLink();
  };

  return (
    <Panel className="vault-receive-tool">
      <div className="vault-tool-heading"><span className="vault-tool-icon vault-receive-icon"><ArrowDownLeft size={23} /></span><div><h2>Receive assets</h2><p>HBAR &amp; allowed tokens</p></div><span className="vault-network">Mainnet</span></div>
      <div className="vault-receive-layout"><div className="vault-receive-address flex flex-col items-center py-4">
        <div className="vault-qr rounded-xl bg-logo-surface p-4">
          <QRCodeSVG value={qrValue} size={184} bgColor="transparent" />
        </div>
        <p className="vault-receive-id mt-5 tnum">{accountId}</p>
        <p className="mt-1 text-center text-xs text-muted-foreground">
          {hasRequestDetails
            ? "QR encodes your Orion payment request link"
            : "Hedera · HBAR and allowed tokens"}
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={copyId}>
            {copiedId ? <Check size={14} /> : <Copy size={14} />}
            {copiedId ? "Copied" : "Copy ID"}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={copyLink} disabled={amountInvalid}>
            {copiedLink ? <Check size={14} /> : <Link2 size={14} />}
            {copiedLink ? "Link copied" : "Copy link"}
          </Button>
          <Button type="button" size="sm" onClick={shareRequest} disabled={amountInvalid}>
            <Share2 size={14} /> Share
          </Button>
        </div>
      </div>

      <div className="vault-request-form">
        <h3 className="vault-section-heading">Request a payment</h3>
        <p className="mb-3 text-xs text-muted-foreground">
          Add an amount or note to create a QR code and link that opens Orion ready to pay.
        </p>
        <div className="space-y-2.5">
          <div className="relative">
            <input
              aria-label="Request amount in HBAR"
              className="field tnum pr-10"
              inputMode="decimal"
              placeholder="Amount ℏ (optional)"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <HbarLogo size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
          </div>
          {amountInvalid && (
            <p className="text-xs text-destructive">Enter a positive HBAR amount.</p>
          )}
          {hasAmount && rate.data && (
            <p className="text-xs text-muted-foreground tnum">
              ≈ {fmtUsd(parsedAmt * rate.data)} at current market price
            </p>
          )}
          <input
            aria-label="Request note"
            className="field"
            maxLength={100}
            placeholder="Note (public, optional)"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
          />
        </div>
      </div></div>

      <NftReceive key={accountId} accountId={accountId} />
    </Panel>
  );
}