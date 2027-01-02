import { createFileRoute } from "@tanstack/react-router";
import { PolicyPage, publicHead } from "@/components/public-site";
import { PublicContact, PublicIdentity } from "@/components/public-details";
import { POLICY_EFFECTIVE_DATE, PUBLIC_PROFILE } from "@/lib/public-profile";

export const Route = createFileRoute("/terms")({
  head: () => publicHead("Terms of Service", "Orion Terms of Service and User Agreement: self-custody, lost seed phrase warnings, transaction risks, and user responsibilities.", "/terms"),
  component: Terms,
});

function Terms() {
  return <PolicyPage title="Terms of Service / User Agreement" intro="By accessing or using Orion, you agree to these terms covering self-custody, transaction risks, and responsible use.">
    <p role="note" className="rounded-xl border border-border p-4 text-sm">Legal review pending: these Terms, fee disclosures and the encryption/export declaration must be reviewed by qualified counsel before App Store submission. They do not establish licensing exemptions.</p>
    <section><h2>1. Self-custody and recovery</h2><p>Orion never holds your private keys or seed phrase. You control wallet access and are responsible for keeping your seed phrase, private keys and passphrase safe.</p><p><strong className="text-foreground">Lost seed phrase = potentially lost funds. If you lose your seed phrase and all other valid recovery access, your funds may be permanently inaccessible. Orion cannot restore your seed phrase, reset a blockchain private key or recover those funds.</strong></p><p>Anyone with your recovery phrase or private key may be able to move your funds. Never share them with support or an AI tool. Back up recovery information before deleting app data, changing devices or uninstalling.</p></section>
    <section><h2>2. Transactions you approve</h2><p>Check the recipient, network, token, amount and fees before signing. Confirmed blockchain transactions generally cannot be reversed. Orion cannot cancel a completed transfer or guarantee recovery from a wrong address, compromised wallet or malicious contract.</p></section>
    <section><h2>3. Asset and network risks</h2><p>Digital assets can lose some or all of their value. Tokens may be fraudulent, illiquid or unsupported by a market. Swaps can incur price impact, slippage, network fees and any service fees shown before approval. Staking rewards are not guaranteed. A displayed quote or balance may be delayed or unavailable.</p></section>
    <section><h2>4. Third-party services</h2><p>Hedera, connected wallets, exchanges, swap protocols and AI services operate separately from Orion. Their availability and terms may affect your use. A listed token, exchange or protocol is not an endorsement or guarantee of safety. Orion does not provide investment, tax or legal advice.</p></section>
    <section><h2>5. Responsible use</h2><p>Use the wallet lawfully and only with accounts you are authorized to access. You are responsible for your own tax and legal obligations. A wallet check or limit does not establish that a transaction meets every legal requirement, and Orion does not guarantee sanctions screening.</p></section>
    <section><h2>6. Service terms &amp; operator</h2><p>Orion is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo; by {PUBLIC_PROFILE.company?.name ?? "Orion Digital LLC"} (effective {POLICY_EFFECTIVE_DATE}). To the fullest extent permitted by applicable law, Orion Digital LLC disclaims implied warranties and is not liable for indirect, incidental, or consequential losses resulting from lost recovery phrases, user-approved transactions, network outages, or third-party services. You must be legally able to enter into these terms in your jurisdiction to use Orion.</p>{PUBLIC_PROFILE.company && <div className="mt-4"><PublicIdentity companyOnly /></div>}</section>
    <section><h2>7. Support safety</h2>{PUBLIC_PROFILE.supportEmail && <p>Contact: <PublicContact purpose="support" /></p>}<p>No one offering support will ever need your recovery phrase, private key, or passphrase. Do not share them, and independently verify any person claiming to represent Orion.</p></section>
  </PolicyPage>;
}