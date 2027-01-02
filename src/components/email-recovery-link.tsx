import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, LifeBuoy, Mail } from "lucide-react";
import { Panel } from "@/components/aurion";
import { Button } from "@/components/ui/button";
import { EmailRequest, useWalletLinks } from "@/components/verified-email";
import type { StoredKey } from "@/lib/keystore";
import { isNativeApp } from "@/lib/native";
import { createEncryptedBackup, validateBackupPassphrase } from "@/lib/recovery";
import { linkWallet, saveWalletBackup, signOutEmail, unlinkWallet, useVerifiedEmail } from "@/lib/verified-email";

const STEPS = ["Confirm your email", "Choose a recovery passphrase", "Recover on any device"] as const;

function Steps({ current }: { current: number }) {
  return (
    <ol className="mt-3 space-y-1.5 text-xs" aria-label="How linking works">
      {STEPS.map((label, i) => (
        <li key={label} className={`flex items-center gap-2 ${i === current ? "font-medium text-foreground" : "text-muted-foreground"}`} {...(i === current ? { "aria-current": "step" as const } : {})}>
          <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[12px] tnum ${i < current ? "bg-success/20 text-success" : i === current ? "bg-primary text-primary-foreground" : "bg-secondary"}`}>{i < current ? "✓" : i + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  );
}

/**
 * Settings → Accounts: link an email to a wallet that already exists on this device, so it can be
 * brought back later with that email plus a recovery passphrase. Linking and the encrypted copy are
 * saved together; the copy is locked on this device first and Orion can never open it.
 */
export function EmailRecoveryLink({ meta, returnPath }: { meta: StoredKey; returnPath: string }) {
  const { ready, email } = useVerifiedEmail();
  const client = useQueryClient();
  const links = useWalletLinks(email);
  const link = links.data?.find((row) => row.publicKey === meta.publicKey) ?? null;
  const [changing, setChanging] = useState(false);
  const [code, setCode] = useState("");
  const [pass, setPass] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const passErr = pass ? validateBackupPassphrase(pass) : null;
  const mismatch = again.length > 0 && pass !== again;
  const canSave = !!code && pass.length >= 12 && !passErr && pass === again && !busy;
  const refresh = () => client.invalidateQueries({ queryKey: ["wallet-email-links", email] });

  const run = async (work: () => Promise<void>, done: string) => {
    setBusy(true); setErr(""); setNote("");
    try { await work(); await refresh(); setNote(done); }
    catch (e) { setErr(e instanceof Error && e.message === "Wrong passphrase" ? "That device code is not right." : (e as Error).message); }
    finally { setBusy(false); }
  };
  const save = () => run(async () => {
    // Lock the copy first: a wrong device code must not leave an email linked with nothing to recover.
    const { json } = await createEncryptedBackup(code, pass);
    await linkWallet(meta.publicKey, meta.accountId);
    await saveWalletBackup(meta.publicKey, meta.accountId, json);
    setCode(""); setPass(""); setAgain(""); setChanging(false);
  }, "Email linked. You can now recover this wallet with it.");

  const head = (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 text-sm font-semibold"><LifeBuoy size={16} className="text-primary" aria-hidden="true" /><span>Recover with email</span></div>
      {link?.backup && <span className="verified-badge"><BadgeCheck size={13} aria-hidden="true" />Linked</span>}
    </div>
  );

  if (isNativeApp()) return (
    <Panel className="verified-email">
      {head}
      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">Linking an email is not available in the iPhone app yet, because the confirmation email opens your browser instead of this app. You can still restore this wallet anywhere with its 24 recovery words.</p>
    </Panel>
  );

  const form = (
    <div className="mt-3 space-y-2">
      <input type="password" className="field" aria-label="Device code" placeholder="Your device code or passphrase" autoComplete="current-password" value={code} onChange={(e) => { setCode(e.target.value); setErr(""); }} />
      <input type="password" className="field" aria-label="Recovery passphrase" placeholder="Recovery passphrase (12+ characters)" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} />
      <input type="password" className="field" aria-label="Confirm recovery passphrase" placeholder="Type it again" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
      {passErr && <p role="alert" className="text-xs text-destructive">{passErr}</p>}
      {mismatch && <p role="alert" className="text-xs text-destructive">The two passphrases do not match.</p>}
      <p className="text-xs leading-relaxed text-muted-foreground">Orion cannot see or reset this passphrase. Without it, the email alone cannot bring your wallet back.</p>
      <div className="flex gap-2">
        <Button className="flex-1" disabled={!canSave} onClick={() => void save()}><Mail size={15} />{busy ? "Locking on this device…" : link?.backup ? "Save new passphrase" : "Link this email"}</Button>
        {changing && <Button variant="ghost" onClick={() => setChanging(false)}>Cancel</Button>}
      </div>
    </div>
  );

  return (
    <Panel className="verified-email">
      {head}
      {!ready ? <div className="mt-3 h-10 animate-pulse rounded-xl bg-secondary" /> : !email ? (
        <>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">Link an email to this wallet so you can bring it back on a new phone or browser, even without your 24 words to hand.</p>
          <Steps current={0} />
          <EmailRequest returnPath={returnPath} cta="Email me a confirmation link" />
        </>
      ) : links.isPending ? <div className="mt-3 h-10 animate-pulse rounded-xl bg-secondary" /> : links.isError ? (
        <p role="alert" className="mt-2 text-xs text-destructive">{links.error.message}</p>
      ) : link?.backup && !changing ? (
        <>
          <p className="mt-1.5 break-all text-xs leading-relaxed text-muted-foreground">This wallet is linked to <span className="text-foreground">{email}</span>{link.backupSavedAt ? ` since ${new Date(link.backupSavedAt).toLocaleDateString()}` : ""}.</p>
          <p className="mt-2 rounded-xl bg-secondary/50 p-3 text-xs leading-relaxed text-muted-foreground">To recover it: open Orion on the new device, choose <span className="text-foreground">Restore → Email</span>, confirm this email, then enter your recovery passphrase.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => { setChanging(true); setNote(""); }}>Change recovery passphrase</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => { if (confirm("Unlink this email? The recovery copy saved with it is deleted, and this email can no longer bring the wallet back. Your wallet on this device is not affected.")) void run(() => unlinkWallet(meta.publicKey), "Email unlinked."); }}>Unlink email</Button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-1.5 break-all text-xs leading-relaxed text-muted-foreground">Confirmed as <span className="text-foreground">{email}</span>. {link?.backup ? "Choose a new recovery passphrase." : "Now choose the passphrase that will open this wallet when you recover it."}</p>
          {!link?.backup && <Steps current={1} />}
          {form}
        </>
      )}
      {ready && email && <button type="button" className="mt-3 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline" onClick={() => void signOutEmail()}>Use a different email</button>}
      {note && <p role="status" className="mt-2 text-xs text-success">{note}</p>}
      {err && <p role="alert" className="mt-2 text-xs text-destructive">{err}</p>}
    </Panel>
  );
}
