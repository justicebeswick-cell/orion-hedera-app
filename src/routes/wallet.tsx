import { FundingBackupGate } from "@/components/funding-backup-gate";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Shell, Panel, Label, BindAccount } from "@/components/aurion";
import { useAccount } from "@/lib/account";
import {
  importWallet, saveKeystore, readKeystoreMeta, setKeystoreAccount,
  findAccountByKey, findAccountByEvm, clearKeystore, SCAN_INDEXES, type StoredKey, type ImportCandidate,
} from "@/lib/keystore";
import { EXCHANGES } from "@/lib/exchanges";
import { decryptEncryptedBackup, markEncryptedBackupSaved } from "@/lib/recovery";
import { CREATE_STEPS, CreateWallet, Passphrase, SetupProgress } from "@/components/wallet-create";
import { ExternalLink, Check, Copy, FlaskConical } from "lucide-react";
import { EmailRestore, VerifiedEmailCard } from "@/components/verified-email";
import { isNativeApp } from "@/lib/native";

export const Route = createFileRoute("/wallet")({
  validateSearch: (search: Record<string, unknown>): { restore?: "email"; setup?: "email" } => (search["restore"] === "email" ? { restore: "email" } : search["setup"] === "email" ? { setup: "email" } : {}),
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

const IMPORT_STEPS = ["Find wallet", "Protect"] as const;

function Wallet() {
  const { restore, setup } = Route.useSearch();
  const [mode, setMode] = useState<Mode>(restore === "email" ? "import" : "create");
  const [emailRestore, setEmailRestore] = useState(restore === "email");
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
        <div className="mt-4"><VerifiedEmailCard meta={pending} returnPath="/wallet" title="Linked email" /></div>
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
      {mode === "create" && <CreateWallet onPending={setPending} startWithEmail={setup === "email"} onRestore={() => { setEmailRestore(true); setMode("import"); }} />}
      {mode === "create" && <div className="mt-6 border-t border-border pt-5 text-center">
        <Link to="/demo" className="btn-ghost flex w-full items-center justify-center gap-2 py-3 text-sm"><FlaskConical size={17} aria-hidden="true" />Explore testnet wallet</Link>
        <p className="mt-2 text-xs text-muted-foreground">Try Orion with free test HBAR before creating your real wallet.</p>
      </div>}
      {mode === "import" && <Import onDone={done} startWithEmail={emailRestore} />}
      {mode === "watch" && <BindAccount onBind={done} />}
    </Shell>
  );
}

function AwaitFunding({ k, onFound }: { k: StoredKey; onFound: (id: string) => void }) {
  const nativeKey = k.kind === "ed25519";
  const activationValue = nativeKey ? k.publicKey : k.evm;
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  const [showBuy, setShowBuy] = useState(false);
  useEffect(() => {
    let live = true;
    const tick = async () => {
      try {
        const id = nativeKey ? await findAccountByKey(k.publicKey) : await findAccountByEvm(k.evm);
        setErr("");
        if (id && live) { await setKeystoreAccount(id); onFound(id); }
      } catch (e) { setErr((e as Error).message); }
    };
    tick();
    const t = setInterval(tick, 8000);
    return () => { live = false; clearInterval(t); };
  }, [k.evm, k.publicKey, nativeKey, onFound]);

  return (
    <FundingBackupGate publicKey={k.publicKey}><Panel>
      <Label>{nativeKey ? "Activate your Ed25519 wallet" : "Add HBAR to activate your wallet"}</Label>
      <p className="mb-3 text-xs text-muted-foreground">
        {nativeKey ? "Have an existing funded Hedera account create a mainnet account with the public key below. This is a public key, not a payment address. Do not send HBAR to it." : "Your Hedera account activates automatically the moment it receives its first HBAR — no sign-up or approval needed."}
      </p>
      <div className="flex justify-center rounded-md bg-foreground p-3">
        <QRCodeSVG value={activationValue} size={150} bgColor="transparent" fgColor="oklch(0.08 0.012 310)" />
      </div>
      <p className="mt-4 break-all font-mono text-sm">{activationValue}</p>
      <button
        type="button"
        className="btn-ghost mt-2 flex w-full items-center justify-center gap-1.5 py-2 text-xs"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(activationValue);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            setCopied(false);
          }
        }}
      >
        {copied ? <Check size={14} /> : <Copy size={14} />}
        {copied ? nativeKey ? "Public key copied" : "Address copied" : nativeKey ? "Copy public key" : "Copy address"}
      </button>
      <p className="mt-4 text-xs text-muted-foreground">
        {nativeKey ? "Orion checks Hedera for an account with this key. Once it is created, your 0.0 account number appears automatically. Ed25519 does not have an EVM address." : "Send HBAR to this address from another Hedera wallet (or an exchange that supports Hedera 0x addresses). Your 0.0 account number appears here automatically as soon as the first HBAR arrives."}
      </p>
      <p className="mt-3 text-sm text-signal">{err || (nativeKey ? "Waiting for your Hedera account…" : "Waiting for your first HBAR…")}</p>
      {!nativeKey && <div className="mt-4 border-t border-border pt-3">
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
      </div>}
    </Panel></FundingBackupGate>
  );
}

type Found = ImportCandidate & { id: string; phrase?: string };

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
      const typed = input.trim().toLowerCase().split(/\s+/).filter(Boolean);
      // Typed recovery words are kept (locked) with the wallet so Settings can show them later.
      const words = typed.length === 12 || typed.length === 24 ? typed.join(" ") : null;
      const list = hits.filter((h): h is typeof h & { id: string } => !!h.id && !seen.has(h.id) && !!seen.add(h.id)).map((h): Found => (words ? { ...h, phrase: words } : h));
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
      const hit: Found = { privHex: dec.privHex, publicKey: dec.publicKey, evm: dec.evm || null, kind: dec.kind, id: resolvedId, ...(dec.phrase ? { phrase: dec.phrase } : {}) };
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
                await saveKeystore(f.privHex, p, { publicKey: f.publicKey, evm: f.evm ?? "", accountId: f.id, kind: f.kind, codeLength: /^\d+$/.test(p) ? p.length : undefined }, f.phrase ?? null);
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
