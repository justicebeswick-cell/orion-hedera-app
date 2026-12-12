import { useState } from "react";
import { ArrowRight, Route, Wallet, Receipt, FlaskConical, ShieldCheck } from "lucide-react";
import { Panel } from "@/components/aurion";
import { Button } from "@/components/ui/button";

const MIRROR = "https://testnet.mirrornode.hedera.com";
const tabs = [{ id: "routes", label: "Routes", icon: Route }, { id: "wallet", label: "Test wallet", icon: Wallet }, { id: "receipts", label: "Receipts", icon: Receipt }, { id: "practice", label: "Practice", icon: FlaskConical }, { id: "readiness", label: "Mainnet readiness", icon: ShieldCheck }];

export function CrossChainTools({ view, onView }: { view: string; onView?: ((view: string) => void) | undefined }) {
  const active = tabs.some((t) => t.id === view) ? view : "routes";
  const [account, setAccount] = useState("");
  const [tx, setTx] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [wallet, setWallet] = useState<{ id: string; hbar: string; activity: { name: string; result: string; timestamp: string }[] } | null>(null);
  const [receipt, setReceipt] = useState<{ result: string; name: string; timestamp: string } | null>(null);
  const [reverse, setReverse] = useState(false);
  const [step, setStep] = useState(0);
  const [amount, setAmount] = useState("");
  const [recipient, setRecipient] = useState("");
  const readWallet = async () => {
    setError(""); setWallet(null);
    if (!/^0\.0\.\d{1,10}$/.test(account.trim())) { setError("Enter a testnet account like 0.0.1234."); return; }
    setBusy(true);
    try {
      const id = account.trim();
      const [a, t] = await Promise.all([fetch(`${MIRROR}/api/v1/accounts/${id}?transactions=false`, { cache: "no-store" }), fetch(`${MIRROR}/api/v1/transactions?account.id=${id}&limit=5&order=desc`, { cache: "no-store" })]);
      if (!a.ok || !t.ok) throw new Error();
      const data = await a.json(); const activity = await t.json();
      if (data.account !== id || !Number.isFinite(data.balance?.balance) || !Array.isArray(activity.transactions)) throw new Error();
      setWallet({ id, hbar: (data.balance.balance / 1e8).toLocaleString("en-US", { maximumFractionDigits: 8 }), activity: activity.transactions.map((x: { name: string; result: string; consensus_timestamp: string }) => ({ name: x.name, result: x.result, timestamp: x.consensus_timestamp })) });
    } catch { setError("Testnet account unavailable. Check the ID and try again. Your live wallet was not accessed."); }
    finally { setBusy(false); }
  };
  const readReceipt = async () => {
    setError(""); setReceipt(null);
    if (!/^\d+\.\d{1,9}$/.test(tx.trim())) { setError("Enter a testnet consensus timestamp, such as 1790851318.972556105."); return; }
    setBusy(true);
    try {
      const r = await fetch(`${MIRROR}/api/v1/transactions?timestamp=${encodeURIComponent(tx.trim())}&limit=1`, { cache: "no-store" });
      if (!r.ok) throw new Error();
      const d = await r.json(); const t = d.transactions?.[0];
      if (!t || typeof t.result !== "string" || t.consensus_timestamp !== tx.trim()) throw new Error();
      setReceipt({ result: t.result, name: t.name, timestamp: t.consensus_timestamp });
    } catch { setError("No testnet receipt found for that timestamp. Nothing was submitted."); }
    finally { setBusy(false); }
  };
  return <div className="space-y-4">
    <div role="tablist" aria-label="Cross Chain tools" className="grid grid-cols-2 gap-2 sm:grid-cols-5">{tabs.map((t) => <Button key={t.id} role="tab" aria-selected={active === t.id} variant={active === t.id ? "default" : "outline"} className="h-auto min-h-12 whitespace-normal rounded-xl text-xs" onClick={() => { setError(""); onView?.(t.id); }}><t.icon size={16} />{t.label}</Button>)}</div>
    <Panel className="space-y-5">
      {active === "routes" && <>
        <div><p className="text-xs uppercase tracking-widest text-primary">Route explorer</p><h2 className="mt-2 text-2xl font-light">Two networks. One clear journey.</h2></div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-2xl border border-border bg-secondary/30 p-5"><div><p className="text-xs text-muted-foreground">FROM</p><p className="mt-1 font-medium">{reverse ? "Hedera testnet" : "Ethereum Sepolia"}</p></div><ArrowRight size={20} className="text-primary" /><div><p className="text-xs text-muted-foreground">TO</p><p className="mt-1 font-medium">{reverse ? "Ethereum Sepolia" : "Hedera testnet"}</p></div></div>
        <Button variant="outline" onClick={() => setReverse(!reverse)}>Reverse route</Button>
        <p role="status" className="text-sm">{reverse ? "Return proof unavailable in documented deployment · not executable" : "Documented testnet delivery · current channel liveness unverified"}</p>
        <p className="text-sm leading-relaxed text-muted-foreground">The published example delivered a Sepolia message to Hedera. It does not prove current service availability or completed settlement. Return proofs and committee updates remain prerequisites. No live quote is available.</p>
        <div className="grid gap-3 sm:grid-cols-3">{["Message delivery", "Settlement research", "Refund & expiry research"].map((x) => <div key={x} className="rounded-xl border border-border p-4"><p className="text-sm font-medium">{x}</p><p className="mt-2 text-xs text-muted-foreground">Testnet evidence only · not enabled for real funds</p></div>)}</div>
      </>}
      {active === "wallet" && <>
        <h2 className="text-xl font-medium">Inspect a test wallet</h2><p className="text-sm text-muted-foreground">Read any Hedera testnet account. This does not connect or change your Orion wallet.</p>
        <label className="block text-xs text-muted-foreground" htmlFor="cross-account">Testnet account ID</label><input id="cross-account" className="field" value={account} onChange={(e) => setAccount(e.target.value)} placeholder="0.0.1234" />
        <Button disabled={busy} onClick={readWallet}>{busy ? "Reading testnet…" : "Read testnet wallet"}</Button>
        {wallet && <div role="status" className="space-y-3"><p className="text-3xl font-light">{wallet.hbar} <span className="text-sm text-muted-foreground">test HBAR</span></p><p className="text-xs text-muted-foreground">Testnet account {wallet.id}</p><h3 className="font-medium">Recent testnet activity</h3>{wallet.activity.length ? wallet.activity.map((a, i) => <div key={`${a.timestamp}-${i}`} className="border-t border-border pt-3 text-sm"><p>{a.name} · {a.result}</p><p className="break-all text-xs text-muted-foreground">{a.timestamp}</p></div>) : <p className="text-sm text-muted-foreground">No recent testnet transactions.</p>}</div>}
      </>}
      {active === "receipts" && <>
        <h2 className="text-xl font-medium">Track a testnet receipt</h2><p className="text-sm text-muted-foreground">Look up a Hedera consensus timestamp. Transaction success is not proof of cross-chain settlement.</p>
        <label className="block text-xs text-muted-foreground" htmlFor="cross-timestamp">Testnet consensus timestamp</label><input id="cross-timestamp" className="field" value={tx} onChange={(e) => setTx(e.target.value)} placeholder="1790851318.972556105" />
        <Button disabled={busy} onClick={readReceipt}>{busy ? "Looking up receipt…" : "Look up testnet receipt"}</Button>
        {receipt && <div role="status" className="space-y-3 rounded-xl border border-border p-4"><p className="font-medium">Transaction result: {receipt.result}</p><p className="text-sm">{receipt.name}</p><p className="break-all text-xs text-muted-foreground">{receipt.timestamp}</p><p className="text-sm text-primary">Cross-chain settlement: not verified</p></div>}
      </>}
      {active === "practice" && <>
        <p className="text-xs uppercase tracking-widest text-primary">Simulation · no transaction or quote</p><h2 className="text-xl font-medium">Practice your cross-chain journey</h2>
        <ol className="grid grid-cols-3 gap-2 text-xs">{["Prepare", "Review", "Practice complete"].map((x, i) => <li key={x} className={`rounded-lg border p-3 ${step === i ? "border-primary text-primary" : "border-border text-muted-foreground"}`}>{i + 1}. {x}</li>)}</ol>
        {step === 0 && <><label className="block text-xs" htmlFor="practice-recipient">Practice recipient (Hedera testnet)</label><input id="practice-recipient" className="field" value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder="0.0.1234" /><label className="block text-xs" htmlFor="practice-amount">Practice amount (test units, not a conversion)</label><input id="practice-amount" className="field" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(",", "."))} placeholder="0.00" /><Button onClick={() => { if (!/^0\.0\.\d{1,10}$/.test(recipient) || !/^\d+(\.\d+)?$/.test(amount) || !Number.isFinite(Number(amount)) || Number(amount) <= 0) { setError("Enter a valid testnet recipient and a positive practice amount."); return; } setError(""); setStep(1); }}>Review practice flow</Button></>}
        {step === 1 && <><div className="rounded-xl border border-border p-4 text-sm"><p>Ethereum Sepolia → Hedera testnet</p><p className="mt-2">Practice recipient: {recipient}</p><p>Practice amount: {amount} test units</p><p className="mt-3 text-muted-foreground">No exchange rate, fees, signature, message delivery or funds transfer. This is a walkthrough only.</p></div><Button onClick={() => setStep(2)}>Complete simulation</Button></>}
        {step === 2 && <><p role="status" className="text-sm">Simulation complete. No funds moved and no on-chain receipt was created.</p><Button variant="outline" onClick={() => setStep(0)}>Start again</Button></>}
      </>}
      {active === "readiness" && <><h2 className="text-xl font-medium">Ready by evidence, not by a switch</h2><p className="text-sm text-muted-foreground">The same workspace can evolve when supported mainnet services are verified. Each gate remains pending; nothing auto-activates.</p><ul className="space-y-3">{["Official mainnet protocol and network support", "Independent audit of exact deployed versions", "Continuous proofs, return receipts and refunds", "Separate signer, fee previews and explicit approval", "End-to-end safety checks and owner launch approval"].map((x) => <li key={x} className="flex items-start gap-3 border-b border-border pb-3 text-sm"><span className="rounded-full border border-border px-2 text-xs text-muted-foreground">Pending</span><span>{x}</span></li>)}</ul><Button disabled>Mainnet routing disabled</Button></>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </Panel>
  </div>;
}