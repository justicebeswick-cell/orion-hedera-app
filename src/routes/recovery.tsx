import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CheckCircle2, Download, Fingerprint, KeyRound, ShieldAlert, Smartphone } from "lucide-react";
import { Shell, Panel, Label } from "@/components/aurion";
import { Button } from "@/components/ui/button";
import { VerifiedEmailCard } from "@/components/verified-email";
import { useAccount } from "@/lib/account";
import { bioEnrolled, bioEnroll, bioRemove } from "@/lib/biometric";
import { importWallet, readKeystoreMeta, unlockKeystore, type StoredKey } from "@/lib/keystore";
import {
  createEncryptedBackup,
  getRecoveryRecord,
  isWalletBackedUp,
  markPhraseVerified,
  subscribeRecovery,
  validateBackupPassphrase,
  type RecoveryRecord,
} from "@/lib/recovery";

export const Route = createFileRoute("/recovery")({
  head: () => ({
    meta: [
      { title: "Recovery & Backup — Orion" },
      { name: "description", content: "What happens if you lose your phone, your backup status, passkey unlock, and client-side encrypted backups for your Hedera wallet." },
      { property: "og:title", content: "Recovery & Backup — Orion" },
      { property: "og:description", content: "Understand how Orion recovery works and back up your Hedera wallet without sharing keys." },
      { property: "og:url", content: "https://orion-hedera.app/recovery" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://orion-hedera.app/recovery" }],
  }),
  component: Recovery,
});

function StatusPill({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${ok ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive"}`}>
      {ok ? <CheckCircle2 size={12} aria-hidden="true" /> : <ShieldAlert size={12} aria-hidden="true" />}
      {label}
    </span>
  );
}

function Recovery() {
  const { id } = useAccount();
  const [meta, setMeta] = useState<StoredKey | null>(null);
  const [bio, setBio] = useState(false);
  const [record, setRecord] = useState<RecoveryRecord>({});

  useEffect(() => {
    const sync = () => {
      const m = readKeystoreMeta();
      const active = m && (!id || m.accountId === id) ? m : null;
      setMeta(active);
      setBio(bioEnrolled());
      setRecord(getRecoveryRecord(active?.publicKey));
    };
    sync();
    return subscribeRecovery(sync);
  }, [id]);

  const backedUp = isWalletBackedUp(meta?.publicKey);

  return (
    <Shell title="Recovery">
      <div className="space-y-4">
        <Panel>
          <div className="flex items-start justify-between gap-3">
            <div>
              <Label>Recovery guide</Label>
              <h1 className="text-xl font-semibold text-foreground">What happens if I lose my phone?</h1>
            </div>
            {meta && <StatusPill ok={backedUp} label={backedUp ? "Backed up" : "Not backed up"} />}
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Your HBAR lives on the Hedera network, not inside this phone. If your phone is lost, broken, or wiped, your HBAR is still safe — as long as you have a backup.
          </p>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Because Orion can never read your keys, <strong className="font-medium text-foreground">only you</strong> can restore your wallet on a new device using your <strong className="font-medium text-foreground">24-word recovery phrase</strong> or your <strong className="font-medium text-foreground">encrypted backup file</strong>.
          </p>
          {!meta && (
            <p className="mt-3 rounded-lg bg-secondary/50 p-3 text-xs text-muted-foreground">
              No device key is saved for the current wallet yet. <Link to="/wallet" className="font-medium text-primary underline-offset-4 hover:underline">Create or connect a wallet</Link> to manage backups here.
            </p>
          )}
        </Panel>

        {meta && (
          <>
            <PasskeyCard bio={bio} onChanged={() => setBio(bioEnrolled())} />
            <EncryptedBackupCard savedAt={record.encryptedBackupAt} />
            <PhraseVerifyCard publicKey={meta.publicKey} verifiedAt={record.phraseVerifiedAt} />
            <VerifiedEmailCard meta={meta} returnPath="/recovery" title="4. Verified email" />
          </>
        )}

        <Panel>
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Smartphone size={16} className="text-primary" aria-hidden="true" />
            <span>Restore on a new device</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
            On your new phone or browser, open Orion, tap <strong className="font-medium text-foreground">I have a wallet</strong>, and restore with either your 24-word recovery phrase or your encrypted backup file.
          </p>
          <Button asChild variant="outline" className="mt-3 w-full">
            <Link to="/wallet">Open restore flow</Link>
          </Button>
        </Panel>
      </div>
    </Shell>
  );
}

function PasskeyCard({ bio, onChanged }: { bio: boolean; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  return (
    <Panel>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Fingerprint size={16} className="text-primary" aria-hidden="true" />
          <span>1. Passkey & biometric unlock</span>
        </div>
        <StatusPill ok={bio} label={bio ? "Active" : "Off"} />
      </div>
      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
        Unlocks Orion on this device with Face ID, fingerprint, or your device passkey. Convenient for daily use, but keep an encrypted backup or recovery phrase in case you lose this device.
      </p>
      {bio ? (
        <Button variant="ghost" size="sm" className="mt-3" onClick={() => { bioRemove(); onChanged(); }}>
          Turn off passkey unlock
        </Button>
      ) : !open ? (
        <Button variant="secondary" size="sm" className="mt-3" onClick={() => setOpen(true)}>
          Enable passkey unlock
        </Button>
      ) : (
        <div className="mt-3 space-y-2">
          <input type="password" className="field" placeholder="Current device code or passphrase" value={pass} onChange={(e) => setPass(e.target.value)} />
          <Button size="sm" className="w-full" disabled={!pass || busy} onClick={async () => {
            setBusy(true); setErr("");
            try { await unlockKeystore(pass); await bioEnroll(pass); setPass(""); setOpen(false); onChanged(); }
            catch (e) { setErr((e as Error).message); }
            finally { setBusy(false); }
          }}>{busy ? "Setting up…" : "Save passkey unlock"}</Button>
          {err && <p role="alert" className="text-xs text-destructive">{err}</p>}
        </div>
      )}
    </Panel>
  );
}

function EncryptedBackupCard({ savedAt }: { savedAt?: number | undefined }) {
  const [devicePass, setDevicePass] = useState("");
  const [backupPass, setBackupPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");

  const passErr = backupPass ? validateBackupPassphrase(backupPass) : null;
  const mismatch = confirmPass.length > 0 && backupPass !== confirmPass;
  const ready = !!devicePass && !passErr && backupPass.length >= 10 && backupPass === confirmPass && !busy;

  const download = async () => {
    setBusy(true); setErr(""); setDone("");
    try {
      const res = await createEncryptedBackup(devicePass, backupPass);
      const blob = new Blob([res.json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setDevicePass(""); setBackupPass(""); setConfirmPass("");
      setDone(`Saved ${res.filename}. Store it in iCloud Drive, Google Drive, or a password manager.`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Download size={16} className="text-primary" aria-hidden="true" />
          <span>2. Encrypted backup file</span>
        </div>
        <StatusPill ok={!!savedAt} label={savedAt ? "Saved" : "Not saved"} />
      </div>
      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
        Encrypted right on this device with a passphrase only you know. Orion never sees your file or keys.
        {savedAt ? ` Last saved ${new Date(savedAt).toLocaleDateString()}.` : ""}
      </p>
      <div className="mt-3 space-y-2.5">
        <input type="password" className="field" aria-label="Current device code" placeholder="Current device code or passphrase" value={devicePass} onChange={(e) => setDevicePass(e.target.value)} />
        <input type="password" className="field" aria-label="Backup passphrase" placeholder="New backup passphrase (10+ characters)" value={backupPass} onChange={(e) => setBackupPass(e.target.value)} />
        <input type="password" className="field" aria-label="Confirm backup passphrase" placeholder="Confirm backup passphrase" value={confirmPass} onChange={(e) => setConfirmPass(e.target.value)} />
        {passErr && <p role="alert" className="text-xs text-destructive">{passErr}</p>}
        {mismatch && <p role="alert" className="text-xs text-destructive">Backup passphrases do not match.</p>}
        <Button className="w-full" disabled={!ready} onClick={download}>
          <Download size={15} />
          {busy ? "Encrypting on this device…" : "Download encrypted backup"}
        </Button>
        {done && <p role="status" className="text-xs text-success">{done}</p>}
        {err && <p role="alert" className="text-xs text-destructive">{err}</p>}
      </div>
    </Panel>
  );
}

function PhraseVerifyCard({ publicKey, verifiedAt }: { publicKey: string; verifiedAt?: number | undefined }) {
  const [open, setOpen] = useState(false);
  const [phrase, setPhrase] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const verify = async () => {
    setBusy(true); setErr("");
    try {
      const candidates = await importWallet(phrase);
      const matched = candidates.some((c) => c.publicKey === publicKey);
      if (!matched) {
        setErr("That phrase does not match the active wallet on this device. Double-check the words and order.");
        return;
      }
      markPhraseVerified(publicKey);
      setPhrase("");
      setOpen(false);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <KeyRound size={16} className="text-primary" aria-hidden="true" />
          <span>3. Recovery phrase (12 or 24 words)</span>
        </div>
        <StatusPill ok={!!verifiedAt} label={verifiedAt ? "Verified" : "Unverified"} />
      </div>
      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
        Your written recovery phrase works in Orion and any standard Hedera wallet. Keep it offline on paper or metal.
        {verifiedAt ? ` Verified ${new Date(verifiedAt).toLocaleDateString()}.` : ""}
      </p>
      {!verifiedAt && !open && (
        <Button variant="outline" size="sm" className="mt-3" onClick={() => setOpen(true)}>
          Verify my written phrase
        </Button>
      )}
      {open && (
        <div className="mt-3 space-y-2">
          <textarea
            className="field h-20 font-mono text-xs"
            aria-label="Recovery phrase to verify"
            placeholder="Enter your 12 or 24 words to confirm they match this wallet (checked locally, never sent)"
            value={phrase}
            onChange={(e) => { setPhrase(e.target.value); setErr(""); }}
          />
          <div className="flex gap-2">
            <Button size="sm" className="flex-1" disabled={!phrase.trim() || busy} onClick={verify}>
              {busy ? "Checking…" : "Verify phrase"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => { setOpen(false); setPhrase(""); setErr(""); }}>Cancel</Button>
          </div>
          {err && <p role="alert" className="text-xs text-destructive">{err}</p>}
        </div>
      )}
    </Panel>
  );
}