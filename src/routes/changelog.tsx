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

// TODO: Update version numbers, release dates, and public commit links as you publish releases.
const RELEASES = [
  {
    version: "TODO: v0.x.0 (Current preview)",
    date: "TODO: Add release date",
    notes: [
      "Added public Security page, responsible disclosure placeholder, and lawyer-review legal templates.",
      "Added Recovery screen, client-side encrypted backup export/restore, and home backup reminders.",
      "Added swappable Buy HBAR on-ramp options (Banxa, Transak, Alchemy Pay) with fee and HBAR estimates.",
      "Added guided wallet setup progress, plain-language token approval prompts, and skippable first-time tips.",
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

        <aside className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
          {/* TODO: Replace with your real semantic version tag and repository releases link */}
          <strong className="text-foreground">Placeholder:</strong> Add your official release version numbers and
          source repository release link here before public launch.
        </aside>

        <div className="space-y-8">
          {RELEASES.map((release) => (
            <section key={release.version} className="space-y-3 border-b pb-8 last:border-b-0">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-xl font-medium text-foreground">{release.version}</h2>
                <span className="text-xs text-muted-foreground">{release.date}</span>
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