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
      <div><h2 className="text-2xl font-display">Policies</h2><div className="mt-4 flex flex-col items-start gap-4 text-signal"><Link to="/privacy">Privacy Policy →</Link><Link to="/terms">Terms of Service / User Agreement →</Link></div><p className="mt-4 text-sm leading-6 text-muted-foreground">Owner review drafts. Not yet effective.</p></div>
    </section>
    <section className="py-10"><h2 className="text-2xl font-display">Company & contact</h2><p className="mt-4 max-w-2xl leading-7 text-muted-foreground">Legal company details and an official domain-matching support email are pending confirmation. No public support mailbox is available on this page yet.</p><p className="mt-4 text-sm text-signal">Never share your seed phrase, private key or device passphrase with anyone claiming to be support.</p></section>
  </PublicSite>;
}