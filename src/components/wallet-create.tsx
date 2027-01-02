import { useEffect, useState } from "react";
import { KeyRound, Mail, Sparkles } from "lucide-react";
import { Panel, Label } from "@/components/aurion";
import { DeviceCode } from "@/components/device-code";
import { Button } from "@/components/ui/button";
import { EmailRequest, useWalletLinks } from "@/components/verified-email";
import { generateWallet, saveKeystore, type StoredKey } from "@/lib/keystore";
import { isNativeApp } from "@/lib/native";
import { pickCheckPositions } from "@/lib/passphrase";
import { createEncryptedBackup, markPhraseVerified, validateBackupPassphrase } from "@/lib/recovery";
import { linkWallet, saveWalletBackup, signOutEmail, useVerifiedEmail } from "@/lib/verified-email";

export const CREATE_STEPS = ["Create key", "Back up", "Protect", "Add HBAR"] as const;
const EMAIL_STEPS = ["Confirm email", "Protect", "Add HBAR"] as const;

export function SetupProgress({ steps, current, note }: { steps: readonly string[]; current: number; note?: string }) {
  const pct = Math.round(((current + 1) / steps.length) * 100);
  return (
    <div className="mb-4 rounded-xl border border-border/70 bg-secondary/40 p-3">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-foreground tnum">
          Step {current + 1} of {steps.length}: {steps[current]}
        </span>
        {note && <span className="text-muted-foreground">{note}</span>}
      </div>
      <div
        role="progressbar"
        aria-label="Wallet setup progress"
        aria-valuenow={current + 1}
        aria-valuemin={1}
        aria-valuemax={steps.length}
        className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-graphite"
      >
        <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${pct}%` }} />
      </div>
      <ol className="mt-2 grid gap-1 text-[11px] text-muted-foreground" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map((label, idx) => (
          <li key={label} className={`truncate ${idx === current ? "font-medium text-primary" : idx < current ? "text-foreground" : ""}`}>
            {idx + 1}. {label}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function Passphrase({ onSubmit, busy, cta }: { onSubmit: (p: string) => Promise<() => void>; busy: boolean; cta: string }) {
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  return <><DeviceCode busy={busy || saving} cta={cta} onSubmit={async (code, biometric) => {
    if (saving || busy) return;
    setSaving(true);
    setErr("");
    try {
      const done = await onSubmit(code);
      const b = await import("@/lib/biometric");
      if (biometric) {
        try { await b.bioEnroll(code); }
        catch (e) { setErr(`Key saved. Use your code, or retry fingerprint setup: ${(e as Error).message}`); return; }
      } else b.bioRemove();
      done();
    } catch (e) { setErr(`Key not saved: ${(e as Error).message}`); }
    finally { setSaving(false); }
  }} />{err && <p role="alert" className="mt-2 text-xs text-destructive">{err}</p>}</>;
}

type NewWallet = Awaited<ReturnType<typeof generateWallet>>;

/** New wallet setup: start from an email (quickest) or write the recovery words down by hand. */
export function CreateWallet({ onPending, startWithEmail = false, onRestore }: { onPending: (k: StoredKey) => void; startWithEmail?: boolean; onRestore?: () => void }) {
  const [w, setW] = useState<NewWallet | null>(null);
  const [path, setPath] = useState<"email" | "manual">("manual");
  const [wrote, setWrote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveErr, setSaveErr] = useState("");
  const [emailOk, setEmailOk] = useState(false);
  const [kind, setKind] = useState<"ecdsa" | "ed25519">("ecdsa");
  useEffect(() => setEmailOk(!isNativeApp()), []);

  const make = async (next: "email" | "manual") => {
    if (busy) return;
    setBusy(true); setSaveErr("");
    try { const made = await generateWallet(kind); setPath(next); setW(made); }
    catch (e) { setSaveErr(e instanceof Error ? e.message : "Could not create your wallet. Please try again."); }
    finally { setBusy(false); }
  };

  if (!w)
    return (
      <div className="space-y-4">
        <Panel>
          <Label>Choose your key type</Label>
          <p className="mb-3 text-xs text-muted-foreground">Both create 24 recovery words and keep your key on this device. This choice applies only to your new wallet.</p>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Wallet key type">
            <Button className="h-[46px] min-h-[46px] w-full rounded-full" role="radio" aria-checked={kind === "ecdsa"} variant={kind === "ecdsa" ? "default" : "outline"} disabled={busy} onClick={() => setKind("ecdsa")}>ECDSA</Button>
            <Button className="h-[46px] min-h-[46px] w-full rounded-full" role="radio" aria-checked={kind === "ed25519"} variant={kind === "ed25519" ? "default" : "outline"} disabled={busy} onClick={() => setKind("ed25519")}>Ed25519</Button>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{kind === "ecdsa" ? "Recommended for most people. Includes a 0x address for EVM compatibility and activation with your first HBAR transfer." : "A native Hedera key without an EVM address. An existing funded Hedera account must create your account using your public key; a normal exchange withdrawal cannot activate it."}</p>
        </Panel>
        {emailOk && <EmailStart busy={busy} highlight={startWithEmail} onCreate={() => make("email")} onRestore={onRestore} />}
        {emailOk && <div className="setup-divider" aria-hidden="true"><span>or</span></div>}
        <Panel className="setup-choice">
          <div className="setup-choice-head"><span className="setup-choice-icon"><KeyRound size={18} strokeWidth={1.7} aria-hidden="true" /></span><div><Label>Set it up by hand</Label><p className="text-xs text-muted-foreground">For people who prefer to write their 24 words down first.</p></div></div>
          <p className="mt-3 text-sm text-muted-foreground">
            {kind === "ecdsa" ? "Your Hedera account activates automatically the moment it receives its first HBAR — no sign-up or approval needed." : "After saving your wallet, use its public key to have an existing funded Hedera account create your account. Orion will detect the new account number."}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">Your key is created on this device.</p>
          <Button variant={emailOk ? "secondary" : "default"} className="mt-4 min-h-11 w-full" disabled={busy} onClick={() => make("manual")}>{busy ? "Creating wallet…" : "Create wallet"}</Button>
        </Panel>
        {saveErr && <p role="alert" className="text-sm text-destructive">{saveErr}</p>}
      </div>
    );

  const meta = (code: string): StoredKey => ({ publicKey: w.publicKey, evm: w.evm, accountId: null, kind, codeLength: /^\d+$/.test(code) ? code.length : undefined });

  if (path === "email") return <EmailProtect busy={busy} saveErr={saveErr} onSave={async (code, backupPass) => {
    setBusy(true); setSaveErr("");
    try {
      const m = meta(code);
      await saveKeystore(w.privHex, code, m, w.phrase);
      // The wallet is safe on this device already; linking and the backup can be retried from the next screen.
      try {
        await linkWallet(w.publicKey, null);
        const { json } = await createEncryptedBackup(code, backupPass);
        await saveWalletBackup(w.publicKey, null, json);
      } catch { /* shown as "not saved yet" on the Linked email card */ }
      return () => onPending(m);
    } catch (e) {
      setSaveErr(`Key not saved: ${(e as Error).message}`);
      throw e;
    } finally { setBusy(false); }
  }} />;

  const words = w.phrase.trim().split(/\s+/);
  return (
    <Panel>
      <SetupProgress steps={CREATE_STEPS} current={wrote ? 2 : 1} note="Under 2 min" />
      <Label>Recovery phrase</Label>
      <ol className="grid grid-cols-2 gap-2 font-mono text-xs sm:grid-cols-3">
        {words.map((word, i) => (
          <li key={i} className="flex min-h-9 min-w-0 items-center gap-1.5 rounded-md bg-graphite px-2 py-1.5">
            <span className="w-5 shrink-0 text-right tabular-nums text-muted-foreground">{i + 1}.</span>
            <span className="min-w-0 break-all">{word}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-xs text-destructive">Write it down. Orion cannot restore it. Anyone with it can move your HBAR.</p>
      {!wrote && <BackupCheck words={words} onPass={() => setWrote(true)} />}
      {wrote && <p className="mt-4 text-sm text-success">Backup checked.</p>}
      {wrote && (
        <Passphrase busy={busy} cta="Save key on this device" onSubmit={async (p) => {
          setBusy(true); setSaveErr("");
          try {
            const m = meta(p);
            await saveKeystore(w.privHex, p, m, w.phrase);
            markPhraseVerified(w.publicKey);
            return () => onPending(m);
          } catch (e) {
            setSaveErr(`Key not saved: ${(e as Error).message}`);
            throw e;
          } finally { setBusy(false); }
        }} />
      )}
      {saveErr && <p role="alert" className="mt-2 text-xs text-destructive">{saveErr}</p>}
    </Panel>
  );
}

function EmailStart({ busy, highlight, onCreate, onRestore }: { busy: boolean; highlight: boolean; onCreate: () => void; onRestore?: (() => void) | undefined }) {
  const { ready, email } = useVerifiedEmail();
  const links = useWalletLinks(email);
  const saved = (links.data ?? []).filter((row) => !!row.backup).length;
  return (
    <Panel className={`setup-choice setup-choice-email ${highlight ? "setup-choice-active" : ""}`}>
      <span className="setup-ribbon"><Sparkles size={12} aria-hidden="true" />Quickest</span>
      <div className="setup-choice-head"><span className="setup-choice-icon"><Mail size={18} strokeWidth={1.7} aria-hidden="true" /></span><div><Label>Start with your email</Label><p className="text-xs text-muted-foreground">Your email becomes the sign-in for this wallet.</p></div></div>
      {!ready ? <div className="mt-3 h-10 animate-pulse rounded-xl bg-secondary" /> : !email ? (
        <>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Confirm your inbox and Orion makes a fresh wallet tied to it. Its 24 recovery words are still created and kept on this device, ready to view in Settings whenever you want them.</p>
          <EmailRequest returnPath="/wallet?setup=email" cta="Continue with email" />
        </>
      ) : (
        <>
          <p className="mt-3 break-all text-sm text-muted-foreground">Signed in as <span className="text-foreground">{email}</span>. <button type="button" className="text-xs font-medium text-primary underline-offset-4 hover:underline" onClick={() => void signOutEmail()}>Not you?</button></p>
          {saved > 0 && (
            <div className="mt-3 rounded-xl border border-primary/30 bg-primary/5 p-3 text-xs leading-relaxed text-muted-foreground" role="status">
              <p className="font-medium text-foreground">Welcome back</p>
              <p className="mt-1">{saved === 1 ? "A wallet is" : `${saved} wallets are`} already saved with this email. Bring {saved === 1 ? "it" : "one"} back with your recovery passphrase.</p>
              <Button size="sm" className="mt-2" onClick={onRestore}>Bring my wallet back</Button>
            </div>
          )}
          <Button variant={saved > 0 ? "secondary" : "default"} className="mt-3 min-h-11 w-full" disabled={busy} onClick={onCreate}>{busy ? "Creating wallet…" : saved > 0 ? "Create another wallet" : "Create my wallet"}</Button>
        </>
      )}
    </Panel>
  );
}

function EmailProtect({ busy, saveErr, onSave }: { busy: boolean; saveErr: string; onSave: (code: string, backupPass: string) => Promise<() => void> }) {
  const { email } = useVerifiedEmail();
  const [pass, setPass] = useState("");
  const [again, setAgain] = useState("");
  const passErr = pass ? validateBackupPassphrase(pass) : null;
  const mismatch = again.length > 0 && pass !== again;
  const passOk = pass.length >= 12 && !passErr && pass === again;
  return (
    <Panel>
      <SetupProgress steps={EMAIL_STEPS} current={1} note="Under 2 min" />
      <Label>Your wallet is ready — lock it</Label>
      <p className="text-sm leading-relaxed text-muted-foreground">A new wallet and its 24 recovery words were just made on this device{email ? <> for <span className="break-all text-foreground">{email}</span></> : null}. You can read the words any time in Settings → Accounts.</p>
      <div className="mt-4 rounded-xl border border-border/60 p-3">
        <p className="text-xs font-medium text-foreground">1. Recovery passphrase</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">On a new phone you sign in with your email, then enter this passphrase to open your wallet. Orion cannot see or reset it, so keep it somewhere safe.</p>
        <div className="mt-2 space-y-2">
          <input type="password" className="field" aria-label="Recovery passphrase" placeholder="Recovery passphrase (12+ characters)" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} />
          <input type="password" className="field" aria-label="Confirm recovery passphrase" placeholder="Type it again" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
          {passErr && <p role="alert" className="text-xs text-destructive">{passErr}</p>}
          {mismatch && <p role="alert" className="text-xs text-destructive">The two passphrases do not match.</p>}
        </div>
      </div>
      <div className={`mt-3 rounded-xl border border-border/60 p-3 ${passOk ? "" : "opacity-60"}`}>
        <p className="text-xs font-medium text-foreground">2. Code for this device</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{passOk ? "This unlocks Orion day to day on this device." : "Choose your recovery passphrase first."}</p>
        {passOk && <Passphrase busy={busy} cta="Finish and lock my wallet" onSubmit={(code) => onSave(code, pass)} />}
      </div>
      {saveErr && <p role="alert" className="mt-2 text-xs text-destructive">{saveErr}</p>}
    </Panel>
  );
}

function BackupCheck({ words, onPass }: { words: string[]; onPass: () => void }) {
  const [pos] = useState(() => pickCheckPositions(words.length, 3));
  const [vals, setVals] = useState<string[]>(["", "", ""]);
  const [err, setErr] = useState(false);
  const check = () => {
    const norm = (s: string) => (s ?? "").normalize("NFKD").toLowerCase().replace(/[^a-z]/g, "");
    const good = pos.every((p, i) => !!words[p] && norm(vals[i] ?? "") === norm(words[p] ?? ""));
    if (good) onPass(); else setErr(true);
  };
  return (
    <div className="mt-5">
      <Label>Check your backup</Label>
      <p className="text-xs text-muted-foreground">Type these words from your written copy.</p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {pos.map((p, i) => (
          <input key={p} className="field font-mono text-xs" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            placeholder={`Word ${p + 1}`} value={vals[i]}
            onChange={(e) => { const v = [...vals]; v[i] = e.target.value; setVals(v); setErr(false); }} />
        ))}
      </div>
      {err && <p className="mt-2 text-xs text-destructive">Those don't match. Check your written copy.</p>}
      <button className="btn mt-3 w-full" disabled={vals.some((v) => !v.trim())} onClick={check}>Check backup</button>
    </div>
  );
}
