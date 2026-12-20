import { useEffect, useState } from "react";
import { ChevronRight, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dismissTip, isTipVisible, readOnboarding, skipAllTips, subscribeOnboarding, type TipId } from "@/lib/onboarding";

type StepCopy = {
  title: string;
  body: string;
};

const TIPS: Record<TipId, { label: string; steps: readonly StepCopy[] }> = {
  send: {
    label: "Quick guide: first send",
    steps: [
      {
        title: "Enter who you're paying",
        body: "Paste a Hedera account number (like 0.0.12345), a 0x address, pick a saved contact, or scan a QR code.",
      },
      {
        title: "Review and approve",
        body: "Hedera network fees are tiny (usually under $0.01). Nothing moves until you approve with your fingerprint or passphrase.",
      },
    ],
  },
  stake: {
    label: "Quick guide: first stake",
    steps: [
      {
        title: "Pick any Hedera node",
        body: "Your HBAR never leaves your wallet and is never locked. You can spend it or switch nodes anytime.",
      },
      {
        title: "Earn and claim rewards",
        body: "Rewards build up daily. Claim them in one tap from Home or whenever you send a transaction.",
      },
    ],
  },
  schedule: {
    label: "Quick guide: first scheduled payment",
    steps: [
      {
        title: "Choose the date and schedule",
        body: "Set a one-time or repeating HBAR payment up to 60 days ahead. Keep enough HBAR in your wallet on the day.",
      },
      {
        title: "Hedera sends it automatically",
        body: "Your payment runs even if Orion is closed. You can cancel any waiting payment before it sends.",
      },
    ],
  },
};

export function FirstTimeTip({ tip }: { tip: TipId }) {
  const [visible, setVisible] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const sync = () => setVisible(isTipVisible(tip, readOnboarding()));
    sync();
    return subscribeOnboarding(sync);
  }, [tip]);

  if (!visible) return null;

  const guide = TIPS[tip];
  const current = guide.steps[step] ?? guide.steps[0]!;
  const isLast = step >= guide.steps.length - 1;

  return (
    <aside
      aria-label={guide.label}
      className="mb-4 rounded-xl border border-primary/35 bg-primary/5 p-3.5 text-left"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-primary">
          <Sparkles size={13} aria-hidden="true" />
          <span>{guide.label}</span>
          <span className="text-muted-foreground tnum">
            · {step + 1} of {guide.steps.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => dismissTip(tip)}
          aria-label="Skip this tip"
          className="rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground"
        >
          <X size={14} />
        </button>
      </div>
      <p className="mt-2 text-sm font-medium text-foreground">{current.title}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{current.body}</p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs">
          <button
            type="button"
            onClick={() => dismissTip(tip)}
            className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Skip
          </button>
          <button
            type="button"
            onClick={() => skipAllTips()}
            className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Skip all tips
          </button>
        </div>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => {
            if (isLast) dismissTip(tip);
            else setStep((s) => s + 1);
          }}
        >
          {isLast ? "Got it" : "Next"}
          {!isLast && <ChevronRight size={14} />}
        </Button>
      </div>
    </aside>
  );
}