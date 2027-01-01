import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { AurionLogo } from "@/components/aurion";
import { OrionOverview } from "@/components/orion-overview";
import { PublicSite, publicHead } from "@/components/public-site";
import { Button } from "@/components/ui/button";
import { PublicContact, PublicIdentity, VerificationDetails } from "@/components/public-details";
import { PUBLIC_PROFILE } from "@/lib/public-profile";

export const Route = createFileRoute("/company")({
  head: () =>
    publicHead(
      "Securely hold and earn on your HBAR, effortlessly.",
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
        Your HBAR, secured by you alone. Bank-grade encryption, Face ID protection and effortless staking — your keys never leave this device.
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
          <Link to="/privacy">Privacy Policy →</Link>
          <Link to="/terms">Terms of Service →</Link>
        </div>
      </div>
    </section>
    {(PUBLIC_PROFILE.company || PUBLIC_PROFILE.founder) && <section className="border-b py-10"><PublicIdentity /></section>}
    <section className="border-b py-10">
      <h2 className="mb-4 text-2xl font-display">Security transparency</h2>
      <VerificationDetails />
    </section>
    {(PUBLIC_PROFILE.listings.length > 0 || PUBLIC_PROFILE.community.length > 0) && <section className="grid gap-8 border-b py-10 sm:grid-cols-2">
      {PUBLIC_PROFILE.listings.length > 0 && <div>
        <h2 className="text-2xl font-display">Listed on</h2>
        <ul className="mt-4 space-y-3 text-sm text-signal">{PUBLIC_PROFILE.listings.map((link) => <li key={link.url}><a href={link.url} target="_blank" rel="noopener noreferrer">{link.label} ↗</a></li>)}</ul>
      </div>}
      {PUBLIC_PROFILE.community.length > 0 && <div>
        <h2 className="text-2xl font-display">Community</h2>
        <ul className="mt-4 space-y-3 text-sm text-signal">{PUBLIC_PROFILE.community.map((link) => <li key={link.url}><a href={link.url} target="_blank" rel="noopener noreferrer">{link.label} ↗</a></li>)}</ul>
      </div>}
    </section>}
    <section className="py-10">
      <h2 className="text-2xl font-display">Protect your wallet</h2>
      {PUBLIC_PROFILE.supportEmail && <p className="mt-4 leading-7"><PublicContact purpose="support" /></p>}
      <p className="mt-4 text-sm text-signal">
        Never share your seed phrase, private key or device passphrase with anyone claiming to be support.
      </p>
    </section>
  </PublicSite>;
}