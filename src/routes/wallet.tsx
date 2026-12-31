import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Shell, Panel, Label, BindAccount } from "@/components/aurion";
import { useAccount } from "@/lib/account";
import {
  generateWallet, importWallet, saveKeystore, readKeystoreMeta, setKeystoreAccount,
  findAccountByKey, findAccountByEvm, clearKeystore, SCAN_INDEXES, type StoredKey, type ImportCandidate,
} from "@/lib/keystore";
import { pickCheckPositions } from "@/lib/passphrase";
import { DeviceCode } from "@/components/device-code";
import { Button } from "@/components/ui/button";
import { EXCHANGES } from "@/lib/exchanges";
import { decryptEncryptedBackup, markEncryptedBackupSaved, markPhraseVerified } from "@/lib/recovery";
import { ExternalLink, Check, Copy } from "lucide-react";
import { EmailRestore, VerifiedEmailCard } from "@/components/verified-email";
import { isNativeApp } from "@/lib/native";

export const Route = createFileRoute("/wallet")({
  validateSearch: (search: Record<string, unknown>): { restore?: "email" } => (search["restore"] === "email" ? { restore: "email" } : {}),
  head: () => ({
    meta: [
      { title: "Wallet — Orion" },
      { name: "description", content: "Create a new Hedera wallet on this device or restore an existing one." },
      { property: "og:title", content: "Wallet — Orion" },
      { property: "og:description", content: "Your key is made on your device. Orion never sees it." },
      { property: "og:url", content: "https://orion-hedera.app/wallet" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://orion-hedera.app/wallet" }],
  }),
  component: Wallet,
});

type Mode = "create" | "import" | "watch";

const CREATE_STEPS = ["Create key", "Back up", "Protect", "Add HBAR"] as const;
const IMPORT_STEPS = ["Find wallet", "Protect"] as const;

function SetupProgress({ steps, current, note }: { steps: readonly string[]; current: number; note?: string }) {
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

function Wallet() {
  const { restore } = Route.useSearch();
  const [mode, setMode] = useState<Mode>(restore === "email" ? "import" : "create");
  const [pending, setPending] = useState<StoredKey | null>(null);
  useEffect(() => {
    const m = readKeystoreMeta();
    if (m && !m.accountId) setPending(m);
  }, []);
  const { bind } = useAccount();
  const nav = useNavigate();
  const done = (id: string) => { bind(id); nav({ to: "/" }); };

  if (pending)
    return (
      <Shell title="Wallet">
        <SetupProgress steps={CREATE_STEPS} current={3} note="Final step" />
        <AwaitFunding k={pending} onFound={done} />
        <div className="mt-4"><VerifiedEmailCard meta={pending} returnPath="/wallet" title="Verify with your email (optional)" /></div>
        <button className="btn-ghost mt-4 w-full" onClick={async () => {
          if (!confirm("Use a wallet you already have instead? The new unfunded key will be removed from this device. If you wrote down its 24 words you can still restore it later.")) return;
          await clearKeystore(); setPending(null); setMode("import");
        }}>I already have a wallet — enter my phrase</button>
      </Shell>
    );

  return (
    <Shell title="Wallet">
      <div className="mb-4 grid grid-cols-3 gap-2">
        {(["create", "import", "watch"] as const).map((m) => (
          <button key={m} onClick={() => setMode(m)} className={`btn-ghost py-2 text-xs ${mode === m ? "border-primary text-primary" : ""}`}>
            {m === "create" ? "Create new" : m === "import" ? "I have a wallet" : "Hardware / watch"}
          </button>
        ))}
      </div>
      <p className="mb-4 rounded-md border border-primary/30 bg-primary/5 p-3 text-xs text-muted-foreground">
        {mode === "watch"
          ? "Connect a Ledger, Tangem or other cold wallet by its 0.0 account ID or 0x address. No keys or phrases are needed. Orion tracks balances, tokens and staking rewards, and prepares unsigned payments for your device to sign."
          : "Face ID / fingerprint signing works once the wallet's key is saved on this device."}
      </p>
      {mode === "create" && <Create onPending={setPending} />}
      {mode === "import" && <Import onDone={done} startWithEmail={restore === "email"} />}
      {mode === "watch" && <BindAccount onBind={done} />}
    </Shell>
  );
}

function Passphrase({ onSubmit, busy, cta }: { onSubmit: (p: string) => Promise<() => void>; busy: boolean; cta: string }) {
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

function Create({ onPending }: { onPending: (k: StoredKey) => void }) {
  const [w, setW] = useState<Awaited<ReturnType<typeof generateWallet>> | null>(null);
  const [wrote, setWrote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveErr, setSaveErr] = useState("");

  if (!w)
    return (
      <Panel>
        <SetupProgress steps={CREATE_STEPS} current={0} note="Under 2 min" />
        <Label>New Hedera wallet</Label>
        <p className="text-sm text-muted-foreground">
          Your Hedera account activates automatically the moment it receives its first HBAR — no sign-up or approval needed.
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          Your key is created on this device and never leaves it.
        </p>
        <Button className="mt-4 min-h-11 w-full" disabled={busy} onClick={async () => {
          if (busy) return;
          setBusy(true); setSaveErr("");
          try { setW(await generateWallet()); }
          catch (e) { setSaveErr(e instanceof Error ? e.message : "Could not create your wallet. Please try again."); }
          finally { setBusy(false); }
        }}>{busy ? "Creating wallet…" : "Create wallet"}</Button>
        {saveErr && <p role="alert" className="mt-3 text-sm text-destructive">{saveErr}</p>}
      </Panel>
    );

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
            const meta = { publicKey: w.publicKey, evm: w.evm, accountId: null, kind: "ecdsa" as const, codeLength: /^\d+$/.test(p) ? p.length : undefined };
            await saveKeystore(w.privHex, p, meta);
            markPhraseVerified(w.publicKey);
            return () => onPending(meta);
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

function AwaitFunding({ k, onFound }: { k: StoredKey; onFound: (id: string) => void }) {
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  const [showBuy, setShowBuy] = useState(false);
  useEffect(() => {
    let live = true;
    const tick = async () => {
      try {
        const id = await findAccountByEvm(k.evm);
        setErr("");
        if (id && live) { await setKeystoreAccount(id); onFound(id); }
      } catch (e) { setErr((e as Error).message); }
    };
    tick();
    const t = setInterval(tick, 8000);
    return () => { live = false; clearInterval(t); };
  }, [k.evm, onFound]);

  return (
    <Panel>
      <Label>Add HBAR to activate your wallet</Label>
      <p className="mb-3 text-xs text-muted-foreground">
        Your Hedera account activates automatically the moment it receives its first HBAR — no sign-up or approval needed.
      </p>
      <div className="flex justify-center rounded-md bg-foreground p-3">
        <QRCodeSVG value={k.evm} size={150} bgColor="transparent" fgColor="oklch(0.08 0.012 310)" />
      </div>
      <p className="mt-4 break-all font-mono text-sm">{k.evm}</p>
      <button
        type="button"
        className="btn-ghost mt-2 flex w-full items-center justify-center gap-1.5 py-2 text-xs"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(k.evm);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            setCopied(false);
          }
        }}
      >
        {copied ? <Check size={14} /> : <Copy size={14} />}
        {copied ? "Address copied" : "Copy address"}
      </button>
      <p className="mt-4 text-xs text-muted-foreground">
        Send HBAR to this address from another Hedera wallet (or an exchange that supports Hedera 0x addresses). Your 0.0 account number appears here automatically as soon as the first HBAR arrives.
      </p>
      <p className="mt-3 text-sm text-signal">{err || "Waiting for your first HBAR…"}</p>
      <div className="mt-4 border-t border-border pt-3">
        <button
          type="button"
          className="text-xs font-medium text-primary underline-offset-4 hover:underline"
          onClick={() => setShowBuy((v) => !v)}
        >
          {showBuy ? "Hide places to buy HBAR" : "Don't have HBAR yet? See where to buy"}
        </button>
        {showBuy && (
          <div className="mt-2 space-y-2 rounded-lg bg-secondary/40 p-3 text-xs text-muted-foreground">
            <p>Buy HBAR on an exchange or wallet that supports Hedera 0x addresses, then send it to the address above.</p>
            <ul className="flex flex-wrap gap-2 pt-1">
              {EXCHANGES.slice(0, 4).map((ex) => (
                <li key={ex.id}>
                  <a
                    href={ex.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-foreground transition-colors hover:border-primary"
                  >
                    {ex.name}
                    <ExternalLink size={11} />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Panel>
  );
}

type Found = ImportCandidate & { id: string };

function Import({ onDone, startWithEmail = false }: { onDone: (id: string) => void; startWithEmail?: boolean }) {
  const [emailRestore, setEmailRestore] = useState(false);
  useEffect(() => setEmailRestore(!isNativeApp()), []);
  const [method, setMethod] = useState<"phrase" | "backup" | "email">(startWithEmail ? "email" : "phrase");
  const [input, setInput] = useState("");
  const [backupJson, setBackupJson] = useState("");
  const [backupPass, setBackupPass] = useState("");
  const [restoredFromBackup, setRestoredFromBackup] = useState(false);
  const [found, setFound] = useState<Found[] | null>(null);
  const [pick, setPick] = useState<Set<string>>(new Set());
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const lookup = async () => {
    setErr(""); setBusy(true);
    try {
      const cands = await importWallet(input);
      const hits = await Promise.all(cands.map(async (c) => ({ ...c, id: await findAccountByKey(c.publicKey) })));
      const seen = new Set<string>();
      const list = hits.filter((h): h is Found => !!h.id && !seen.has(h.id) && !!seen.add(h.id));
      if (!list.length) setErr("No Hedera account was found for this recovery phrase or key.");
      else { setRestoredFromBackup(false); setFound(list); setPick(new Set(list.map((l) => l.id))); }
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };

  const unlockBackup = async () => {
    setErr(""); setBusy(true);
    try {
      const dec = await decryptEncryptedBackup(backupJson, backupPass);
      const resolvedId = dec.accountId || (await findAccountByKey(dec.publicKey));
      if (!resolvedId) {
        setErr("Backup unlocked, but no active Hedera account was found for this key yet.");
        return;
      }
      const hit: Found = { privHex: dec.privHex, publicKey: dec.publicKey, evm: dec.evm || null, kind: dec.kind, id: resolvedId };
      setRestoredFromBackup(true);
      setFound([hit]);
      setPick(new Set([resolvedId]));
      setBackupPass("");
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };

  const chosen = found?.filter((f) => pick.has(f.id)) ?? [];
  return (
    <Panel>
      <SetupProgress steps={IMPORT_STEPS} current={found ? 1 : 0} note="Under 2 min" />
      <Label>Connect an existing wallet</Label>
      {!found ? (
        <>
          <div className={`mb-3 grid gap-2 ${emailRestore ? "grid-cols-3" : "grid-cols-2"}`}>
            <button type="button" onClick={() => { setMethod("phrase"); setErr(""); }} className={`btn-ghost py-2 text-xs ${method === "phrase" ? "border-primary text-primary" : ""}`}>
              Recovery phrase / key
            </button>
            <button type="button" onClick={() => { setMethod("backup"); setErr(""); }} className={`btn-ghost py-2 text-xs ${method === "backup" ? "border-primary text-primary" : ""}`}>
              Encrypted backup file
            </button>
            {emailRestore && <button type="button" onClick={() => { setMethod("email"); setErr(""); }} className={`btn-ghost py-2 text-xs ${method === "email" ? "border-primary text-primary" : ""}`}>
              Email backup
            </button>}
          </div>
          {method === "phrase" ? (
            <>
              <WordBoxes onChange={setInput} />
              <p className="mt-2 text-xs text-muted-foreground">Read only on this device. Never sent anywhere. Phrases are checked for up to {SCAN_INDEXES} accounts of each key type.</p>
              <button className="btn mt-4 w-full" disabled={!input.trim() || busy} onClick={lookup}>
                {busy ? "Looking up accounts…" : "Find my Hedera accounts"}
              </button>
            </>
          ) : method === "email" && emailRestore ? (
            <EmailRestore onPick={(json) => { setBackupJson(json); setErr(""); setMethod("backup"); }} />
          ) : (
            <div className="space-y-3">
              <label className="block text-xs text-muted-foreground">
                <span>Choose your Orion encrypted backup file (.json)</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  className="field mt-1.5 text-xs"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setBackupJson(await file.text());
                    setErr("");
                  }}
                />
              </label>
              <textarea
                className="field h-20 font-mono text-[11px]"
                aria-label="Encrypted backup JSON"
                placeholder="Or paste your encrypted backup JSON here"
                value={backupJson}
                onChange={(e) => { setBackupJson(e.target.value); setErr(""); }}
              />
              <input
                type="password"
                className="field"
                aria-label="Backup passphrase"
                placeholder="Backup passphrase"
                value={backupPass}
                onChange={(e) => { setBackupPass(e.target.value); setErr(""); }}
              />
              <p className="text-xs text-muted-foreground">Decrypted entirely on this device. Orion never sees your backup file or passphrase.</p>
              <button type="button" className="btn w-full" disabled={!backupJson.trim() || !backupPass || busy} onClick={unlockBackup}>
                {busy ? "Decrypting backup…" : "Unlock encrypted backup"}
              </button>
            </div>
          )}
          {err && <p className="mt-3 text-sm text-destructive">{err}</p>}
        </>
      ) : (
        <>
          <p className="mb-2 text-xs text-success">{found.length === 1 ? "Found 1 Hedera account." : `Found ${found.length} Hedera accounts. Pick which to add.`}</p>
          <ul className="mb-3 space-y-2">
            {found.map((f) => (
              <li key={f.id}>
                <label className="flex items-center gap-3 rounded-xl border border-border/60 p-3 text-sm">
                  <input type="checkbox" checked={pick.has(f.id)} onChange={(e) => {
                    const n = new Set(pick); if (e.target.checked) n.add(f.id); else n.delete(f.id); setPick(n);
                  }} />
                  <span className="font-mono tnum">{f.id}</span>
                  <span className="ml-auto text-[11px] text-muted-foreground">
                    {f.kind === "ecdsa" ? "ECDSA" : "Ed25519"}{f.index === undefined ? " · legacy" : ` · #${f.index}`}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {chosen.length > 0 && <Passphrase busy={busy} cta={chosen.length > 1 ? `Save ${chosen.length} keys on this device` : "Save key on this device"} onSubmit={async (p) => {
            setBusy(true);
            try {
              // Save the first pick last so it becomes the active wallet.
              for (const f of [...chosen].reverse()) {
                await saveKeystore(f.privHex, p, { publicKey: f.publicKey, evm: f.evm ?? "", accountId: f.id, kind: f.kind, codeLength: /^\d+$/.test(p) ? p.length : undefined });
                if (restoredFromBackup) markEncryptedBackupSaved(f.publicKey);
              }
              return () => onDone(chosen[0]!.id);
            } finally { setBusy(false); }
          }} />}
        </>
      )}
    </Panel>
  );
}

function WordBoxes({ onChange }: { onChange: (v: string) => void }) {
  const [kind, setKind] = useState<12 | 24 | "key">(24);
  const [words, setWords] = useState<string[]>(Array(24).fill(""));
  const [key, setKey] = useState("");
  const n = kind === "key" ? 0 : kind;
  const update = (w: string[]) => { setWords(w); onChange(w.slice(0, n).every(Boolean) ? w.slice(0, n).join(" ") : ""); };
  const setAt = (i: number, v: string) => {
    const parts = v.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (parts.length > 1) {
      // Pasted a whole phrase: spread it across the boxes.
      const len = parts.length === 12 ? 12 : 24;
      if (parts.length === 12 || parts.length === 24) setKind(len);
      const w = Array(24).fill(""); parts.slice(0, 24).forEach((p, j) => (w[j] = p));
      setWords(w); onChange(parts.length === 12 || parts.length === 24 ? parts.join(" ") : "");
      return;
    }
    const w = [...words]; w[i] = v.trim().toLowerCase(); update(w);
  };
  return (
    <>
      <div className="mb-3 grid grid-cols-3 gap-2">
        {([12, 24, "key"] as const).map((k) => (
          <button key={k} className={`btn-ghost py-2 text-xs ${kind === k ? "border-primary text-primary" : ""}`}
            onClick={() => { setKind(k); onChange(k === "key" ? key.trim() : words.slice(0, k).every(Boolean) ? words.slice(0, k).join(" ") : ""); }}>
            {k === "key" ? "Private key" : `${k} words`}
          </button>
        ))}
      </div>
      {kind === "key" ? (
        <input type="password" className="field font-mono text-xs" placeholder="Private key" value={key} autoComplete="off"
          onChange={(e) => { setKey(e.target.value); onChange(e.target.value.trim()); }} />
      ) : (
        <ol className="grid grid-cols-3 gap-2">
          {Array.from({ length: n }, (_, i) => (
            <li key={i} className="flex items-center gap-1 rounded-md bg-graphite px-2">
              <span className="w-5 shrink-0 text-right text-[10px] text-muted-foreground tnum">{i + 1}</span>
              <input className="w-full min-w-0 bg-transparent py-2 font-mono text-xs outline-none" value={words[i]}
                autoComplete="off" autoCapitalize="none" spellCheck={false} aria-label={`Word ${i + 1}`}
                onChange={(e) => setAt(i, e.target.value)}
                onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); (e.currentTarget.closest("li")?.nextElementSibling?.querySelector("input") as HTMLInputElement | null)?.focus(); } }} />
            </li>
          ))}
        </ol>
      )}
      <p className="mt-2 text-xs text-muted-foreground">Tip: paste your whole phrase into box 1 and it fills every box.</p>
    </>
  );
}
