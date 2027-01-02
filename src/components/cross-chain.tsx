import { CROSS_CHAIN_ENABLED } from "@/lib/feature-flags";
import { useEffect, useState } from "react";
import { ArrowUpRight, ChevronDown, FlaskConical, Network, RotateCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

export const CLPROUTER_PLANNER_URL = "https://clprouter-demo.doyoka-platform.workers.dev/#planner";

/** The upstream browser planner is cross-origin and sandboxed away from Orion. */
export function CrossChain({ active = true }: { active?: boolean }) {
  const [hasOpened, setHasOpened] = useState(active);
  const [loaded, setLoaded] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (active) setHasOpened(true);
  }, [active]);

  const reload = () => {
    setLoaded(false);
    setRevision((value) => value + 1);
  };

  if (!CROSS_CHAIN_ENABLED) return <section aria-label="Cross Chain unavailable"><h2>Cross Chain</h2><p>The experimental planner is disabled. No wallet connection or signing is available.</p></section>;
  return (
    <section className="cross-chain-vault" aria-label="Cross Chain testnet">
      <div className="vault-tool-heading">
        <span className="vault-tool-icon"><Network size={22} /></span>
        <div><h2>Cross Chain</h2><p>Powered by CLPRRouter</p></div>
        <span className="vault-network">Testnet</span>
      </div>

      <div className="cross-chain-intro">
        <p className="cross-chain-eyebrow">One planner. Every network.</p>
        <h3>Cross-chain, without the complexity.</h3>
        <p>Choose your networks and explore a route with CLPRRouter, right here in Orion.</p>
      </div>

      <div role="note" aria-label="Testnet safety" className="cross-chain-warning">
        <FlaskConical size={19} aria-hidden="true" />
        <div><strong>Testnet only · never route real value</strong><p>Use test funds only. Your mainnet wallet, keys and recovery phrase are not connected.</p></div>
      </div>

      <div className="cross-chain-router" aria-busy={!loaded}>
        <div className="cross-chain-router-bar">
          <div className="cross-chain-router-name"><span className="cross-chain-status" data-loaded={loaded} aria-hidden="true" /><span>CLPRRouter</span><span className="cross-chain-connection">Public testnet</span></div>
          <Button variant="ghost" size="icon" aria-label="Reload CLPRRouter" title="Reload CLPRRouter" disabled={!hasOpened} onClick={reload}><RotateCw size={16} /></Button>
        </div>
        <div className="cross-chain-frame-wrap">
          {!loaded && <div className="cross-chain-loading" role="status"><span className="cross-chain-loading-orbit" aria-hidden="true" /><p>Opening CLPRRouter…</p><span>Planning stays in your browser.</span></div>}
          {hasOpened && <div className="cross-chain-frame-tint"><iframe
            key={revision}
            title="CLPRRouter public testnet planner"
            src={CLPROUTER_PLANNER_URL}
            className="cross-chain-frame"
            onLoad={() => setLoaded(true)}
            loading={active ? "eager" : "lazy"}
            referrerPolicy="no-referrer"
            sandbox="allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-same-origin"
          /></div>}
          {/* The planner is another site's page and swallows touches, so these edge grips hand a sideways swipe back to Vault. */}
          <span className="cross-chain-swipe-edge" data-side="left" data-swipe-edge aria-hidden="true" />
          <span className="cross-chain-swipe-edge" data-side="right" data-swipe-edge aria-hidden="true" />
        </div>
      </div>

      <div className="cross-chain-notes">
        <p><ShieldCheck size={15} aria-hidden="true" />Route planning only. No transaction signing.</p>
        <a href={CLPROUTER_PLANNER_URL} target="_blank" rel="noopener noreferrer">Open full planner <ArrowUpRight size={14} /></a>
      </div>
      <p className="cross-chain-data-note">CLPRRouter marks measured and sample figures in the planner. They are not live prices or guaranteed settlement quotes.</p>

      <details className="vault-disclosure cross-chain-readiness">
        <summary>Mainnet launch readiness <ChevronDown size={15} /></summary>
        <p>Mainnet routing remains disabled until official support, verified deployments, an independent audit, reliable proofs, receipts, refunds and explicit launch approval are in place.</p>
        <Button disabled className="mt-3 w-full">Mainnet routing disabled</Button>
      </details>
    </section>
  );
}
