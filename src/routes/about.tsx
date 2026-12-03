import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell, Panel, Label } from "@/components/aurion";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About — Orion" },
      { name: "description", content: "Earn on your HBAR and schedule payments, without giving anyone your keys." },
      { property: "og:title", content: "About — Orion" },
      { property: "og:description", content: "A self-custody HBAR wallet on Hedera where you approve every payment yourself." },
      { property: "og:url", content: "https://orion-hedera.app/about" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://orion-hedera.app/about" }],
  }),
  component: About,
});

function About() {
  return (
    <Shell title="About">
      <Panel>
        <p className="text-lg leading-relaxed">
          Orion is a self-custody HBAR wallet on Hedera. Store, stake, swap, and schedule payments from one account,
          with spending limits and recipient checks before any transfer leaves your wallet.
        </p>
      </Panel>
      <Panel className="mt-4">
        <Label>Who holds your keys</Label>
        <p className="text-sm text-muted-foreground">
          Only you. Your keys are created and encrypted on your device and never leave it. Support cannot move your
          HBAR or restore a lost recovery phrase.
        </p>
      </Panel>
      <Panel className="mt-4">
        <Label>Team &amp; transparency</Label>
        {/* TODO: Fill in team/founder details, audit report link, and open-source repository link. */}
        <p className="text-sm text-muted-foreground">
          <strong className="text-foreground">TODO:</strong> Add team details, independent audit report link, and
          open-source repository URL before public launch.
        </p>
        <div className="mt-4 flex flex-wrap gap-4 text-xs text-signal">
          <Link to="/security" className="underline underline-offset-4">Security</Link>
          <Link to="/changelog" className="underline underline-offset-4">Changelog</Link>
          <Link to="/privacy" className="underline underline-offset-4">Privacy Policy</Link>
          <Link to="/terms" className="underline underline-offset-4">Terms</Link>
        </div>
      </Panel>
    </Shell>
  );
}
