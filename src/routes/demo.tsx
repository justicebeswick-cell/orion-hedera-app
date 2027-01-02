import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, Check, Copy, ExternalLink, FlaskConical, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AurionLogo } from "@/components/aurion";
import {
  checkDemoSend, demoHashscan, demoSend, forgetDemoKey, getDemoAccount, getDemoEvents, loadDemoKey,
  TESTNET, TESTNET_FAUCET, type DemoKey,
} from "@/lib/testnet-demo";

export const Route = createFileRoute("/demo")({
  head: () => ({
    meta: [
      { title: "Practice wallet on Hedera testnet — Orion" },
      { name: "description", content: "Try Orion with free test HBAR on Hedera's test network. Receive, send and see a real receipt without risking anything." },
      { property: "og:title", content: "Practice wallet on Hedera testnet — Orion" },
      { property: "og:description", content: "Try Orion with free test HBAR on Hedera's test network. Receive, send and see a real receipt without risking anything." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DemoPage,
});

const hbar = (tinybars: number) => (tinybars / 1e8).toLocaleString("en-US", { maximumFractionDigits: 4 });

function DemoPage() {
  const [key, setKey] = useState<DemoKey | null>(null);
  const [keyErr, setKeyErr] = useState("");
  useEffect(() => { loadDemoKey().then(setKey).catch(() => setKeyErr("This browser could not create a practice wallet. Try again over a secure connection.")); }, []);
  return (
    <main className="demo-page">
      <header className="demo-top">
        <Link data-back to="/" className="demo-back" aria-label="Leave the practice wallet"><ArrowLeft size={18} />Exit</Link>
        <span className="demo-badge"><FlaskConical size={13} aria-hidden="true" />Hedera testnet</span>
      </header>
      <div className="demo-hero">
        <AurionLogo className="h-16 w-16" sizes="64px" crisp />
        <h1>Practice wallet</h1>
        <p>A real Hedera wallet on the test network. Receive and send free test HBAR, and see genuine receipts, with nothing of value at stake.</p>
      </div>
      {keyErr && <p role="alert" className="demo-card text-sm text-destructive">{keyErr}</p>}
      {key ? <DemoWallet key={key.evm} wallet={key} onReset={() => { forgetDemoKey(); setKey(null); void loadDemoKey().then(setKey); }} /> : !keyErr && <div className="demo-card h-40 animate-pulse" role="status" aria-label="Preparing your practice wallet" />}
      <p className="demo-foot">Test HBAR has no value and cannot be exchanged. Your real Orion wallet, if you have one, is not used or changed here.</p>
    </main>
  );
}

function DemoWallet({ wallet, onReset }: { wallet: DemoKey; onReset: () => void }) {
  const client = useQueryClient();
  const account = useQuery({ queryKey: ["demo-account", wallet.evm], queryFn: () => getDemoAccount(wallet.evm), refetchInterval: 5000 });
  const id = account.data?.id ?? null;
  const events = useQuery({ queryKey: ["demo-events", id], queryFn: () => getDemoEvents(id!), enabled: !!id, refetchInterval: 8000 });
  const [copied, setCopied] = useState(false);
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const balance = (account.data?.tinybars ?? 0) / 1e8;
  const problem = id ? checkDemoSend(to, amount, balance, id) : null;

  const copy = async () => {
    try { await navigator.clipboard.writeText(wallet.evm); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* select and copy by hand */ }
  };
  const send = async () => {
    if (!id || problem) return;
    setBusy(true); setErr(""); setSent(null);
    try {
      const tx = await demoSend(wallet, id, to, amount);
      setSent(tx); setReview(false); setTo(""); setAmount("");
      await Promise.all([client.invalidateQueries({ queryKey: ["demo-account", wallet.evm] }), client.invalidateQueries({ queryKey: ["demo-events", id] })]);
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <>
      <section className="demo-card demo-balance" aria-label="Practice balance">
        <p className="demo-eyebrow">{id ? `Practice account ${id}` : "Waiting for your first test HBAR"}</p>
        <p className="demo-amount"><span>{hbar(account.data?.tinybars ?? 0)}</span><small>test ℏ</small></p>
        {account.isError && <p role="alert" className="text-xs text-destructive">{account.error.message}</p>}
      </section>

      <section className="demo-card" aria-label="Receive test HBAR">
        <h2><ArrowDownLeft size={17} aria-hidden="true" />{id ? "Receive more" : "Step 1 · Get free test HBAR"}</h2>
        <p className="demo-copy">Copy your practice address, open Hedera's free faucet and paste it there. Your balance appears here within a few seconds.</p>
        <div className="demo-address"><code>{wallet.evm}</code><Button variant="ghost" size="icon" aria-label="Copy practice address" onClick={() => void copy()}>{copied ? <Check size={17} /> : <Copy size={17} />}</Button></div>
        <Button asChild className="mt-3 w-full"><a href={TESTNET_FAUCET} target="_blank" rel="noopener noreferrer">Open Hedera's faucet<ExternalLink size={15} /></a></Button>
        {!id && <p role="status" className="demo-wait"><span className="demo-pulse" aria-hidden="true" />Watching the test network for your HBAR…</p>}
      </section>

      {id && <section className="demo-card" aria-label="Send test HBAR">
        <h2><ArrowUpRight size={17} aria-hidden="true" />Send</h2>
        {!review ? <>
          <label className="demo-field"><span>To</span><input className="field" inputMode="decimal" placeholder="0.0.1234" aria-label="Recipient account" value={to} onChange={(e) => { setTo(e.target.value); setErr(""); }} /></label>
          <label className="demo-field"><span>Amount</span><input className="field" inputMode="decimal" placeholder="1" aria-label="Amount in test HBAR" value={amount} onChange={(e) => { setAmount(e.target.value); setErr(""); }} /></label>
          {(to || amount) && problem && <p role="alert" className="text-xs text-destructive">{problem}</p>}
          <Button className="mt-3 w-full" disabled={!!problem} onClick={() => setReview(true)}>Review</Button>
        </> : <>
          <dl className="demo-review">
            <div><dt>You send</dt><dd>{amount} test ℏ</dd></div>
            <div><dt>To</dt><dd>{to.trim()}</dd></div>
            <div><dt>From</dt><dd>{id}</dd></div>
            <div><dt>Network</dt><dd>{TESTNET.label}</dd></div>
            <div><dt>Network fee</dt><dd>Less than 0.01 test ℏ</dd></div>
          </dl>
          <div className="mt-3 flex gap-2">
            <Button className="flex-1" disabled={busy} onClick={() => void send()}>{busy ? "Sending…" : "Send on testnet"}</Button>
            <Button variant="ghost" disabled={busy} onClick={() => setReview(false)}>Back</Button>
          </div>
        </>}
        {err && <p role="alert" className="mt-2 text-xs text-destructive">{err}</p>}
        {sent && <p role="status" className="demo-sent"><Sparkles size={15} aria-hidden="true" />Confirmed by Hedera. <a href={demoHashscan(sent)} target="_blank" rel="noopener noreferrer">View the receipt on HashScan ↗</a></p>}
      </section>}

      {id && <section className="demo-card" aria-label="Recent practice activity">
        <h2>Recent activity</h2>
        {events.isPending ? <div className="h-12 animate-pulse rounded-xl bg-secondary" /> : events.isError ? <p role="alert" className="text-xs text-destructive">{events.error.message}</p> : events.data.length === 0 ? <p className="demo-copy">Nothing yet.</p> : (
          <ul className="demo-events">
            {events.data.map((e) => (
              <li key={e.id}>
                <span className="demo-event-icon">{e.amount >= 0 ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}</span>
                <span className="min-w-0 flex-1"><span className="block text-sm text-foreground">{e.amount >= 0 ? "Received" : "Sent"}{!e.ok && " · failed"}</span><span className="block truncate text-xs text-muted-foreground">{new Date(e.at).toLocaleString()}{e.other ? ` · ${e.other}` : ""}</span></span>
                <a className="tnum text-sm" href={demoHashscan(e.id)} target="_blank" rel="noopener noreferrer" aria-label={`Receipt for ${hbar(Math.abs(e.amount))} test HBAR`}>{e.amount >= 0 ? "+" : "−"}{hbar(Math.abs(e.amount))} ℏ</a>
              </li>
            ))}
          </ul>
        )}
      </section>}

      <div className="demo-actions">
        <Button asChild variant="secondary"><Link to="/wallet">Create my real wallet</Link></Button>
        <Button variant="ghost" onClick={() => { if (confirm("Start over with a new practice wallet? Any test HBAR in this one is left behind.")) onReset(); }}>Start over</Button>
      </div>
    </>
  );
}
