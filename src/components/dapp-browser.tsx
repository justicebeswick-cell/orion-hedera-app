import { useEffect, useState, useSyncExternalStore } from "react";
import { Globe, Link2, ScanLine, Heart, Search, ExternalLink, Unplug, ClipboardPaste, Check, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { QrScanner } from "@/components/qr-scanner";
import { extractWcUri } from "@/lib/wc-uri";
import { DAPPS, DAPP_CATEGORIES, appHost, clearVisits, dappFor, readVisits, recordVisit, sameApp, type DappCategory, type Visit } from "@/lib/dapp-directory";

type Mod = typeof import("@/lib/dapp-wallet");
const empty: import("@/lib/dapp-wallet").State = { ready: false, error: "", pending: [], sessions: [] };

export function useDappWallet() {
  const [mod, setMod] = useState<Mod | null>(null);
  useEffect(() => { import("@/lib/dapp-wallet").then(setMod); }, []);
  const state = useSyncExternalStore(mod?.subscribe ?? (() => () => {}), mod?.snapshot ?? (() => empty), () => empty);
  return { mod, state };
}

/** An app's own logo when Orion lists it; otherwise its initial, so nothing is fetched from an unknown site. */
function AppLogo({ name, url, size = "md" }: { name: string; url: string; size?: "sm" | "md" }) {
  const logo = dappFor(url)?.logo;
  return <span className="dapp-logo" data-size={size} aria-hidden="true">{logo ? <img src={logo} alt="" loading="lazy" decoding="async" /> : (name.trim()[0] ?? "?").toUpperCase()}</span>;
}

/** The picture a connected app sends for itself; falls back to the app's own logo or initial when it fails to load. */
export function SessionIcon({ icon, name, url }: { icon?: string | undefined; name: string; url: string }) {
  const [failed, setFailed] = useState(false);
  if (!icon || failed) return <AppLogo name={name} url={url} size="sm" />;
  return <span className="dapp-logo" data-size="sm"><img src={icon} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} /></span>;
}

type Filter = "All" | DappCategory;

export function DappBrowser() {
  const { mod, state } = useDappWallet();
  const [url, setUrl] = useState("");
  const [uri, setUri] = useState("");
  const [msg, setMsg] = useState("");
  const [scan, setScan] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>("All");
  const [marks, setMarks] = useState<{ name: string; url: string }[]>([]);
  const [visits, setVisits] = useState<Visit[]>([]);
  useEffect(() => { setVisits(readVisits()); }, []);
  useEffect(() => { if (mod) { setMarks(mod.readBookmarks()); mod.startWallet().catch((e) => setMsg(e.message)); } }, [mod]);

  const normal = (u: string) => /^https?:\/\//i.test(u) ? u : `https://${u}`;
  const open = (u: string, name?: string) => {
    const target = normal(u);
    window.open(target, "_blank", "noopener,noreferrer");
    if (/^https:\/\//.test(target) && appHost(target)) setVisits(recordVisit({ name: name ?? dappFor(target)?.name ?? appHost(target), url: target }));
  };
  const connect = async (link: string) => {
    if (!mod || busy) return;
    const code = extractWcUri(link);
    if (!code) { setFailed(true); setMsg("That isn't a connection code. In the app choose WalletConnect, copy its code, then try again."); return; }
    setBusy(true); setFailed(false); setMsg("Connecting…");
    try { await mod.pair(code); setMsg("Connected to the app. Review its request to finish."); setUri(""); }
    catch (e) { setFailed(true); setMsg(/expired|no matching|pairing already/i.test((e as Error).message) ? "That code has expired or was already used. Copy a fresh one from the app." : (e as Error).message); }
    setBusy(false);
  };
  const pasteAndConnect = async () => {
    let text = "";
    try { text = await navigator.clipboard.readText(); } catch { setFailed(true); setMsg("Orion couldn't read the clipboard. Paste the code into the box instead."); return; }
    await connect(text);
  };
  const isFavorite = (u: string) => marks.some((m) => sameApp(m.url, u));
  const toggleFavorite = (name: string, u: string) => {
    if (!mod) return;
    const next = isFavorite(u) ? marks.filter((m) => !sameApp(m.url, u)) : [...marks, { name, url: normal(u) }];
    setMarks(next); mod.saveBookmarks(next);
  };

  const term = url.trim().toLowerCase();
  const address = /^(https?:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(url.trim());
  const shown = DAPPS.filter((app) => (filter === "All" || app.category === filter) && (!term || address || app.name.toLowerCase().includes(term) || app.blurb.toLowerCase().includes(term) || app.category.toLowerCase().includes(term)));
  const groups = DAPP_CATEGORIES.map((category) => ({ category, apps: shown.filter((app) => app.category === category) })).filter((group) => group.apps.length > 0);
  const shelf = (title: string, rows: { name: string; url: string }[], empty: string, action?: React.ReactNode) => <section>
    <div className="dapp-heading"><h2>{title}</h2>{action}</div>
    {rows.length === 0 ? <p className="vault-subtle">{empty}</p> : <ul className="dapp-shelf">{rows.map((row) => <li key={row.url}>
      <button type="button" className="dapp-chip" aria-label={`Open ${row.name}`} onClick={() => open(row.url, row.name)}><AppLogo name={row.name} url={row.url} size="sm" /><span>{row.name}</span></button>
    </li>)}</ul>}
  </section>;

  return (
    <div className="dapp-market">
      <form className="dapp-search" onSubmit={(e) => { e.preventDefault(); if (address) open(url.trim()); }}>
        <Search size={18} className="shrink-0 text-muted-foreground" aria-hidden="true" />
        <input aria-label="Search apps or enter an address" placeholder="Search apps or enter an address" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={url} onChange={(e) => setUrl(e.target.value)} />
        {address && <Button type="button" size="icon" variant="ghost" aria-label={isFavorite(normal(url.trim())) ? "Remove from favorites" : "Add to favorites"} aria-pressed={isFavorite(normal(url.trim()))} onClick={() => toggleFavorite(appHost(normal(url.trim())), url.trim())}><Heart className={isFavorite(normal(url.trim())) ? "fill-current text-primary" : ""} /></Button>}
        {address && <Button type="submit" size="sm" className="rounded-full">Open</Button>}
      </form>

      <section className="dapp-connect">
        <div className="dapp-connect-copy"><span className="dapp-connect-icon" aria-hidden="true"><Link2 size={18} /></span><div><h2>Connect an app</h2><p className="vault-subtle">Copy the app's WalletConnect code, then tap Paste &amp; connect. Orion asks before anything is approved.</p></div></div>
        <Button className="w-full" disabled={!mod || busy} onClick={pasteAndConnect}><ClipboardPaste />{busy ? "Connecting…" : "Paste & connect"}</Button>
        <div className="flex gap-2">
          <input aria-label="WalletConnect link" className="dapp-code" placeholder="Paste code" value={uri} onChange={(e) => setUri(e.target.value)} onPaste={(e) => { const code = extractWcUri(e.clipboardData.getData("text")); if (code) { e.preventDefault(); setUri(code); void connect(code); } }} />
          <Button size="icon" variant="ghost" aria-label="Scan QR code" onClick={() => setScan(true)}><ScanLine /></Button>
          <Button size="sm" variant="outline" disabled={!uri.trim() || busy} onClick={() => connect(uri)}><Link2 /> Connect</Button>
        </div>
        {(msg || state.error) && <p role="status" className={`text-xs ${failed || state.error ? "text-destructive" : "text-muted-foreground"}`}>{state.error || msg}</p>}
      </section>

      {state.sessions.length > 0 && <section>
        <div className="dapp-heading"><h2>Connected</h2></div>
        <ul className="dapp-sessions">
          {state.sessions.map((s) => (
            <li key={s.topic}>
              <SessionIcon icon={s.icon} name={s.name} url={s.url} />
              <div className="min-w-0 flex-1"><p className="flex items-center gap-1.5 truncate text-sm font-medium">{s.name}<Check size={13} className="shrink-0 text-success" aria-label="Connected" /></p><p className="truncate text-xs text-muted-foreground">{s.url}</p></div>
              <Button size="icon" variant="ghost" aria-label={`Open ${s.name}`} onClick={() => open(s.url, s.name)}><ExternalLink /></Button>
              <Button size="icon" variant="ghost" aria-label={`Disconnect ${s.name}`} onClick={() => mod?.disconnect(s.topic)}><Unplug /></Button>
            </li>
          ))}
        </ul>
      </section>}

      {shelf("Favorites", marks, "Tap the heart on an app to keep it here.")}
      {visits.length > 0 && shelf("Recent", visits, "", <button type="button" className="dapp-clear" onClick={() => { clearVisits(); setVisits([]); }}>Clear</button>)}

      <div className="dapp-filters" role="tablist" aria-label="App categories">
        {(["All", ...DAPP_CATEGORIES] as Filter[]).map((name) => <button key={name} type="button" role="tab" aria-selected={filter === name} className="dapp-filter" onClick={() => setFilter(name)}>{name}</button>)}
      </div>

      {groups.length === 0 && <div className="vault-empty"><Globe size={28} /><p>{address ? "Tap Open to visit this address" : "No apps match that search"}</p></div>}
      {groups.map(({ category, apps }) => <section key={category}>
        <div className="dapp-heading"><h2>{category}</h2><span className="vault-subtle tnum">{apps.length}</span></div>
        <ul className="dapp-grid">
          {apps.map((app) => <li key={app.url} className="dapp-card">
            <button type="button" className="dapp-card-main" aria-label={`Open ${app.name}`} onClick={() => open(app.url, app.name)}>
              <AppLogo name={app.name} url={app.url} />
              <span className="min-w-0"><span className="dapp-card-name">{app.name}<ArrowUpRight size={13} aria-hidden="true" /></span><span className="dapp-card-blurb">{app.blurb}</span></span>
            </button>
            <button type="button" className="dapp-heart" aria-pressed={isFavorite(app.url)} aria-label={isFavorite(app.url) ? `Remove ${app.name} from favorites` : `Add ${app.name} to favorites`} onClick={() => toggleFavorite(app.name, app.url)}><Heart size={17} /></button>
          </li>)}
        </ul>
      </section>)}
      <p className="vault-subtle">Apps open in a new tab and are run by their own teams, not Orion. Nothing leaves your wallet without your approval here.</p>
      {scan && <QrScanner raw onClose={() => setScan(false)} onResult={(t) => { setScan(false); setUri(t); void connect(t); }} />}
    </div>
  );
}
