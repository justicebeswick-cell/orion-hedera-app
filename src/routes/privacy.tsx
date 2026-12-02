import { createFileRoute } from "@tanstack/react-router";
import { PolicyPage, publicHead } from "@/components/public-site";

export const Route = createFileRoute("/privacy")({
  head: () => publicHead("Privacy Policy", "Orion Privacy Policy draft covering wallet data, public blockchain records, AI features and external services.", "/privacy"),
  component: Privacy,
});

function Privacy() {
  return (
    <PolicyPage
      title="Privacy Policy"
      intro="This lawyer-review template describes Orion's wallet data flows, visitor analytics, hosting cookie, and external services. Replace all TODO placeholders and obtain legal review before publishing as final."
    >
      <section>
        <h2>1. Who is responsible</h2>
        {/* TODO: Insert legal operator name, registered business address, and verified privacy contact email. */}
        <p>
          <strong>TODO:</strong> Insert legal operator name, business location, and privacy contact email (for example,
          privacy@orion-hedera.app). This template is not a statement that Orion has received any privacy certification
          or regulatory approval.
        </p>
      </section>
      <section>
        <h2>2. Keys and device data</h2>
        <p>
          Orion is self-custodial. Orion never holds your private keys or recovery phrase. Encrypted wallet keys,
          saved accounts, contacts, recovery backup markers, and wallet preferences are stored locally in your
          browser&apos;s storage on your device. Removing browser data, losing your device, or uninstalling the app can
          remove locally stored information. Keep an independent recovery backup.
        </p>
        <p>Never enter a recovery phrase, private key, or passphrase into an AI prompt or send one to support.</p>
      </section>
      <section>
        <h2>3. Public blockchain information</h2>
        <p>
          Wallet balances, account identifiers, token associations, transactions, and staking activity are public
          Hedera records. Reading an account sends requests to Hedera network services, and transactions you approve are
          submitted to Hedera. Public blockchain records cannot be erased by Orion, and a public address should not be
          treated as anonymous.
        </p>
      </section>
      <section>
        <h2>4. Visitor analytics and hosting cookie</h2>
        <p>
          This site uses Lovable&apos;s visitor analytics. It uses no cookies, stores nothing on your device, does not
          keep IP addresses, and does not identify you. Lovable collects this data for us.{" "}
          <a
            href="https://lovable.dev/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="text-signal underline underline-offset-4"
          >
            Lovable&apos;s privacy policy
          </a>{" "}
          explains how it handles it.
        </p>
        <p>
          On this site, Lovable&apos;s analytics records the pages visited, where visitors came from, their country,
          browser, operating system and device type, how long they stay, how fast pages load, errors, and clicks.
          Detailed data is kept for 90 days and daily summaries for a year.
        </p>
        <p>
          We record clicks and other actions for every visitor, unless your browser sends a Global Privacy Control
          signal. We count basic visit statistics for every visitor: pages visited, time on page, page speed and
          errors. This uses no cookies and doesn&apos;t identify you.
        </p>
        <p>
          Our hosting provider sets one strictly necessary cookie. It makes sure every page you load comes from the same
          version of the site. It holds no information about you and expires within 7 days.
        </p>
      </section>
      <section>
        <h2>5. Optional AI features</h2>
        <p>
          Using AI Studio chat, image generation, or Ask sends your prompts, uploaded images, and chat history through
          Orion&apos;s server to an external AI model provider. Wallet-related questions may include public Hedera
          balances, staking status, transaction counterparties, and memos retrieved for the answer. Do not include
          confidential information or private keys.
        </p>
      </section>
      <section>
        <h2>6. External services and third-party providers</h2>
        <ul>
          <li>
            <strong className="text-foreground">Hedera network:</strong> Receives public account queries and signed
            transactions you approve.
          </li>
          <li>
            <strong className="text-foreground">Google Fonts:</strong> Loads web fonts from Google servers, which
            receives standard browser request headers (including IP address).
          </li>
          <li>
            <strong className="text-foreground">Swaps &amp; market feeds:</strong> Public pool and price feeds
            (SaucerSwap and exchange rate feeds) receive standard web requests.
          </li>
          <li>
            <strong className="text-foreground">Fiat on-ramp providers (Banxa, Transak, Alchemy Pay):</strong> Opening
            a buy checkout leaves Orion; the provider you choose handles payment, identity verification (KYC), and
            delivery under its own privacy policy.
          </li>
          <li>
            <strong className="text-foreground">Connected wallets (WalletConnect):</strong> External wallets handle
            sessions and signing under their own policies.
          </li>
        </ul>
      </section>
      <section>
        <h2>7. Privacy requests and local deletion</h2>
        <p>
          You can remove locally stored wallet data through app settings or browser controls after securing your
          recovery backup. This does not delete public blockchain records or data held by third-party services.
        </p>
        {/* TODO: Add privacy rights request process, jurisdiction-specific disclosures (GDPR/CCPA), and effective date. */}
        <p>
          <strong>TODO:</strong> Have legal counsel complete applicable regional rights (such as GDPR/CCPA), age
          requirements, international transfer terms, policy update notice procedures, and the effective date before
          publishing.
        </p>
      </section>
    </PolicyPage>
  );
}