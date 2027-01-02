import { CROSS_CHAIN_ENABLED } from "@/lib/feature-flags";
import { Link, useNavigate } from "@tanstack/react-router";
import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type MouseEvent as ReactMouseEvent, type PointerEvent } from "react";
import { MIRROR } from "@/lib/hedera";
import { parseTypedAccountId } from "@/lib/recipient";
import { HederaMark } from "@/components/hbar";
import { Button } from "@/components/ui/button";
import { OrionName } from "@/components/orion-name";
import { StudioNightSky } from "@/components/studio-night-sky";
import orionLogoAsset from "@/assets/orion-logo-v74.png.asset.json";
import { PortfolioTracker } from "@/components/portfolio-tracker";
import { useAccount } from "@/lib/account";
import { useQueryClient } from "@tanstack/react-query";
import { prefetchTabQueries } from "@/lib/wallet-prefetch";
import { listSavedAccounts } from "@/lib/keystore";
import { ApprovalModal } from "@/components/approval-preview";
import type { ApprovalSummary } from "@/lib/safety";
import { Home, Layers, Handshake, X, Settings, Sparkles, CreditCard } from "lucide-react";

/** Vault mark: a clean key in the same thin, rounded line style as the Home and Stake icons. */
function VaultGlyph({ size = 24, strokeWidth = 1.6 }: { size?: number; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" data-icon="vault-key">
      <circle cx="8" cy="16" r="4.75" />
      <path d="M11.4 12.6 20 4" />
      <path d="M16.2 7.8 18.9 10.5" />
      <path d="M19 5 21 7" />
    </svg>
  );
}

export function AurionLogo({ className = "", priority = false }: { className?: string; sizes?: string; orbit?: boolean; crisp?: boolean; priority?: boolean }) {
  return <span className={`orion-logo-frame orium-logo relative inline-flex shrink-0 ${className}`} role="img" aria-label="Orion logo">
    <img src={orionLogoAsset.url} alt="" aria-hidden="true" draggable={false} width={428} height={428}
      fetchPriority={priority ? "high" : undefined} decoding="async" className="orium-logo-image" />
  </span>;
}

const dock = [
  { to: "/", label: "Home", icon: Home },
  { to: "/vault", label: "Vault", icon: VaultGlyph },
  { to: "/stake", label: "Stake", icon: Layers },
  { to: "/studio", label: "Studio", icon: Sparkles },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

const groups = [
  {
    name: "Money",
    items: [
      { to: "/", label: "Home" },
      { to: "/vault", label: "Vault" },
      { to: "/vault", search: { section: "buy" }, label: "Buy HBAR" },
      { to: "/stake", label: "Stake" },
    ],
  },
  { name: "Tools", items: [{ to: "/studio", label: "Studio" }, ...(CROSS_CHAIN_ENABLED ? [{ to: "/vault" as const, search: { section: "cross-chain" }, label: "Cross Chain" }] : []), { to: "/legacy", label: "Legacy" }] },
  { name: "Account", items: [{ to: "/wallet", label: "Wallet" }, { to: "/recovery", label: "Recovery" }, { to: "/settings", label: "Settings" }] },
  {
    name: "About",
    items: [
      { to: "/about", label: "About" },
      { to: "/security", label: "Security" },
      { to: "/changelog", label: "Changelog" },
      { to: "/company", label: "Company" },
      { to: "/privacy", label: "Privacy Policy" },
      { to: "/terms", label: "Terms" },
    ],
  },
] as const;

/** Inside a Vault section, a page's Shell renders only its content. */
export const ShellEmbed = createContext(false);

export function Shell({ title, children, hideBranding = false, hideBuy = false, className = "" }: { title: string; children: ReactNode; hideBranding?: boolean; hideBuy?: boolean; className?: string }) {
  if (useContext(ShellEmbed)) return <>{children}</>;
  return <ShellFrame title={title} hideBranding={hideBranding} hideBuy={hideBuy} className={className}>{children}</ShellFrame>;
}

function ShellFrame({ title, children, hideBranding = false, hideBuy = false, className = "" }: { title: string; children: ReactNode; hideBranding?: boolean; hideBuy?: boolean; className?: string }) {
  const { id } = useAccount();
  const queryClient = useQueryClient();
  const [walletLabel, setWalletLabel] = useState("Wallet");
  useEffect(() => { setWalletLabel(id ? listSavedAccounts().find((account) => account.id === id)?.label || "Wallet" : "Wallet"); }, [id]);
  const [open, setOpen] = useState(false);
  const [dockPreview, setDockPreview] = useState<string | null>(null);
  const dockGesture = useRef<{ pointerId: number; x: number; y: number; dragged: boolean } | null>(null);
  const reduceMotion = useReducedMotion();
  // The lens tracks the finger itself, not the option under it, so it glides
  // continuously; only its target position springs, without re-rendering.
  const lensTarget = useMotionValue(0);
  const lensPosition = useSpring(lensTarget, { stiffness: 620, damping: 40, mass: 0.45 });
  const lensSize = useMotionValue(0);
  const lensShown = useRef(false);
  const [lensAxis, setLensAxis] = useState<"x" | "y">("x");
  const placeLens = (nav: HTMLElement, link: HTMLElement, point: { x: number; y: number } | null) => {
    const side = document.documentElement.dataset["dock"] === "side";
    setLensAxis(side ? "y" : "x");
    const links = nav.querySelectorAll<HTMLElement>("a[data-dock-preview]");
    const first = links[0]?.getBoundingClientRect();
    const last = links[links.length - 1]?.getBoundingClientRect();
    if (!first || !last) return;
    const frame = nav.getBoundingClientRect();
    const item = link.getBoundingClientRect();
    const origin = side ? frame.top + nav.clientTop : frame.left + nav.clientLeft;
    const size = side ? item.height : item.width;
    const start = (side ? first.top : first.left) - origin;
    const end = Math.max(start, (side ? last.bottom : last.right) - origin - size);
    const wanted = point ? (side ? point.y : point.x) - origin - size / 2 : (side ? item.top : item.left) - origin;
    const next = Math.min(end, Math.max(start, wanted));
    lensSize.set(size);
    lensTarget.set(next);
    if (!lensShown.current || reduceMotion) lensPosition.jump(next);
    lensShown.current = true;
  };
  const showDockPreview = (link: HTMLElement | null, nav: HTMLElement, point: { x: number; y: number } | null) => {
    const key = link?.dataset["dockPreview"] ?? null;
    if (link && key?.startsWith("bottom-")) placeLens(nav, link, point);
    if (!key) lensShown.current = false;
    setDockPreview(key);
  };
  const clearDockPreview = () => { lensShown.current = false; setDockPreview(null); };
  const dockTargetAt = (nav: HTMLElement, event: PointerEvent<HTMLElement>) => {
    const hit = document.elementFromPoint?.(event.clientX, event.clientY) ?? (event.target instanceof Element ? event.target : null);
    let target = hit?.closest<HTMLAnchorElement>("a[data-dock-preview]") ?? null;
    if (target && !nav.contains(target)) target = null;
    if (!target) {
      // Between options, or with a finger drifting off the capsule, stay on the nearest one.
      const side = document.documentElement.dataset["dock"] === "side";
      let best = Infinity;
      for (const link of nav.querySelectorAll<HTMLAnchorElement>("a[data-dock-preview]")) {
        const box = link.getBoundingClientRect();
        if (box.width === 0 && box.height === 0) continue;
        const distance = Math.abs(side ? event.clientY - (box.top + box.height / 2) : event.clientX - (box.left + box.width / 2));
        if (distance < best) { best = distance; target = link; }
      }
    }
    return target;
  };
  const previewDock = (event: PointerEvent<HTMLElement>) => {
    const gesture = dockGesture.current;
    const pressed = gesture?.pointerId === event.pointerId;
    if (pressed && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 8) gesture.dragged = true;
    const nav = event.currentTarget;
    showDockPreview(dockTargetAt(nav, event), nav, pressed || event.pointerType !== "mouse" ? { x: event.clientX, y: event.clientY } : null);
  };
  // Lifting a finger after a glide opens the option the lens ended on; a finger
  // that wandered well away from the dock lets go without opening anything.
  const releaseDock = (event: PointerEvent<HTMLElement>) => {
    const gesture = dockGesture.current;
    // A touch tap is opened here too, so it never depends on a follow-up click the browser may skip after a glide.
    if (gesture?.pointerId === event.pointerId && (gesture.dragged || event.pointerType !== "mouse")) {
      gesture.dragged = true;
      const target = dockTargetAt(event.currentTarget, event);
      const box = target?.getBoundingClientRect();
      const side = document.documentElement.dataset["dock"] === "side";
      const away = box ? (side ? Math.max(box.left - event.clientX, event.clientX - box.right) : Math.max(box.top - event.clientY, event.clientY - box.bottom)) : Infinity;
      const key = target?.dataset["dockPreview"];
      const destination = key === "solo-settings" ? "/settings" : dock.find((d) => key === `bottom-${d.to}` || key === `side-${d.to}`)?.to;
      if (destination && away <= 80) void nav({ to: destination });
    }
    clearDockPreview();
  };
  const beginDockGesture = (event: PointerEvent<HTMLElement>) => {
    dockGesture.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, dragged: false };
    previewDock(event);
    const target = dockTargetAt(event.currentTarget, event);
    const key = target?.dataset["dockPreview"];
    const destination = key === "solo-settings" ? "/settings" : dock.find((d) => key === `bottom-${d.to}` || key === `side-${d.to}`)?.to;
    if (destination) prefetchTabQueries(queryClient, id, destination);
  };
  const finishDockGesture = (event: ReactMouseEvent<HTMLElement>) => {
    const dragged = dockGesture.current?.dragged ?? false;
    dockGesture.current = null;
    if (dragged) { event.preventDefault(); event.stopPropagation(); }
  };
  const dockFeedback = {
    onPointerMove: previewDock,
    onPointerDown: beginDockGesture,
    onPointerLeave: clearDockPreview,
    onPointerUp: releaseDock,
    onPointerCancel: () => { dockGesture.current = null; clearDockPreview(); },
    onClickCapture: finishDockGesture,
  };
  const mainDockEngaged = dockPreview?.startsWith("bottom-") ?? false;
  const glide = (key: string, group: string) => dockPreview === key ? <motion.span
    className="dock-glide" data-dock-lens={group} layoutId={`dock-glide-${group}`} aria-hidden="true"
    transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 38, mass: 0.65 }}
  /> : null;
  const timer = useRef<number>(undefined);
  const nav = useNavigate();
  return (
    <div data-screen={title === "Home" ? "home" : "page"} className={`app-shell min-h-dvh w-full max-w-full bg-background ${className}`}>
      {title === "Studio" && <StudioNightSky />}
      {id && title !== "Home" && <PortfolioTracker key={id} accountId={id} />}
      <header className="shell-header grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        {!hideBranding && title !== "Home" && <div className="page-identity flex min-w-0 items-center gap-3">
          <Button variant="ghost" size="icon" aria-label="Orion — open menu" onClick={() => setOpen(true)} className="page-menu shrink-0 rounded-lg"><AurionLogo className="h-8 w-8" /></Button>
          <span className="page-title truncate">{title}</span>
        </div>}
        {!hideBranding && title === "Home" && <div className="flex min-w-0 items-center gap-3">
          <AurionLogo className="shell-logo h-9 w-9" crisp />
          <div className="leading-none">
          <Button variant="ghost"
            onPointerDown={() => (timer.current = window.setTimeout(() => setOpen(true), 450))}
            onPointerUp={() => clearTimeout(timer.current)}
            onPointerLeave={() => clearTimeout(timer.current)}
            onContextMenu={(e) => e.preventDefault()}
            className="h-auto select-none p-0 font-brand text-lg font-medium tracking-normal text-foreground hover:bg-transparent"
            onClick={() => setOpen(true)}
            aria-label="Orion — open menu"
          >
            <OrionName className="shell-wordmark w-[88px]" />
          </Button>
          <p className="mt-0.5 flex items-center gap-1.5 text-[10px] font-light leading-[1.2] tracking-[0.08em] text-muted-foreground pointer-events-none"><HederaMark size={10} /> Powered by Hedera</p>
          </div>
        </div>}
        {!hideBranding && id && title !== "Home" && <Button asChild variant="outline" className="page-account rounded-full">
          <Link to="/wallet" aria-label={`Wallet ${walletLabel}`} title={id}><span className="truncate">{walletLabel}</span></Link>
        </Button>}
        {!hideBranding && id && title === "Home" && !hideBuy && (
          <Button asChild size="sm" variant="secondary" className="h-9 rounded-full px-3 text-xs font-medium">
            <Link to="/vault" search={{ section: "buy" }} aria-label="Buy HBAR">
              <CreditCard size={14} />
              <span>Buy HBAR</span>
            </Link>
          </Button>
        )}
      </header>
      <main key={title} className="shell-content w-full min-w-0 max-w-full">{children}</main>
      <footer className="shell-footer mt-10 flex flex-wrap justify-center gap-x-5 gap-y-3 text-xs text-muted-foreground">
        <Link to="/company" className="hover:text-foreground">Company</Link>
        <Link to="/privacy" className="hover:text-foreground">Privacy Policy</Link>
        <Link to="/terms" className="hover:text-foreground">User Agreement</Link>
      </footer>
      {id && <>
      <nav aria-label="Main" className="app-dock-nav fixed inset-x-0 bottom-0 z-40" data-engaged={mainDockEngaged ? "true" : undefined} {...dockFeedback}>
        <motion.span
          className="dock-glide" data-dock-lens="main" data-axis={lensAxis} data-target={mainDockEngaged ? dockPreview ?? undefined : undefined} aria-hidden="true"
          style={lensAxis === "y" ? { x: 0, y: lensPosition, height: lensSize, width: "auto" } : { x: lensPosition, y: 0, width: lensSize, height: "auto" }}
          initial={false}
          animate={{ opacity: mainDockEngaged ? 1 : 0, scale: mainDockEngaged ? 1 : 0.82 }}
          transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 30, mass: 0.5 }}
        />
        <div className="app-dock grid w-full max-w-full grid-cols-5">
          {dock.map((d) => (
            <Link
              key={d.to}
              to={d.to}
              aria-label={d.label}
              title={d.label}
              draggable={false}
              data-dock-preview={`bottom-${d.to}`}
              data-preview={dockPreview === `bottom-${d.to}` ? "true" : undefined}
              onFocus={(event) => { const nav = event.currentTarget.closest("nav"); if (nav) showDockPreview(event.currentTarget, nav, null); }}
              onBlur={clearDockPreview}
              className="dock-link relative flex flex-col items-center gap-1.5 pb-1 pt-4 text-center text-[11px] text-muted-foreground transition-colors hover:text-foreground"
              activeProps={{ className: "dock-active text-primary font-medium", "aria-current": "page" }}
              activeOptions={{ exact: true }}
            >
              <d.icon size={20} strokeWidth={1.6} /><span className="dock-label">{d.label}</span>
            </Link>
          ))}
        </div>
      </nav>
      <nav aria-label="Main" className="side-orbs" {...dockFeedback}>
        {dock.filter((d) => d.to !== "/stake" && d.to !== "/settings").map((d) => (
          <Link key={d.to} to={d.to} aria-label={d.label} title={d.label} draggable={false} className="side-orb" data-dock-preview={`side-${d.to}`} data-preview={dockPreview === `side-${d.to}` ? "true" : undefined} onFocus={() => setDockPreview(`side-${d.to}`)} onBlur={() => setDockPreview(null)} activeProps={{ className: "side-orb-active", "aria-current": "page" }} activeOptions={{ exact: true }}>
            {glide(`side-${d.to}`, "side")}
            <d.icon size={24} strokeWidth={1.7} />
          </Link>
        ))}
      </nav>
      <nav aria-label="Settings" className="side-orb-solo" {...dockFeedback}>
        <Link to="/settings" aria-label="Settings" title="Settings" className="side-orb" data-dock-preview="solo-settings" data-preview={dockPreview === "solo-settings" ? "true" : undefined} onFocus={() => setDockPreview("solo-settings")} onBlur={() => setDockPreview(null)} activeProps={{ className: "side-orb-active", "aria-current": "page" }} activeOptions={{ exact: true }}>
          {glide("solo-settings", "solo")}
          <Settings size={24} strokeWidth={1.7} />
        </Link>
      </nav>
      </>}
      {open && (
        <div className="app-safe-screen fixed inset-0 z-50 overflow-y-auto bg-background/80 p-5 backdrop-blur" onClick={() => setOpen(false)}>
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className="panel mx-auto mt-24 max-w-md p-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-3 py-2"><OrionName className="w-24" /><Button aria-label="Close apps" variant="ghost" size="icon" onClick={() => setOpen(false)}><X /></Button></div>
            {groups.map((g) => (
              <div key={g.name} className="mt-1 border-t border-border/60 px-1 pt-2 first:mt-0 first:border-t-0 first:pt-0">
                <p className="px-3 pb-1 text-[10px] uppercase tracking-[0.25em] text-muted-foreground">{g.name}</p>
                <div className="grid grid-cols-2 gap-1 pb-2">
                  {g.items.map((p) => {
                    const search = "search" in p ? p.search : undefined;
                    return (
                    <Button variant="ghost" key={`${p.to}:${p.label}`}
                      onClick={() => { setOpen(false); nav(search ? { to: p.to, search } : { to: p.to }); }}
                      className="h-auto min-h-11 w-full justify-start rounded-md px-3 py-2.5 text-left text-sm hover:bg-graphite"
                    >
                      {p.label}
                    </Button>
                    );
                  })}
                </div>
              </div>
            ))}
          </motion.div>
        </div>
      )}
    </div>
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`panel p-5 ${className}`}>{children}</section>;
}

export function Label({ children }: { children: ReactNode }) {
  return <p className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">{children}</p>;
}

/**
 * Signs with the connected wallet or the device key. `run` receives the passphrase
 * (empty for wallets) and returns a transaction id.
 */
export function SignButton({ accountId, verb, disabled, run, done, unsigned, review }: {
  accountId: string | null; verb: string; disabled?: boolean; unsigned?: (() => Promise<string>) | undefined;
  review?: ApprovalSummary | undefined;
  run: (pass: string) => Promise<string>; done: (txId: string) => ReactNode;
}) {
  const [mode, setMode] = useState<import("@/lib/signer").SignMode>({ kind: "none" });
  const [pass, setPass] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | "err">("idle");
  const [msg, setMsg] = useState("");
  const [bio, setBio] = useState(false);
  const [offer, setOffer] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const pinned = useRef<{ summary: ApprovalSummary; run: typeof run } | null>(null);
  useEffect(() => {
    import("@/lib/signer").then((m) => setMode(m.signMode(accountId)));
    import("@/lib/biometric").then((b) => setBio(b.bioEnrolled()));
  }, [accountId, state]);
  if (state === "done") return (
    <SealRing>{done(msg)}
      {offer && <BioOffer pass={offer} onDone={() => setOffer(null)} />}
      <button className="btn-ghost mt-4" onClick={() => setState("idle")}>Done</button>
    </SealRing>
  );
  if (mode.kind === "none")
    return (
      <div className="text-sm text-muted-foreground">
        <p>This account is watch-only on this device. <Link to="/wallet" className="text-signal">Create or connect a wallet</Link> to sign here.</p>
        {unsigned && accountId && <UnsignedPayload build={unsigned} />}
      </div>
    );
  const go = async (useBio = false, customPass?: string) => {
    setState("busy"); setMsg("");
    try {
      const b = await import("@/lib/biometric");
      const p = useBio ? await b.bioPassphrase() : (customPass ?? pass);
      const id = await (reviewOpen && pinned.current ? pinned.current.run : run)(p);
      if (!useBio && mode.kind === "device" && !b.bioEnrolled() && (await b.bioAvailable())) setOffer(p);
      setMsg(id); setState("done"); setPass(""); setReviewOpen(false);
    } catch (e) { setMsg((e as Error).message); setState("err"); }
  };
  if (review) {
    return (
      <div>
        <button
          type="button"
          className="btn w-full"
          disabled={disabled || state === "busy"}
          onClick={() => { pinned.current = { summary: review, run }; setMsg(""); if (state === "err") setState("idle"); setReviewOpen(true); }}
        >
          {verb}
        </button>
        {state === "err" && msg.includes("Status unknown") && <button className="btn-ghost mt-2" type="button" onClick={async () => { try { await (await import("@/lib/transaction-status")).requireResolvedTransactions(accountId!); setMsg("Hedera has resolved the earlier transaction. Check its receipt before starting another."); } catch (error) { setMsg((error as Error).message); } }}>Check status</button>}
        <ApprovalModal
          open={reviewOpen}
          accountId={accountId}
          summary={pinned.current?.summary ?? review}
          mode={mode}
          bio={bio}
          busy={state === "busy"}
          error={state === "err" ? msg : ""}
          verb={verb}
          onClose={() => setReviewOpen(false)}
          onApprove={(useBio, p) => { void go(useBio, p); }}
        />
      </div>
    );
  }
  return (
    <div>
      {mode.kind === "device" && bio && (
        <button className="btn mb-3 w-full" disabled={disabled || state === "busy"} onClick={() => go(true)}>
          {state === "busy" ? "Waiting for Hedera…" : `${verb} with Face ID / fingerprint`}
        </button>
      )}
      {mode.kind === "device" && (
        <input type="password" className="field mb-3" placeholder="Device passphrase" value={pass} onChange={(e) => setPass(e.target.value)} />
      )}
      <button className="btn w-full" disabled={disabled || state === "busy" || (mode.kind === "device" && !pass)} onClick={() => go(false)}>
        {state === "busy" ? (mode.kind === "wallet" ? `Approve in ${mode.name}…` : "Waiting for Hedera…") : verb}
      </button>
      {state === "err" && <p className="mt-3 text-sm text-destructive">{msg}</p>}
      {state === "err" && msg.includes("Status unknown") && <button className="btn-ghost mt-2" type="button" onClick={async () => { try { await (await import("@/lib/transaction-status")).requireResolvedTransactions(accountId!); setMsg("Hedera has resolved the earlier transaction. Check its receipt before starting another."); } catch (error) { setMsg((error as Error).message); } }}>Check status</button>}
    </div>
  );
}

/** Offer to turn on biometric unlock using a passphrase that just worked. */
export function BioOffer({ pass, onDone }: { pass: string; onDone: () => void }) {
  const [err, setErr] = useState("");
  return (
    <div className="mt-4 rounded-md bg-graphite p-3 text-sm">
      <p>Skip the passphrase next time?</p>
      <button className="btn-ghost mt-2 w-full py-2 text-xs" onClick={async () => {
        try { await (await import("@/lib/biometric")).bioEnroll(pass); onDone(); } catch (e) { setErr((e as Error).message); }
      }}>Turn on Face ID / fingerprint</button>
      {err && <p className="mt-2 text-xs text-destructive">{err}</p>}
    </div>
  );
}

export function BindAccount({ onBind }: { onBind: (id: string) => void }) {
  const [v, setV] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const t = parseTypedAccountId(v);
  const ok = !!t;
  const go = async () => {
    if (!t) return;
    setErr(""); setBusy(true);
    try {
      const r = await fetch(`${MIRROR}/api/v1/accounts/${t}`);
      if (r.status === 404) { setErr(`No Hedera account ${t} was found. Check the account number.`); return; }
      if (!r.ok) { setErr(`Hedera network returned ${r.status}. Please try again.`); return; }
      onBind(t);
    } catch { setErr("Couldn't reach the Hedera network. Check your connection."); }
    finally { setBusy(false); }
  };
  return (
    <Panel>
      <Label>Watch an existing account</Label>
      <p className="mb-4 text-sm text-muted-foreground">
        View balances and activity without importing a key. Enter a Hedera account number.
      </p>
      <input className="field tnum font-mono" placeholder="0.0.123456" value={v} onChange={(e) => { setV(e.target.value); setErr(""); }} />
      {t && !ok && <p className="mt-2 text-xs text-destructive">Account ids look like 0.0.123456.</p>}
      {err && <p className="mt-2 text-xs text-destructive">{err}</p>}
      <button className="btn mt-3 w-full" disabled={!ok || busy} onClick={go}>
        {busy ? "Checking Hedera…" : "Watch account"}
      </button>
    </Panel>
  );
}

/** Shared confirmed-transaction seal; never used for pending or failed results. */
export function SealRing({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <div className="transaction-confirmation flex flex-col items-center text-center">
      <svg width="88" height="88" viewBox="0 0 88 88" className="transaction-confirmation-seal mb-4" role="img" aria-label="Transaction confirmed">
        <circle cx="44" cy="44" r="38" className="transaction-confirmation-fill" />
        <motion.circle
          cx="44" cy="44" r="38" fill="none" stroke="var(--success)" strokeWidth="2"
          initial={reduce ? { opacity: 0 } : { pathLength: 0 }}
          animate={reduce ? { opacity: 1 } : { pathLength: 1 }}
          transition={{ duration: reduce ? 0.16 : 0.42 }}
        />
        <motion.path
          d="M29 45.5 L39.5 56 L60 34" fill="none" stroke="var(--success)" strokeWidth="4"
          strokeLinecap="round" strokeLinejoin="round"
          initial={reduce ? { opacity: 0 } : { pathLength: 0, opacity: 0 }}
          animate={reduce ? { opacity: 1 } : { pathLength: 1, opacity: 1 }}
          transition={{ delay: reduce ? 0 : 0.38, duration: reduce ? 0.16 : 0.32, ease: [0.65, 0, 0.35, 1] }}
        />
      </svg>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduce ? 0 : 0.42, duration: 0.25 }}>
        {children}
      </motion.div>
    </div>
  );
}

/** Watch-only accounts: build an unsigned transaction for a hardware signer. Nothing is signed here. */
function UnsignedPayload({ build }: { build: () => Promise<string> }) {
  const [hex, setHex] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [QR, setQR] = useState<null | typeof import("qrcode.react").QRCodeSVG>(null);
  return (
    <div className="mt-3">
      <button className="btn-ghost w-full" onClick={async () => {
        setErr("");
        try { setHex(await build()); const m = await import("qrcode.react"); setQR(() => m.QRCodeSVG); } catch (e) { setErr((e as Error).message); }
      }}>Prepare unsigned transaction</button>
      {hex && <div className="mt-3 space-y-2">
        {QR && hex.length < 2600 && <div className="mx-auto w-fit rounded-xl bg-white p-3"><QR value={hex} size={200} /></div>}
        <textarea readOnly className="field h-24 font-mono text-[10px]" value={hex} />
        <button className="btn-ghost w-full py-2 text-xs" onClick={() => navigator.clipboard.writeText(hex)}>Copy payload</button>
        <p className="text-[11px]">Hedera transaction bytes (hex), valid for about 2 minutes. Sign with a tool that supports Hedera, such as your Ledger's Hedera app, then submit it.</p>
      </div>}
      {err && <p className="mt-2 text-xs text-destructive">{err}</p>}
    </div>
  );
}
