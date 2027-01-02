import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Copy, Eye, EyeOff, KeyRound, Pencil, ShieldAlert, Trash2, Wallet } from "lucide-react";
import { Panel, Label } from "@/components/aurion";
import { Button } from "@/components/ui/button";
import { EmailRecoveryLink } from "@/components/email-recovery-link";
import { useAccount } from "@/lib/account";
import { bioRemove } from "@/lib/biometric";
import { copySensitive } from "@/lib/clipboard";
import { audit } from "@/lib/guard";
import {
  addRecoveryPhrase, clearKeystore, forgetSavedAccount, keystoreHasPhrase, listSavedAccounts, readKeystoreMeta, renameSavedAccount,
  revealRecoveryPhrase, type SavedAccount, type StoredKey,
} from "@/lib/keystore";

const PROMISES = [
  "Nobody else can see my screen right now.",
  "I understand Orion will never ask me for this — anyone who does is trying to steal from me.",
  "I understand anyone who gets it can take everything in this wallet, and it cannot be undone.",
] as const;

/** Shows a secret only after every warning is acknowledged and the device code is correct. Hides itself after a minute. */
export function SecretReveal({ onClose }: { onClose: () => void }) {
  const name = "recovery words";
  const [agreed, setAgreed] = useState<boolean[]>(PROMISES.map(() => false));
  const [code, setCode] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => { if (!secret) return; const t = setTimeout(onClose, 60_000); return () => clearTimeout(t); }, [secret, onClose]);

  const open = async () => {
    setBusy(true); setErr("");
    try {
      setSecret(await revealRecoveryPhrase(code));
      setCode("");
      audit({ action: "reveal words", detail: "Recovery words shown in Settings", ok: true });
    } catch (e) { setErr(e instanceof Error && e.message !== "Wrong passphrase" ? e.message : "That code is not right."); }
    finally { setBusy(false); }
  };

  if (!secret) return (
    <div className="secret-gate" role="group" aria-label={`Before you see your ${name}`}>
      <p className="secret-gate-title"><ShieldAlert size={16} aria-hidden="true" />Pause before you continue</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Your {name} are the wallet itself. Tick each line to confirm you understand.</p>
      <ul className="mt-3 space-y-2">
        {PROMISES.map((text, i) => (
          <li key={text}><label className="secret-promise"><input type="checkbox" checked={agreed[i] ?? false} onChange={(e) => setAgreed(agreed.map((v, j) => (j === i ? e.target.checked : v)))} /><span>{text}</span></label></li>
        ))}
      </ul>
      <input type="password" className="field mt-3" aria-label="Device code" placeholder="Your device code or passphrase" autoComplete="current-password" value={code} onChange={(e) => { setCode(e.target.value); setErr(""); }} />
      <div className="mt-3 flex gap-2">
        <Button className="flex-1" variant="destructive" disabled={busy || !code || agreed.some((v) => !v)} onClick={open}>{busy ? "Checking…" : `Show my ${name}`}</Button>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
      </div>
      {err && <p role="alert" className="mt-2 text-xs text-destructive">{err}</p>}
    </div>
  );

  return (
    <div className="secret-gate secret-gate-open recovery-reveal">
      <span className="recovery-reveal-icon"><KeyRound size={26} strokeWidth={1.6} aria-hidden="true" /></span>
      <h3 className="text-lg font-semibold text-foreground">Wallet recovery phrase</h3>
      <p className="text-xs leading-relaxed text-destructive">Keep these 24 words somewhere only you can access. Never share them — they give full control of your wallet.</p>
      <div className={`recovery-phrase-value ${visible ? "" : "recovery-phrase-covered"}`} aria-label={visible ? "Recovery phrase" : "Recovery phrase hidden"} data-testid="secret-value">
        {visible ? secret.trim().split(/\s+/).map((word, i) => <span key={i}>{word}{" "}</span>) : <span aria-hidden="true">{Array.from({ length: 24 }, () => "•••••").join(" ")}</span>}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button size="sm" variant="secondary" onClick={() => setVisible(!visible)}>{visible ? <EyeOff /> : <Eye />}{visible ? "Hide" : "Reveal"}</Button>
        <Button size="sm" variant="secondary" onClick={() => void copySensitive(secret).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }).catch(() => {})}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy"}</Button>
      </div>
      <Button className="w-full" onClick={onClose}>Close</Button>
      <p className="mt-2 text-[11px] text-muted-foreground">Closes by itself after 60 seconds. A copy is wiped from your clipboard after 45 seconds.</p>
    </div>
  );
}

function Fact({ k, v }: { k: string; v: string }) {
  return <div className="flex items-center justify-between gap-3 border-b border-border/50 py-2 text-sm last:border-0"><span className="text-muted-foreground">{k}</span><span className="truncate font-mono text-xs">{v}</span></div>;
}

/** Settings → Accounts: everything about the wallet on this device in one place. */
export function AccountManager() {
  const { id, bind } = useAccount();
  const [meta, setMeta] = useState<StoredKey | null>(null);
  const [accounts, setAccounts] = useState<SavedAccount[]>([]);
  const [hasWords, setHasWords] = useState(false);
  const [name, setName] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [secret, setSecret] = useState(false);
  const [sure, setSure] = useState(false);
  const sync = () => {
    const m = readKeystoreMeta();
    setMeta(m && (!id || !m.accountId || m.accountId === id) ? m : null);
    setHasWords(keystoreHasPhrase());
    const list = listSavedAccounts();
    setAccounts(list);
    setName(list.find((a) => a.id === id)?.label ?? "");
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(sync, [id]);

  const others = accounts.filter((a) => a.id !== id);
  const remove = async () => {
    if (!confirm("Remove this wallet from this device? Its key and recovery words are deleted here. Your HBAR stays on Hedera and can only be reached with your 24 words or a backup.")) return;
    if (id) await forgetSavedAccount(id);
    if (meta) { await clearKeystore(); bioRemove(); }
    audit({ action: "remove wallet", detail: "Wallet removed from this device in Settings", ok: true });
    bind(null);
    setSure(false); sync();
  };

  return (
    <div className="account-manager space-y-4">
      <Panel className="account-hero">
        <div className="flex items-center gap-3">
          <span className="account-hero-icon"><Wallet size={20} strokeWidth={1.7} aria-hidden="true" /></span>
          <div className="min-w-0 flex-1">
            <p className="account-hero-eyebrow">Active wallet</p>
            {renaming && id ? (
              <form className="mt-1 flex gap-2" onSubmit={async (e) => { e.preventDefault(); await renameSavedAccount(id, name.trim()); setRenaming(false); sync(); }}>
                <input className="field min-w-0 flex-1" aria-label="Wallet name" maxLength={40} placeholder="Name this wallet" value={name} onChange={(e) => setName(e.target.value)} />
                <Button type="submit" size="sm">Save</Button>
              </form>
            ) : (
              <p className="flex items-center gap-1.5 truncate text-base font-semibold text-foreground">{name || (id ? "Main" : "No wallet yet")}{id && <button type="button" className="text-muted-foreground hover:text-foreground" aria-label="Rename wallet" onClick={() => setRenaming(true)}><Pencil size={13} /></button>}</p>
            )}
            <p className="truncate font-mono text-xs text-muted-foreground">{id ?? "Not signed in"}</p>
          </div>
        </div>
        <div className="mt-4">
          <Fact k="Signs with" v={meta ? "This device" : id ? "Wallet app or view only" : "—"} />
          {meta && <Fact k="Key type" v={(meta.kind ?? "ecdsa").toUpperCase()} />}
          {meta?.evm && <Fact k="EVM address" v={meta.evm} />}
          <Fact k="Network" v="Hedera mainnet" />
        </div>
        <div className="mt-4 flex gap-2">
          <Button asChild variant="secondary" size="sm"><Link to="/wallet">Add or switch wallet</Link></Button>
          {id && <Button variant="ghost" size="sm" onClick={() => { if (confirm("Sign out on this device? Your saved key stays.")) bind(null); }}>Sign out</Button>}
        </div>
      </Panel>

      {meta && <EmailRecoveryLink meta={meta} returnPath="/settings?open=accounts" />}

      {meta && <Panel>
        <Label>Keys to this wallet</Label>
        <p className="text-xs leading-relaxed text-muted-foreground">Kept locked on this device. You will be asked to confirm a few things and enter your device code before anything is shown.</p>
        {secret ? <div className="mt-3"><SecretReveal onClose={() => setSecret(false)} /></div> : (
          <div className="mt-3 space-y-2">
            <button type="button" className="secret-row" disabled={!hasWords} onClick={() => setSecret(true)}>
              <span className="settings-icon"><KeyRound size={19} strokeWidth={1.7} aria-hidden="true" /></span>
              <span className="min-w-0 flex-1 text-left"><span className="block text-sm font-medium text-foreground">24 recovery words</span><span className="block text-[11px] text-muted-foreground">{hasWords ? "Restores this wallet in Orion or any Hedera wallet" : "Not kept on this device for this wallet — use your written copy"}</span></span>
              {hasWords && <span className="text-xs font-medium text-primary">View</span>}
            </button>
            {!hasWords && <AddWords onSaved={sync} />}
          </div>
        )}
      </Panel>}

      {others.length > 0 && <Panel>
        <Label>Also on this device</Label>
        <ul className="space-y-2">
          {others.map((a) => <li key={a.id} className="flex items-center gap-3 rounded-xl border border-border/60 p-3"><span className="settings-icon"><Wallet size={18} strokeWidth={1.7} aria-hidden="true" /></span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-foreground">{a.label || "Wallet"}</span><span className="block truncate font-mono text-[11px] text-muted-foreground">{a.id}</span></span><span className="text-[11px] text-muted-foreground">{a.blob ? "Key saved" : "View only"}</span></li>)}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">Sign out to choose one of these wallets.</p>
      </Panel>}

      {id && <Panel className="account-danger">
        <Label>Remove this wallet</Label>
        <p className="text-xs leading-relaxed text-muted-foreground">Takes the wallet off this device only. Your funds stay on Hedera, and a linked email keeps its backup.</p>
        <label className="secret-promise mt-3"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /><span>I have my 24 recovery words or a backup for this wallet.</span></label>
        <Button variant="destructive" size="sm" className="mt-3" disabled={!sure} onClick={() => void remove()}><Trash2 />Remove from this device</Button>
      </Panel>}
    </div>
  );
}


/** For a wallet added without its words: type them once so they are kept locked here and can be shown later. */
function AddWords({ onSaved }: { onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (!open) return <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>Keep my recovery words on this device</Button>;
  const save = async () => {
    setBusy(true); setErr("");
    try {
      await addRecoveryPhrase(code, words);
      audit({ action: "recovery words saved", detail: "Recovery words added to this device in Settings", ok: true });
      setWords(""); setCode(""); setOpen(false); onSaved();
    } catch (e) { setErr(e instanceof Error && e.message === "Wrong passphrase" ? "That device code is not right." : (e as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <div className="space-y-2 rounded-xl border border-border/60 p-3">
      <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground"><ShieldAlert size={15} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />Type this wallet's recovery words from your written copy. They are checked against this wallet, locked with your device code and never leave this device. Make sure nobody can see your screen.</p>
      <textarea className="field h-24 font-mono text-xs" aria-label="Recovery words" placeholder="word1 word2 word3 …" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={words} onChange={(e) => { setWords(e.target.value); setErr(""); }} />
      <input type="password" className="field" aria-label="Device code" placeholder="Your device code or passphrase" autoComplete="current-password" value={code} onChange={(e) => { setCode(e.target.value); setErr(""); }} />
      {err && <p role="alert" className="text-xs text-destructive">{err}</p>}
      <div className="flex gap-2">
        <Button className="flex-1" size="sm" disabled={busy || !code || words.trim().split(/\s+/).length < 12} onClick={() => void save()}>{busy ? "Checking…" : "Save recovery words"}</Button>
        <Button variant="ghost" size="sm" onClick={() => { setWords(""); setCode(""); setErr(""); setOpen(false); }}>Cancel</Button>
      </div>
    </div>
  );
}
