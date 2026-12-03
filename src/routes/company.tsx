import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { AurionLogo } from "@/components/aurion";
import { OrionOverview } from "@/components/orion-overview";
import { PublicSite, publicHead } from "@/components/public-site";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/company")({
  head: () =>
    publicHead(
      "Earn on your HBAR without giving up your keys",
      "Store, stake, swap, and schedule HBAR payments on Hedera. Approve every payment yourself with a fingerprint or passphrase — your keys never leave your device.",
      "/company",
    ),
  component: Company,
});

function Company() {
  return <PublicSite>
    <section className="relative border-b pb-12">
      <AurionLogo className="mb-6 h-28 w-28" sizes="112px" />
      <h1 className="max-w-3xl font-display text-5xl leading-tight sm:text-6xl">
        Earn on your HBAR and schedule payments, without giving anyone your keys.
      </h1>
      <p className="mt-5 max-w-xl text-lg leading-8 text-muted-foreground">
        Store, stake, swap, and schedule payments on Hedera. Approve every payment yourself, with a fingerprint or passphrase.
      </p>
      <Button asChild className="mt-8"><Link to="/">Open wallet <ArrowUpRight size={16} /></Link></Button>
    </section>
    <section className="border-b py-12">
      <OrionOverview />
    </section>
    <section className="grid gap-8 border-b py-10 sm:grid-cols-2">
      <div><h2 className="text-2xl font-display">Your keys. Your responsibility.</h2><p className="mt-4 leading-7 text-muted-foreground">Orion never holds your private keys or seed phrase. Losing your seed phrase and all other recovery access can permanently mean losing your funds. Orion cannot recover them.</p></div>
      <div>
        <h2 className="text-2xl font-display">Trust, security &amp; legal</h2>
        <div className="mt-4 flex flex-col items-start gap-3 text-signal">
          <Link to="/security">Security &amp; disclosure →</Link>
          <Link to="/changelog">Version &amp; changelog →</Link>
          <Link to="/privacy">Privacy Policy (template) →</Link>
          <Link to="/terms">Terms of Service (template) →</Link>
        </div>
      </div>
    </section>
    <section className="grid gap-8 border-b py-10 sm:grid-cols-2">
      <div>
        <h2 className="text-2xl font-display">Team &amp; about</h2>
        {/* TODO: Add real team/founder bio and company background before launch. Do not invent names. */}
        <p className="mt-4 leading-7 text-muted-foreground">
          <strong>TODO:</strong> Add your real team overview, company background, and official links here.
        </p>
      </div>
      <div>
        <h2 className="text-2xl font-display">Verification links</h2>
        {/* TODO: Add independent audit report URL and public source repository URL when available. */}
        <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
          <li><strong>Security audit:</strong> TODO: Add audit report link once completed</li>
          <li><strong>Open-source repository:</strong> TODO: Add public GitHub/GitLab repository link</li>
        </ul>
      </div>
    </section>
    <section className="grid gap-8 border-b py-10 sm:grid-cols-2">
      <div>
        <h2 className="text-2xl font-display">Listed on</h2>
        {/* TODO: Add verified Hedera ecosystem directory links once Orion is listed. Do not invent listings or partnerships. */}
        <p className="mt-4 text-sm leading-7 text-muted-foreground">
          <strong>TODO:</strong> Add official directory links once submitted and approved (for example Hedera Ecosystem Directory, WalletConnect Explorer, or community wallet lists).
        </p>
      </div>
      <div>
        <h2 className="text-2xl font-display">Community</h2>
        {/* TODO: Replace with verified official community channels before launch. */}
        <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
          <li><strong>X / Twitter:</strong> TODO: Add official handle</li>
          <li><strong>Discord / Telegram:</strong> TODO: Add official invite link</li>
          <li><strong>GitHub Discussions / Issues:</strong> TODO: Add official repository link</li>
        </ul>
      </div>
    </section>
    <section className="py-10">
      <h2 className="text-2xl font-display">Company &amp; contact</h2>
      {/* TODO: Replace with verified company name and domain-matching support email. */}
      <p className="mt-4 max-w-2xl leading-7 text-muted-foreground">
        <strong>TODO:</strong> Add confirmed legal company details and an official domain-matching support email before
        public launch.
      </p>
      <p className="mt-4 text-sm text-signal">
        Never share your seed phrase, private key or device passphrase with anyone claiming to be support.
      </p>
    </section>
  </PublicSite>;
}