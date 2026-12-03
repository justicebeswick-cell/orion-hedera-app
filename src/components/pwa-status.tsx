import { Download, Share, WifiOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IS_TESTNET } from "@/lib/network";
import { usePwaStatus } from "@/lib/pwa";

/** Visible banner shown only when Orion is explicitly configured for Hedera Testnet QA. */
export function TestnetBanner() {
  if (!IS_TESTNET) return null;
  return (
    <div
      role="status"
      aria-label="Hedera Testnet mode"
      className="fixed inset-x-0 top-[var(--safe-top)] z-[74] flex justify-center px-3 pt-1.5 pointer-events-none"
    >
      <span className="rounded-full border border-amber-500/50 bg-amber-500/20 px-3 py-0.5 text-[11px] font-semibold tracking-wide text-amber-200 backdrop-blur">
        TESTNET MODE — Test HBAR only (not real funds)
      </span>
    </div>
  );
}
/** Global offline indicator so the shell remains clear and usable without a network connection. */
export function OfflineBanner() {
  const { online } = usePwaStatus();
  if (online) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 top-[var(--safe-top)] z-[75] mx-auto max-w-md px-3 pt-2"
    >
      <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/40 bg-background/95 px-3.5 py-2.5 text-xs text-foreground shadow-lg backdrop-blur">
        <WifiOff size={15} className="shrink-0 text-amber-400" aria-hidden="true" />
        <span>
          You&apos;re offline. Balances and transfers need a connection, while your encrypted keys stay safely on this device.
        </span>
      </div>
    </div>
  );
}

/** Non-intrusive, dismissible prompt to install Orion as an app on supported phones and browsers. */
export function PwaInstallBanner() {
  const { canInstall, iosSafari, standalone, dismissed, install, dismiss } = usePwaStatus();
  if (standalone || dismissed || (!canInstall && !iosSafari)) return null;

  return (
    <div className="panel mb-5 flex items-start gap-3 p-3.5 text-left" role="region" aria-label="Install Orion">
      <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
        {canInstall ? <Download size={16} aria-hidden="true" /> : <Share size={16} aria-hidden="true" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground">Install Orion on your home screen</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
          {canInstall
            ? "Open Orion full-screen like a native app with quick shortcuts for Send, Receive, and Stake."
            : "In Safari, tap Share then Add to Home Screen for full-screen access."}
        </p>
        {canInstall && (
          <Button size="sm" className="mt-2.5 h-8 rounded-full px-3.5 text-xs" onClick={() => void install()}>
            Install app
          </Button>
        )}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Dismiss install prompt"
        className="size-7 shrink-0 text-muted-foreground"
        onClick={dismiss}
      >
        <X size={14} />
      </Button>
    </div>
  );
}