const STEPS = [
  {
    n: "1",
    title: "Create your wallet in a minute",
    body: "Your keys are generated on your phone and protected by your fingerprint or passphrase. No account signup required.",
  },
  {
    n: "2",
    title: "Add HBAR and tokens",
    body: "Receive HBAR from another wallet or exchange, or swap Hedera tokens right inside the app.",
  },
  {
    n: "3",
    title: "Earn rewards and schedule payments",
    body: "Stake your HBAR without locking it up, schedule payments up to 60 days ahead, and approve every move yourself.",
  },
];

const FAQS = [
  {
    q: "Is it safe?",
    a: "Every transfer, swap, and scheduled payment requires your direct approval with a fingerprint or passphrase. Nothing moves automatically without your sign-off.",
  },
  {
    q: "Who holds my keys?",
    a: "Only you. Your private keys are encrypted on your device and never leave it. Orion cannot see your keys, move your HBAR, or recover a lost recovery phrase.",
  },
  {
    q: "What does it cost?",
    a: "Orion is free to use for holding, sending, staking, and scheduling payments. You only pay tiny Hedera network fees (typically fractions of a cent), and any swap fee is shown clearly before you approve.",
  },
];

export function OrionOverview({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? "mt-10 space-y-8 border-t border-border/60 pt-8 text-left" : "space-y-12"}>
      <section aria-labelledby="how-it-works-heading">
        <h2 id="how-it-works-heading" className={compact ? "text-lg font-semibold" : "font-display text-3xl"}>
          How it works
        </h2>
        <ol className={compact ? "mt-4 grid gap-3 md:grid-cols-3" : "mt-6 grid gap-6 sm:grid-cols-3"}>
          {STEPS.map((step) => (
            <li key={step.n} className="rounded-2xl border border-border/60 bg-card/60 p-4">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary/20 text-xs font-semibold text-signal">
                {step.n}
              </span>
              <h3 className="mt-3 text-sm font-semibold text-foreground">{step.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="faq-heading">
        <h2 id="faq-heading" className={compact ? "text-lg font-semibold" : "font-display text-3xl"}>
          Common questions
        </h2>
        <dl className="mt-4 space-y-3">
          {FAQS.map((item) => (
            <div key={item.q} className="rounded-2xl border border-border/60 bg-card/60 p-4">
              <dt className="text-sm font-semibold text-foreground">{item.q}</dt>
              <dd className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{item.a}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}