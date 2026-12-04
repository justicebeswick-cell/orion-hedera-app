import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicSite, publicHead } from "@/components/public-site";

export const Route = createFileRoute("/changelog")({
  head: () =>
    publicHead(
      "Changelog",
      "Version history and release notes for the Orion self-custody HBAR wallet on Hedera.",
      "/changelog",
    ),
  component: ChangelogPage,
});

// Date verified against the published site's deployment record; native projects currently configure version 1.0.
// Dated web updates are not invented semantic version tags or claims of App Store availability.
const RELEASES = [
  {
    title: "December wallet update",
    date: "2026-12-02",
    displayDate: "December 2, 2026",
    notes: [
      "Guided wallet setup, token approval explanations, and first-time tips.",
      "Buy HBAR checkout options with provider disclosures and fee estimates.",
      "Encrypted backup export and restore, recovery verification, and backup reminders.",
      "Staking estimates, recommended node selection, and a direct reward claim action.",
      "Scheduled payment timeline and calendar, recurring plans, edit and cancellation controls.",
      "Transaction approval previews, recipient warnings, token safety controls, and security preferences.",
      "Shareable payment requests, Send deep links, installation prompts, and local product-analytics controls.",
      "Public security page, Privacy Policy, and Terms of Service.",
      "Improved staking text wrapping on narrow screens and removed the duplicate staking section from Vault.",
    ],
  },
] as const;

function ChangelogPage() {
  return (
    <PublicSite>
      <article className="mx-auto max-w-3xl space-y-10">
        <header className="border-b pb-8">
          <p className="mb-3 text-xs uppercase tracking-widest text-signal">Release history</p>
          <h1 className="font-display text-4xl sm:text-5xl">Version &amp; Changelog</h1>
          <p className="mt-4 text-base leading-7 text-muted-foreground">
            A plain-English log of notable wallet updates, security improvements, and fixes.
          </p>
        </header>

        <p className="border-l-2 border-signal pl-4 text-sm leading-6 text-muted-foreground">Web updates are recorded by publication date. The native app projects are configured as version 1.0; this is not a claim of App Store or Google Play availability.</p>

        <div className="space-y-8">
          {RELEASES.map((release) => (
            <section key={release.date} className="space-y-3 border-b pb-8 last:border-b-0">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-xl font-medium text-foreground">{release.title}</h2>
                <time dateTime={release.date} className="text-xs text-muted-foreground">{release.displayDate}</time>
              </div>
              <ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-muted-foreground">
                {release.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <p className="text-sm text-muted-foreground">
          Looking for how Orion protects keys? Read the{" "}
          <Link to="/security" className="text-signal underline underline-offset-4">
            Security page
          </Link>
          .
        </p>
      </article>
    </PublicSite>
  );
}