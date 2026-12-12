import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, FlaskConical, Link2, ShieldCheck } from "lucide-react";
import { Shell, Panel } from "@/components/aurion";
import { Button } from "@/components/ui/button";
import { CrossChainTools } from "@/components/cross-chain-tools";

const TESTNET_MIRROR = "https://testnet.mirrornode.hedera.com";
const ROUTER_ID = "0.0.10806974";
const DEMO = "https://clprouter-demo.doyoka-platform.workers.dev/";
const SOURCE = "https://github.com/ColdAI-org/clprouter";

type Observation = { block: number; timestamp: string; contract: string };

export function CrossChain({ view = "routes", onView }: { view?: string; onView?: (view: string) => void }) {
  const [testing, setTesting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Observation | null>(null);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const checkTestnet = async () => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true); setResult(null); setError("");
    try {
      const responses = await Promise.all([
        fetch(`${TESTNET_MIRROR}/api/v1/blocks?limit=1&order=desc`, { signal: controller.signal, cache: "no-store" }),
        fetch(`${TESTNET_MIRROR}/api/v1/contracts/${ROUTER_ID}`, { signal: controller.signal, cache: "no-store" }),
      ]);
      if (responses.some((response) => !response.ok)) throw new Error("unavailable");
      const [blocks, contract] = await Promise.all(responses.map((response) => response.json()));
      const block = blocks?.blocks?.[0];
      if (!Number.isSafeInteger(block?.number) || typeof block?.timestamp?.to !== "string" || !/^\d+\.\d+$/.test(block.timestamp.to) || contract?.contract_id !== ROUTER_ID || contract?.deleted !== false) throw new Error("unavailable");
      setResult({ block: block.number, timestamp: block.timestamp.to, contract: contract.contract_id });
    } catch {
      if (!controller.signal.aborted) setError("Testnet checks are unavailable. No funds moved. Try again later.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
      request.current = null;
    }
  };

  return <Shell title="Cross Chain">
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="space-y-3">
        <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">CLPR · Testnet playground</p>
        <h1 className="text-3xl font-semibold">Cross Chain</h1>
        <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">A separate space to explore cross-ledger tools, while your Orion wallet stays on Hedera mainnet.</p>
      </div>
      <div role="note" aria-label="Testnet safety" className="rounded-2xl border border-primary/40 bg-primary/10 p-4">
        <p className="font-semibold">TESTNET ONLY · DO NOT ROUTE REAL VALUE</p>
        <p className="mt-1 text-sm text-muted-foreground">Live testnet reads, clearly labeled practice flows. Your real HBAR wallet is never used. Mainnet routing stays disabled.</p>
      </div>
      <CrossChainTools view={view} onView={onView} />
      <Panel className="space-y-4">
        <div className="flex items-center gap-3"><ShieldCheck size={20} className="shrink-0 text-primary" /><h2 className="text-lg font-medium">Your live wallet stays unchanged</h2></div>
        <p className="text-sm leading-relaxed text-muted-foreground">This section does not connect your wallet, request signatures, access keys or move funds. CLPRouter is experimental, testnet-only and not externally audited. Never use real funds or your Orion recovery phrase in a test tool.</p>
      </Panel>
      <Panel className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-lg font-medium"><FlaskConical size={20} className="text-primary" />Testnet workspace</h2><span className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">Test funds only</span></div>
        <p className="text-sm leading-relaxed text-muted-foreground">Check Hedera testnet and inspect the documented CLPRouter deployment. Explore route planning in the separate CLPRouter demo; its sample or measured figures are not live quotes.</p>
        {!testing ? <Button className="w-full sm:w-auto" onClick={() => setTesting(true)}>Open testnet workspace</Button> : <div className="space-y-4 border-t border-border pt-4">
          <p className="text-sm" role="status">Testnet workspace open · read-only · no wallet connected</p>
          <Button className="w-full sm:w-auto" disabled={busy} onClick={checkTestnet}>{busy ? "Checking testnet…" : "Check testnet deployment"}</Button>
          {result && <div role="status" className="space-y-2 rounded-xl border border-border bg-secondary/40 p-4 text-sm">
            <p className="font-medium">Testnet mirror responded · documented router found</p>
            <p className="break-words text-muted-foreground">Latest returned block: {result.block.toLocaleString("en-US")}<br />Consensus timestamp: {result.timestamp}<br />Router: {result.contract}</p>
            <p className="text-xs leading-relaxed text-muted-foreground">This confirms public testnet records only, not a working CLPR channel, verified contract code, a completed transfer or mainnet readiness.</p>
          </div>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="outline" className="h-auto min-h-11 whitespace-normal"><a href={DEMO} target="_blank" rel="noopener noreferrer">Open external CLPRouter demo <ArrowUpRight size={16} /></a></Button>
            <Button asChild variant="ghost"><a href={`https://hashscan.io/testnet/contract/${ROUTER_ID}`} target="_blank" rel="noopener noreferrer">Inspect testnet router <ArrowUpRight size={16} /></a></Button>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">The demo opens outside Orion and is operated by a third party. Use a separate test wallet if a tool asks for one. Native CLPR messaging and settlement are not yet integrated into Orion.</p>
        </div>}
      </Panel>
      <Panel className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-lg font-medium"><Link2 size={20} className="text-primary" />Mainnet preparation</h2><span className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">Not enabled</span></div>
        <p className="text-sm leading-relaxed text-muted-foreground">CLPR is the protocol; CLPRouter is an application built on it. Mainnet activation will require verified support, not just deployed testnet contracts.</p>
        <ul className="space-y-3 text-sm text-muted-foreground">
          <li>Official CLPR mainnet support, verified deployments, supported routes and contract code.</li>
          <li>Independent audit and resolution of security findings.</li>
          <li>Reliable proof delivery, return receipts, settlement and refunds.</li>
          <li>Separate test-wallet signing, clear fee previews and end-to-end checks before any real-value integration.</li>
        </ul>
        <Button disabled className="w-full sm:w-auto">Mainnet cross-chain transfers unavailable</Button>
        <div><a className="inline-flex items-center gap-1 text-sm text-primary underline underline-offset-4" href={SOURCE} target="_blank" rel="noopener noreferrer">CLPRouter source & deployment limitations <ArrowUpRight size={14} /></a></div>
      </Panel>
    </div>
  </Shell>;
}