import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Shell, Panel, Label } from "@/components/aurion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAccount } from "@/lib/account";
import { readKeystoreMeta, unlockKeystore, changeDeviceCode, type StoredKey } from "@/lib/keystore";
import { DeviceCode } from "@/components/device-code";
import { bioEnrolled, bioRemove } from "@/lib/biometric";
import { getLimits, setLimits, DEFAULT_LIMITS } from "@/lib/guard";
import { ArrowLeft, ChevronRight, SlidersHorizontal, Wallet, BookUser, Activity, Shield, CircleHelp, Info, FileText, ShieldAlert, type LucideIcon } from "lucide-react";
import { GeneralSettings } from "@/components/general-settings";
import { ContactsPanel } from "@/components/contacts";
import { AdvancedSettings } from "@/components/advanced-settings";
import { WalletNewsSettings } from "@/components/wallet-news";
import { SecurityCheck } from "@/components/security-check";
import { AccountManager } from "@/components/account-manager";
import { SecurityOptions } from "@/components/security-options";
import { HowKeysWork } from "@/components/how-keys-work";

export const Route = createFileRoute("/settings")({
  validateSearch: (search: Record<string, unknown>): { open?: "accounts" } => (search["open"] === "accounts" ? { open: "accounts" } : {}),
  head: () => ({
    meta: [
      { title: "Settings — Orion" },
      { name: "description", content: "Manage your Orion account, security, send limits and device data." },
      { property: "og:title", content: "Settings — Orion" },
      { property: "og:description", content: "Manage your Orion account, security, send limits and device data." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Settings,
});

type Category = "General" | "Accounts" | "Advanced" | "Security" | "Address book";

function Settings() {
  const [category, setCategory] = useState<Category | null>(null);
  // Returning from the email confirmation link lands back on Accounts.
  useEffect(() => { if (new URLSearchParams(window.location.search).get("open") === "accounts") setCategory("Accounts"); }, []);
  const { id } = useAccount();
  const [meta, setMeta] = useState<StoredKey | null>(() => typeof window === "undefined" ? null : readKeystoreMeta());
  const [bio, setBio] = useState(() => typeof window === "undefined" ? false : bioEnrolled());
  const [limits, setL] = useState(() => typeof window === "undefined" ? DEFAULT_LIMITS : getLimits());
  const [saved, setSaved] = useState(false);
  useEffect(() => { setMeta(readKeystoreMeta()); setBio(bioEnrolled()); setL(getLimits()); }, []);

  return (
    <Shell title="Settings" className="settings-screen">
      {category && <Button data-back variant="ghost" className="mb-4 -ml-3" onClick={() => setCategory(null)}><ArrowLeft size={18} />Settings</Button>}
      <div className="settings-heading">
        <p className="settings-eyebrow">{category ? "Wallet preferences" : "Make it yours"}</p>
        <h1>{category ?? "Settings"}</h1>
        {!category && <p className="settings-intro">Your wallet. Your preferences. Your peace of mind.</p>}
      </div>
      {!category && <div className="settings-directory">
        <section className="settings-group">
          <h2 className="settings-group-title">Your experience <span>01</span></h2>
          <SettingsItem icon={SlidersHorizontal} label="General" description="Appearance, currency & preferences" onClick={() => setCategory("General")} />
          <SettingsItem icon={Wallet} label="Accounts" description="Wallet, linked email & keys" onClick={() => setCategory("Accounts")} />
          <SettingsItem icon={BookUser} label="Address book" description="The people you send to" onClick={() => setCategory("Address book")} />
        </section>
        <section className="settings-group">
          <h2 className="settings-group-title">Protection & control <span>02</span></h2>
          <SettingsItem icon={Shield} label="Security" description="Device access & privacy" onClick={() => setCategory("Security")} />
          <SettingsLink icon={ShieldAlert} label="Recovery & backup" description="Prepare for a new device" to="/recovery" />
          <SettingsItem icon={Activity} label="Advanced" description="Network, limits & device data" onClick={() => setCategory("Advanced")} />
        </section>
        <section className="settings-group settings-information">
          <h2 className="settings-group-title">About Orion <span>03</span></h2>
          <div className="settings-information-links">
          <SettingsLink icon={CircleHelp} label="About Orion" to="/about" />
          <SettingsLink icon={Info} label="Company" to="/company" />
          <SettingsLink icon={Shield} label="Privacy Policy" to="/privacy" />
          <SettingsLink icon={FileText} label="Terms & Conditions" to="/terms" />
          </div>
        </section>
      </div>}
      <div className="space-y-4">
        {category === "Accounts" && <AccountManager />}

        {category === "Security" && <h2 className="-mx-5 bg-secondary px-5 py-3 text-sm font-semibold">Authentication</h2>}
        {category === "Security" && meta?.codeLength && meta.codeLength < 8 && <p role="status" className="my-3 text-sm text-muted-foreground">Upgrade your existing device code to at least eight digits or an alphanumeric passphrase. Your current code still unlocks this wallet.</p>}
        {category === "Security" && meta && <ChangeCode onChanged={() => { setMeta(readKeystoreMeta()); setBio(bioEnrolled()); }} />}

        {category === "Security" && <Panel>
          <Label>Biometric authentication</Label>
          <div className="flex items-center justify-between text-sm">
            <span>Face ID / fingerprint</span>
            {bio ? <Button size="sm" variant="ghost" onClick={() => { bioRemove(); setBio(false); }}>Turn off</Button>
              : meta ? <BioTurnOn onOn={() => setBio(true)} /> : <span className="text-xs text-muted-foreground">Needs a key on this device</span>}
          </div>
          <div className="mt-4 border-t border-border/50 pt-4 text-sm">
            <p>Locked until you unlock</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              A freshly opened window always asks for {bio ? "Face ID or your passphrase" : "your passphrase"}. Minimizing stays unlocked.
            </p>
          </div>
        </Panel>}

        {category === "Security" && <SecurityOptions />}
        {category === "Security" && <Panel>
          <Label>Self-custody</Label>
          <p className="text-xs text-muted-foreground">Orion never holds your keys or your HBAR. See exactly what stays on your device.</p>
          <HowKeysWork />
        </Panel>}
        {category === "Security" && <Panel>
          <Label>Recovery & backup</Label>
          <p className="text-xs text-muted-foreground">See what happens if you lose your phone, check your backup status, or download an encrypted backup file.</p>
          <Button asChild variant="secondary" size="sm" className="mt-3">
            <Link to="/recovery">Open recovery guide</Link>
          </Button>
        </Panel>}
        {category === "Security" && <SecurityCheck id={id} />}
        {category === "Security" && meta && <Panel>
          <Label>Private key & recovery words</Label>
          <p className="text-xs text-muted-foreground">These now live with the rest of your wallet details.</p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => setCategory("Accounts")}>Open Accounts</Button>
        </Panel>}

        {category === "General" && <GeneralSettings />}
        {category === "General" && <WalletNewsSettings />}
        {category === "Address book" && <ContactsPanel unframed />}
        {category === "Advanced" && <AdvancedSettings />}

        {category === "Advanced" && <Panel>
          <Label>Send limits (HBAR)</Label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-muted-foreground">Per send
              <Input type="number" min={0} value={limits.perSend} onChange={(e) => setL({ ...limits, perSend: Number(e.target.value) })} />
            </label>
            <label className="text-xs text-muted-foreground">Per day
              <Input type="number" min={0} value={limits.perDay} onChange={(e) => setL({ ...limits, perDay: Number(e.target.value) })} />
            </label>
          </div>
          <Button className="mt-3" size="sm" onClick={() => { setLimits(limits); setSaved(true); setTimeout(() => setSaved(false), 1500); }}>{saved ? "Saved" : "Save limits"}</Button>
        </Panel>}

        {category === "Advanced" && <Panel>
          <Label>App</Label>
          <div className="space-y-2">
            <Button variant="secondary" size="sm" className="w-full" onClick={async () => { const ok = await navigator.storage?.persist?.(); alert(ok ? "Storage is protected on this device." : "Your browser didn't allow it."); }}>Keep my data from being cleared</Button>
            <Button variant="ghost" size="sm" className="w-full" onClick={() => { if (confirm("Delete all Studio chats and images on this device?")) { localStorage.removeItem("aurion.studio.threads"); localStorage.removeItem("aurion.studio.images"); } }}>Clear AI Studio data</Button>
            <Button variant="ghost" size="sm" className="w-full" onClick={() => { if (confirm("Clear the activity log on this device?")) localStorage.removeItem("aurion.audit"); }}>Clear activity log</Button>
            <Button asChild variant="ghost" size="sm" className="w-full"><Link to="/about">About Orion</Link></Button>
          </div>
        </Panel>}
      </div>
    </Shell>
  );
}


function SettingsItem({ icon: Icon, label, description, onClick }: { icon: LucideIcon; label: string; description?: string; onClick: () => void }) {
  return <Button variant="ghost" onClick={onClick} className="settings-row" aria-label={label}><span className="settings-icon"><Icon size={21} strokeWidth={1.7} /></span><span className="settings-row-copy"><span>{label}</span>{description && <small>{description}</small>}</span><ChevronRight size={16} className="text-muted-foreground" /></Button>;
}

function SettingsLink({ icon: Icon, label, description, to, section }: { icon: LucideIcon; label: string; description?: string; to: "/vault" | "/about" | "/company" | "/privacy" | "/terms" | "/recovery"; section?: string }) {
  return <Button asChild variant="ghost" className="settings-row"><Link to={to} search={section ? { section } : {}} aria-label={label}><span className="settings-icon"><Icon size={21} strokeWidth={1.7} /></span><span className="settings-row-copy"><span>{label}</span>{description && <small>{description}</small>}</span><ChevronRight size={16} className="text-muted-foreground" /></Link></Button>;
}

function ChangeCode({ onChanged }: { onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  return <Panel><Label>Device code</Label>
    <p className="text-xs text-muted-foreground">Change the code for this wallet only. Other saved wallets keep their existing passwords.</p>
    {!open ? <Button variant="outline" className="mt-3" onClick={() => setOpen(true)}>Set or change code</Button> : <>
      <input className="field mt-3" type="password" aria-label="Current device password" placeholder="Current code or passphrase" value={current} onChange={(e) => setCurrent(e.target.value)} />
      <DeviceCode busy={busy || !current} cta="Change code" onSubmit={async (code, biometric) => {
        setBusy(true); setError(""); setDone(false);
        try {
          await changeDeviceCode(current, code);
          setCurrent(""); setOpen(false); setDone(true); onChanged();
          if (biometric) {
            try { await (await import("@/lib/biometric")).bioEnroll(code); onChanged(); }
            catch (e) { setError(`Code changed. Biometrics were not enabled: ${(e as Error).message}`); }
          }
        } catch (e) { setError((e as Error).message); }
        finally { setBusy(false); }
      }} />
    </>}
    {done && <p role="status" className="mt-2 text-sm text-success">Device code changed.</p>}
    {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
  </Panel>;
}

function BioTurnOn({ onOn }: { onOn: () => void }) {
  const [pass, setPass] = useState("");
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState("");
  if (!open) return <Button size="sm" onClick={() => setOpen(true)}>Turn on</Button>;
  return (
    <div className="flex flex-col items-end gap-2">
      <Input type="password" placeholder="Device passphrase" value={pass} onChange={(e) => setPass(e.target.value)} />
      <Button size="sm" disabled={!pass} onClick={async () => {
        setErr("");
        try { await unlockKeystore(pass); await (await import("@/lib/biometric")).bioEnroll(pass); onOn(); }
        catch (e) { setErr((e as Error).message); }
      }}>Turn on Face ID / fingerprint</Button>
      {err && <p className="text-xs text-destructive">{err}</p>}
    </div>
  );
}
