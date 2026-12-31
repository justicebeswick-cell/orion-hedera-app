import { createFileRoute } from "@tanstack/react-router";
import { PolicyPage, publicHead } from "@/components/public-site";
import { PublicContact, PublicIdentity } from "@/components/public-details";
import { POLICY_EFFECTIVE_DATE, PUBLIC_PROFILE } from "@/lib/public-profile";

export const Route = createFileRoute("/privacy")({
  head: () => publicHead("Privacy Policy", "Orion Privacy Policy covering device-local wallet data, public Hedera records, optional AI features, and external services.", "/privacy"),
  component: Privacy,
});

function Privacy() {
  return (
    <PolicyPage
      title="Privacy Policy"
      intro="How Orion Digital LLC handles device-local wallet information, public Hedera blockchain records, optional AI features, and website services."
    >
      <section>
        <h2>1. About this notice</h2>
        <p>This Privacy Policy applies to the Orion wallet and website operated by {PUBLIC_PROFILE.company?.name ?? "Orion Digital LLC"}, effective {POLICY_EFFECTIVE_DATE}.</p>
        {PUBLIC_PROFILE.company && <div className="mt-4"><PublicIdentity companyOnly /></div>}
        {PUBLIC_PROFILE.privacyEmail || PUBLIC_PROFILE.supportEmail ? <p className="mt-4">Privacy contact: <PublicContact purpose="privacy" /></p> : null}
      </section>
      <section>
        <h2>2. Keys and device data</h2>
        <p>
          Orion is self-custodial. Orion never holds your private keys or recovery phrase. Encrypted wallet keys,
          saved accounts, contacts, recovery backup markers, and wallet preferences are stored locally in your
          browser&apos;s storage on web, and encrypted wallet keys and saved encrypted account copies use native Keychain / Keystore secure storage in the locally bundled app. Removing browser data, losing your device, or uninstalling the app can
          remove locally stored information. Keep an independent recovery backup.
        </p>
        <p>
          <strong className="text-foreground">Optional verified email:</strong> if you choose to verify a wallet with your email, Orion&apos;s
          backend stores your email address, that wallet&apos;s public key and account number, and the date. If you also choose to save an
          email backup, it stores a copy of that wallet&apos;s key that was encrypted on your device with a backup passphrase you
          pick. The passphrase is never sent, so Orion cannot open the backup or reset the passphrase. You can remove the backup or the
          verification at any time in Recovery, which deletes it from the backend. Confirmation emails are sent through Lovable Cloud.
        </p>
        <p>Never enter a recovery phrase, private key, or passphrase into an AI prompt or send one to support.</p>
        <p>Studio conversations, generated images, payment plans, portfolio observations, and app preferences are also saved on your device. These remain until removed through the app or browser controls; browser storage limits can also affect availability.</p>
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
        <p>Separately, Orion records up to 100 recent, allowlisted feature events in local device storage, such as opening a feature or sharing a payment link. These records do not include wallet addresses, keys, balances, or payment amounts. Settings → General lets you disable this product tracking or clear its local records. That control is separate from the website visit statistics described above.</p>
        <p>If an external product-analytics destination is configured, Orion sends only the event name and an optional fixed step label to that service. The receiving service also receives standard connection information. Provider-specific processing and retention must be disclosed before enabling such a destination.</p>
      </section>
      <section>
        <h2>5. Optional AI features</h2>
        <p>
          Studio routes your prompts, chat history, and selected uploaded images or supported text files through
          Orion&apos;s server and Lovable AI Gateway or a configured provider connection to the selected third-party AI provider: OpenAI, Anthropic,
          Google, or xAI (which may use a direct provider connection). Each Studio chat request includes your public Hedera account ID, when a wallet is
          selected, and saved contact names and account IDs to help prepare transaction drafts. Wallet tools may
          retrieve public balances, staking status, counterparties, and memos. Private keys and recovery phrases
          are never intentionally included; Orion blocks likely secrets in chat text, but do not upload photos
          containing secrets or confidential information. You review and sign all transactions yourself.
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
        <p>Depending on where you live, you may have rights to request access to, correction of, or deletion of personal information we hold. Nothing in this policy limits rights granted by applicable law. Orion is not directed to children under 13 (or the minimum age required in your jurisdiction).</p>
        {(PUBLIC_PROFILE.privacyEmail || PUBLIC_PROFILE.supportEmail) && <p>For privacy requests, contact <PublicContact purpose="privacy" />. Do not include recovery information or passwords.</p>}
      </section>
    </PolicyPage>
  );
}