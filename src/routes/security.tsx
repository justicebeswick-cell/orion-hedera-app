import { createFileRoute, Link } from "@tanstack/react-router";
import { ShieldCheck, Lock, EyeOff, AlertTriangle, Mail, FileCheck2, Code2 } from "lucide-react";
import { PublicSite, publicHead } from "@/components/public-site";

export const Route = createFileRoute("/security")({
  head: () =>
    publicHead(
      "Security",
      "How Orion protects your HBAR: device-only key encryption, what Orion can and cannot access, threat model basics, and responsible vulnerability disclosure.",
      "/security",
    ),
  component: SecurityPage,
});

// TODO: Replace these placeholders before public launch — never publish invented audit or contact details.
const SECURITY_PLACEHOLDERS = {
  // TODO: Replace with your real security contact email (e.g. security@orion-hedera.app) and optional PGP key fingerprint.
  securityContact: "TODO: Add verified security contact email (e.g. security@orion-hedera.app)",
  // TODO: Replace with a link to a completed independent security audit report once available.
  auditStatus: "TODO: Add independent security audit report link once an audit is completed",
  // TODO: Replace with your public source-code repository URL when open-sourced.
  repoUrl: "TODO: Add public open-source repository URL",
};

function SecurityPage() {
  return (
    <PublicSite>
      <article className="mx-auto max-w-3xl space-y-12">
        <header className="border-b pb-8">
          <p className="mb-3 text-xs uppercase tracking-widest text-signal">Trust &amp; Transparency</p>
          <h1 className="font-display text-4xl sm:text-5xl">Security at Orion</h1>
          <p className="mt-4 text-base leading-7 text-muted-foreground">
            Orion is a self-custody HBAR wallet on Hedera. Your private keys are created and encrypted on your own
            device, and every transaction requires your direct approval.
          </p>
        </header>

        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-xl font-medium">
            <ShieldCheck size={18} className="text-signal" />
            1. Self-custody model
          </h2>
          <p className="leading-7 text-muted-foreground">
            Orion never holds, stores, or transmits your private keys or recovery phrase. Signing happens locally on
            your device (or inside a connected external wallet) only after you approve with your fingerprint, Face ID,
            passkey, or device passphrase.
          </p>
          <p className="leading-7 text-muted-foreground">
            Because Orion cannot access your keys, Orion cannot freeze your account, reverse a confirmed Hedera
            transfer, or recover a lost recovery phrase. Learn how to protect access on the{" "}
            <Link to="/recovery" className="text-signal underline underline-offset-4">
              Recovery guide
            </Link>
            .
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-xl font-medium">
            <Lock size={18} className="text-signal" />
            2. Where your keys are stored
          </h2>
          <ul className="list-disc space-y-2 pl-5 leading-7 text-muted-foreground">
            <li>
              <strong className="text-foreground">Encrypted on your device:</strong> Your private key is encrypted in
              your browser using Argon2id key derivation (64 MB memory, 4 iterations) and AES-256-GCM authenticated
              encryption, then stored only in local device storage.
            </li>
            <li>
              <strong className="text-foreground">Passkey / biometric unlock:</strong> When you enable biometric
              unlock, your device code is sealed locally to that wallet revision using WebAuthn (or the iOS Keychain in
              native builds) so a stale unlock cannot be replayed.
            </li>
            <li>
              <strong className="text-foreground">Encrypted backups you control:</strong> Optional backup files are
              encrypted in your browser with Argon2id + AES-256-GCM using a separate backup passphrase before download.
              Orion never sees the file or passphrase.
            </li>
          </ul>
        </section>

        <section className="space-y-4">
          <h2 className="flex items-center gap-2 text-xl font-medium">
            <EyeOff size={18} className="text-signal" />
            3. What Orion can and cannot access
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-border p-4">
              <p className="text-sm font-medium text-foreground">Orion cannot access</p>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm text-muted-foreground">
                <li>Your private key or 12/24-word recovery phrase</li>
                <li>Your device unlock code or backup passphrase</li>
                <li>Your encrypted backup files</li>
                <li>Ability to move funds or sign without your approval</li>
              </ul>
            </div>
            <div className="rounded-xl border border-border p-4">
              <p className="text-sm font-medium text-foreground">What online services see</p>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm text-muted-foreground">
                <li>Public Hedera account IDs and on-chain history requested from the Hedera network</li>
                <li>Optional AI Studio prompts and context you choose to send</li>
                <li>Standard web connection data (IP address, browser) when calling external services</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-xl font-medium">
            <AlertTriangle size={18} className="text-signal" />
            4. Threat model basics
          </h2>
          <ul className="list-disc space-y-2 pl-5 leading-7 text-muted-foreground">
            <li>
              <strong className="text-foreground">Protected against:</strong> Server compromises leaking your keys
              (Orion has none), accidental sends without unlock approval, and offline brute-force guessing of strong
              passphrases.
            </li>
            <li>
              <strong className="text-foreground">Still depends on you:</strong> Keeping your device free of malware,
              verifying recipient addresses and amounts before approving, never typing your recovery phrase into chat,
              support, or phishing sites, and storing an offline backup.
            </li>
            <li>
              <strong className="text-foreground">Browser storage limit:</strong> Because Orion runs in a web browser,
              encrypted key blobs live in local storage and rely on browser origin isolation and HTTPS. For very large
              balances, consider pairing a hardware wallet or dedicated device.
            </li>
          </ul>
        </section>

        <section className="space-y-4">
          <h2 className="flex items-center gap-2 text-xl font-medium">
            <FileCheck2 size={18} className="text-signal" />
            5. Audits, source code &amp; releases
          </h2>
          <div className="space-y-3 rounded-xl border border-dashed border-border p-5 text-sm">
            <div>
              <p className="font-medium text-foreground">Independent security audit</p>
              <p className="mt-1 text-muted-foreground">{SECURITY_PLACEHOLDERS.auditStatus}</p>
            </div>
            <div className="border-t border-border/60 pt-3">
              <p className="flex items-center gap-1.5 font-medium text-foreground">
                <Code2 size={15} className="text-signal" />
                Open-source repository
              </p>
              <p className="mt-1 text-muted-foreground">{SECURITY_PLACEHOLDERS.repoUrl}</p>
            </div>
            <div className="border-t border-border/60 pt-3">
              <p className="font-medium text-foreground">Version &amp; changelog</p>
              <p className="mt-1 text-muted-foreground">
                Review release notes and updates on the{" "}
                <Link to="/changelog" className="text-signal underline underline-offset-4">
                  Changelog page
                </Link>
                .
              </p>
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-xl font-medium">
            <Mail size={18} className="text-signal" />
            6. Responsible disclosure &amp; reporting vulnerabilities
          </h2>
          <p className="leading-7 text-muted-foreground">
            If you discover a security vulnerability in Orion, please report it privately so we can investigate and fix
            it before public disclosure.
          </p>
          <div className="rounded-xl border border-dashed border-border p-4 text-sm">
            <p className="font-medium text-foreground">Security contact</p>
            <p className="mt-1 text-muted-foreground">{SECURITY_PLACEHOLDERS.securityContact}</p>
          </div>
          <ul className="list-disc space-y-2 pl-5 leading-7 text-muted-foreground">
            <li>Include clear steps to reproduce, affected URL or feature, and potential impact.</li>
            <li>Do not test against other users&apos; accounts, perform denial-of-service attacks, or exfiltrate data.</li>
            <li>Give us reasonable time to patch the issue before publishing details.</li>
            <li>Never include your own seed phrase, private key, or live passphrase in a report.</li>
          </ul>
        </section>
      </article>
    </PublicSite>
  );
}