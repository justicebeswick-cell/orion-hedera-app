import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, CloudUpload, Mail } from "lucide-react";
import { Panel } from "@/components/aurion";
import { Button } from "@/components/ui/button";
import { isNativeApp } from "@/lib/native";
import type { StoredKey } from "@/lib/keystore";
import { createEncryptedBackup, validateBackupPassphrase } from "@/lib/recovery";
import {
  isEmail, linkWallet, listWalletLinks, removeWalletBackup, saveWalletBackup, sendVerificationLink, signOutEmail,
  takePendingWallet, unlinkWallet, useVerifiedEmail, type WalletEmailLink,
} from "@/lib/verified-email";

const linksKey = (email: string | null) => ["wallet-email-links", email] as const;

export function useWalletLinks(email: string | null) {
  return useQuery({ queryKey: linksKey(email), queryFn: listWalletLinks, enabled: !!email, staleTime: 30_000, retry: 1 });
}

/** Email box plus the "check your inbox" state. The link signs this browser in when it is opened here. */
export function EmailRequest({ returnPath, walletPublicKey, cta }: { returnPath: string; walletPublicKey?: string; cta: string }) {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const send = async () => {
    setBusy(true); setErr("");
    try { await sendVerificationLink(email, returnPath, walletPublicKey); setSentTo(email.trim().toLowerCase()); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };
  if (sentTo) return (
    <div className="mt-3 rounded-xl border border-primary/30 bg-primary/5 p-3 text-xs leading-relaxed text-muted-foreground" role="status">
      <p className="font-medium text-foreground">Check your inbox</p>
      <p className="mt-1">We emailed a confirmation link to <span className="text-foreground">{sentTo}</span>. Open it on this device, in this same browser, and you'll come straight back here.</p>
      <button type="button" className="mt-2 font-medium text-primary underline-offset-4 hover:underline" onClick={() => setSentTo("")}>Use a different email</button>
    </div>
  );
  return (
    <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); if (isEmail(email) && !busy) void send(); }}>
      <input type="email" className="field" aria-label="Email address" placeholder="you@example.com" autoComplete="email" autoCapitalize="none" value={email} onChange={(e) => { setEmail(e.target.value); setErr(""); }} />
      <Button type="submit" className="w-full" disabled={!isEmail(email) || busy}><Mail size={15} />{busy ? "Sending…" : cta}</Button>
      {err && <p role="alert" className="text-xs text-destructive">{err}</p>}
    </form>
  );
}

/** Verify the active wallet with an email and, optionally, keep an encrypted backup with it. */
export function VerifiedEmailCard({ meta, returnPath, title = "Verified email" }: { meta: StoredKey; returnPath: string; title?: string }) {
  const { ready, email } = useVerifiedEmail();
  const client = useQueryClient();
  const links = useWalletLinks(email);
  const link = links.data?.find((row) => row.publicKey === meta.publicKey) ?? null;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [backupOpen, setBackupOpen] = useState(false);
  const refresh = () => client.invalidateQueries({ queryKey: linksKey(email) });
  const act = async (work: () => Promise<void>, done = "") => {
    setBusy(true); setErr(""); setNote("");
    try { await work(); await refresh(); setNote(done); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };

  // Coming back from the confirmation link finishes verifying the wallet that asked for it.
  useEffect(() => {
    if (!email || !links.isSuccess || link || !takePendingWallet(meta.publicKey)) return;
    void act(() => linkWallet(meta.publicKey, meta.accountId), "Email confirmed. This wallet is verified.");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email, links.isSuccess, link, meta.publicKey, meta.accountId]);

  // Once the wallet has its account number, keep it on the link so a restore can name it.
  useEffect(() => {
    if (!link || !meta.accountId || link.accountId === meta.accountId) return;
    void linkWallet(meta.publicKey, meta.accountId).then(refresh).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link?.accountId, meta.accountId, meta.publicKey]);

  if (isNativeApp()) return null;
  return (
    <Panel className="verified-email">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold"><Mail size={16} className="text-primary" aria-hidden="true" /><span>{title}</span></div>
        {link && <span className="verified-badge"><BadgeCheck size={13} aria-hidden="true" />Verified</span>}
      </div>
      {!ready ? <div className="mt-3 h-10 animate-pulse rounded-xl bg-secondary" /> : !email ? (
        <>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">Confirm an email to verify this wallet. You can then keep an encrypted backup with it and fetch that backup on a new phone. Optional — your wallet works without it.</p>
          <EmailRequest returnPath={returnPath} walletPublicKey={meta.publicKey} cta="Email me a confirmation link" />
        </>
      ) : (
        <>
          <p className="mt-1.5 break-all text-xs leading-relaxed text-muted-foreground">Confirmed as <span className="text-foreground">{email}</span>.</p>
          {links.isError && <p role="alert" className="mt-2 text-xs text-destructive">{links.error.message}</p>}
          {links.isSuccess && !link && <Button className="mt-3 w-full" disabled={busy} onClick={() => act(() => linkWallet(meta.publicKey, meta.accountId), "This wallet is verified.")}><BadgeCheck size={15} />{busy ? "Verifying…" : "Verify this wallet with this email"}</Button>}
          {link && <BackupSection meta={meta} link={link} open={backupOpen} setOpen={setBackupOpen} busy={busy} act={act} />}
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {link && <button type="button" className="text-muted-foreground underline-offset-4 hover:text-destructive hover:underline" disabled={busy} onClick={() => { if (confirm("Remove this wallet's verification and any backup saved with this email? Your wallet on this device is not affected.")) void act(() => unlinkWallet(meta.publicKey), "Verification removed."); }}>Remove verification</button>}
            <button type="button" className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline" onClick={() => void signOutEmail()}>Sign out of this email</button>
          </div>
        </>
      )}
      {note && <p role="status" className="mt-2 text-xs text-success">{note}</p>}
      {err && <p role="alert" className="mt-2 text-xs text-destructive">{err}</p>}
    </Panel>
  );
}

function BackupSection({ meta, link, open, setOpen, busy, act }: { meta: StoredKey; link: WalletEmailLink; open: boolean; setOpen: (open: boolean) => void; busy: boolean; act: (work: () => Promise<void>, done?: string) => Promise<void> }) {
  const [devicePass, setDevicePass] = useState("");
  const [backupPass, setBackupPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const passErr = backupPass ? validateBackupPassphrase(backupPass) : null;
  const mismatch = confirmPass.length > 0 && backupPass !== confirmPass;
  const readyToSave = !!devicePass && !passErr && backupPass.length >= 10 && backupPass === confirmPass && !busy;
  const save = () => act(async () => {
    const { json } = await createEncryptedBackup(devicePass, backupPass);
    await saveWalletBackup(meta.publicKey, meta.accountId, json);
    setDevicePass(""); setBackupPass(""); setConfirmPass(""); setOpen(false);
  }, "Encrypted backup saved. Keep your backup passphrase safe — Orion cannot reset it.");
  return (
    <div className="mt-3 rounded-xl border border-border/60 p-3">
      <div className="flex items-center gap-2 text-xs font-medium text-foreground"><CloudUpload size={14} className="text-primary" aria-hidden="true" />Backup for a new phone</div>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        {link.backup ? `An encrypted backup was saved ${link.backupSavedAt ? new Date(link.backupSavedAt).toLocaleDateString() : "earlier"}. On a new phone, confirm this email and enter your backup passphrase to restore.` : "Lock a copy of this wallet with a passphrase only you know and keep it with your email. It is locked on this device first; Orion cannot open it."}
      </p>
      {!open ? (
        <div className="mt-2 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>{link.backup ? "Replace backup" : "Save an encrypted backup"}</Button>
          {link.backup && <Button size="sm" variant="ghost" disabled={busy} onClick={() => { if (confirm("Remove the backup saved with this email? Make sure you still have your recovery phrase.")) void act(() => removeWalletBackup(meta.publicKey), "Backup removed."); }}>Remove backup</Button>}
        </div>
      ) : (
        <div className="mt-2 space-y-2">
          <input type="password" className="field" aria-label="Device code for email backup" placeholder="Current device code or passphrase" value={devicePass} onChange={(e) => setDevicePass(e.target.value)} />
          <input type="password" className="field" aria-label="New passphrase for email backup" placeholder="New backup passphrase (10+ characters)" value={backupPass} onChange={(e) => setBackupPass(e.target.value)} />
          <input type="password" className="field" aria-label="Confirm passphrase for email backup" placeholder="Confirm backup passphrase" value={confirmPass} onChange={(e) => setConfirmPass(e.target.value)} />
          {passErr && <p role="alert" className="text-xs text-destructive">{passErr}</p>}
          {mismatch && <p role="alert" className="text-xs text-destructive">Backup passphrases do not match.</p>}
          <div className="flex gap-2">
            <Button size="sm" className="flex-1" disabled={!readyToSave} onClick={save}>{busy ? "Locking on this device…" : "Lock and save backup"}</Button>
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Restore flow: confirm the email, then pick one of the encrypted backups saved with it. */
export function EmailRestore({ onPick }: { onPick: (encryptedJson: string) => void }) {
  const { ready, email } = useVerifiedEmail();
  const links = useWalletLinks(email);
  const backups = (links.data ?? []).filter((row): row is WalletEmailLink & { backup: string } => !!row.backup);
  if (!ready) return <div className="h-10 animate-pulse rounded-xl bg-secondary" />;
  if (!email) return (
    <div>
      <p className="text-xs leading-relaxed text-muted-foreground">Enter the email you verified your wallet with. We'll send a link; open it on this device to see your saved backups.</p>
      <EmailRequest returnPath="/wallet?restore=email" cta="Email me a link" />
    </div>
  );
  return (
    <div className="space-y-3">
      <p className="break-all text-xs text-muted-foreground">Confirmed as <span className="text-foreground">{email}</span>. <button type="button" className="font-medium text-primary underline-offset-4 hover:underline" onClick={() => void signOutEmail()}>Use a different email</button></p>
      {links.isPending && <div className="h-12 animate-pulse rounded-xl bg-secondary" />}
      {links.isError && <p role="alert" className="text-xs text-destructive">{links.error.message}</p>}
      {links.isSuccess && backups.length === 0 && <p className="rounded-xl bg-secondary/50 p-3 text-xs text-muted-foreground">No backup is saved with this email. Restore with your recovery phrase or a backup file instead.</p>}
      <ul className="space-y-2">
        {backups.map((row) => (
          <li key={row.publicKey}>
            <button type="button" className="flex w-full items-center justify-between gap-3 rounded-xl border border-border/60 p-3 text-left text-sm transition-colors hover:border-primary" aria-label={`Restore ${row.accountId ?? "wallet"}`} onClick={() => onPick(row.backup)}>
              <span className="min-w-0"><span className="block font-mono tnum">{row.accountId ?? "New wallet"}</span><span className="block text-[11px] text-muted-foreground">Saved {row.backupSavedAt ? new Date(row.backupSavedAt).toLocaleDateString() : "earlier"}</span></span>
              <span className="shrink-0 text-xs font-medium text-primary">Restore</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
