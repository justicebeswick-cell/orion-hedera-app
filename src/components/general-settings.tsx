import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { roundOn, setRound } from "@/lib/display";
import { savePreferences, usePreferences, THEME_OPTIONS, type Preferences } from "@/lib/preferences";
import { clearAnalyticsEvents, readAnalyticsEvents, useAnalyticsOptOut } from "@/lib/analytics";
import { usePwaStatus } from "@/lib/pwa";
import { Check, Download } from "lucide-react";
import { toast } from "sonner";

export function GeneralSettings() {
  const prefs = usePreferences();
  const [round, setRounded] = useState(false);
  const [optedOut, setOptOut] = useAnalyticsOptOut();
  const [eventCount, setEventCount] = useState(0);
  const pwa = usePwaStatus();
  useEffect(() => setRounded(roundOn()), []);
  useEffect(() => setEventCount(readAnalyticsEvents().length), [optedOut]);
  const toggle = (label: string, key: keyof Preferences) => <div className="flex min-h-16 items-center justify-between gap-5 py-3"><span className="text-sm">{label}</span><Switch aria-label={label} checked={Boolean(prefs[key])} onCheckedChange={(value) => savePreferences({ [key]: value })} /></div>;
  const heading = (label: string) => <h2 className="-mx-5 mt-5 bg-secondary px-5 py-3 text-sm font-semibold">{label}</h2>;
  return <div className="divide-y divide-border/50">
    <div className="flex min-h-16 items-center justify-between gap-5"><span className="text-sm">Language</span><span className="text-sm text-muted-foreground">English</span></div>
    <p className="py-2 text-xs text-muted-foreground">The interface is currently available in English.</p>
    <div className="flex min-h-16 items-center justify-between gap-5"><span className="text-sm">Currency</span><Select value={prefs.currency} onValueChange={(currency) => savePreferences({ currency })}><SelectTrigger aria-label="Currency" className="w-28"><SelectValue /></SelectTrigger><SelectContent>{["USD", "EUR", "GBP", "CAD", "AUD", "JPY"].map((code) => <SelectItem key={code} value={code}>{code}</SelectItem>)}</SelectContent></Select></div>
    {toggle("Use system currency format", "systemFormat")}
    <div className="flex min-h-16 items-center justify-between gap-5 py-3"><span className="text-sm">Hide decimals</span><Switch aria-label="Hide decimals" checked={round} onCheckedChange={(value) => { setRound(value); setRounded(value); }} /></div>
    {heading("Home Screen")}
    {toggle('“Portfolio balance” on home screen', "showWorth")}
    {toggle("Show portfolio chart", "showChart")}
    {toggle("Show asset prices on home screen", "showPrices")}
    {toggle("Show reserve value on home screen", "showReserve")}
    {heading("Theme")}
    <div className="grid grid-cols-3 gap-2 py-3" role="radiogroup" aria-label="Theme">
      {THEME_OPTIONS.map((theme) => <Button key={theme.id} variant="outline" role="radio" aria-label={theme.label} aria-checked={(prefs.theme === "default" ? "dark" : prefs.theme) === theme.id} onClick={() => savePreferences({ theme: theme.id })} className={`h-24 min-w-0 w-full flex-col gap-2 rounded-lg px-2 ${(prefs.theme === "default" ? "dark" : prefs.theme) === theme.id ? "border-primary ring-1 ring-primary" : ""}`}><span aria-hidden="true" className={`theme-swatch theme-swatch-${theme.id}`}>{(prefs.theme === "default" ? "dark" : prefs.theme) === theme.id ? <Check size={18} /> : "Aa"}</span><span className="text-xs font-semibold">{theme.label}</span></Button>)}
    </div>
    <p className="py-2 text-xs text-muted-foreground">Your phone saves the Orion icon when you add it. Keep your recovery phrase backed up before removing an installed app. Removing app data can erase this device’s wallet.</p>
    {prefs.theme === "custom" && <><div className="flex min-h-16 flex-wrap items-center justify-between gap-3 py-3"><label htmlFor="custom-theme-bg" className="text-sm">Background color</label><div className="flex items-center gap-3"><span className="font-mono text-xs text-muted-foreground">{prefs.customBackground.toUpperCase()}</span><input id="custom-theme-bg" aria-label="Background color" type="color" value={prefs.customBackground} onChange={(event) => savePreferences({ customBackground: event.target.value })} className="h-11 w-14 cursor-pointer rounded-md border border-input bg-background p-1" /></div></div><div className="flex min-h-16 flex-wrap items-center justify-between gap-3 py-3"><label htmlFor="custom-theme-color" className="text-sm">Accent color</label><div className="flex items-center gap-3"><span className="font-mono text-xs text-muted-foreground">{prefs.customColor.toUpperCase()}</span><input id="custom-theme-color" aria-label="Accent color" type="color" value={prefs.customColor} onChange={(event) => savePreferences({ customColor: event.target.value })} className="h-11 w-14 cursor-pointer rounded-md border border-input bg-background p-1" /></div></div></>}
    {heading("Transactions & Events")}
    {toggle("Hide spam/scam events", "hideSpam")}
    <p className="py-2 text-xs text-muted-foreground">Hides incoming transfers from accounts on your blocked list. This is not live scam screening.</p>
    {toggle("Hide Service Fee events", "hideFees")}
    {heading("Miscellaneous")}
    {toggle("Haptic feedback", "haptics")}
    <div className="flex min-h-16 items-center justify-between gap-5"><span className="min-w-0 text-sm">Tab bar<span className="block text-xs text-muted-foreground">Side suits the iPhone Duo outer screen.</span></span><Select value={prefs.dock} onValueChange={(dock) => savePreferences({ dock: dock as Preferences["dock"] })}><SelectTrigger aria-label="Tab bar" className="w-28 shrink-0"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="auto">Auto</SelectItem><SelectItem value="bottom">Bottom</SelectItem><SelectItem value="side">Side</SelectItem></SelectContent></Select></div>
    <p className="py-2 text-xs text-muted-foreground">Vibration depends on your device. iPhone browsers may not support it.</p>
    {heading("App & Privacy")}
    <div className="flex min-h-16 items-center justify-between gap-5 py-3">
      <span className="min-w-0 text-sm">
        Install Orion
        <span className="block text-xs text-muted-foreground">
          {pwa.standalone
            ? "Installed on this device."
            : pwa.canInstall
              ? "Add Orion to your home screen for full-screen access."
              : pwa.iosSafari
                ? "In Safari, tap Share → Add to Home Screen."
                : "Open Orion in Chrome, Edge, or Safari on your phone to install."}
        </span>
      </span>
      {!pwa.standalone && pwa.canInstall && (
        <Button size="sm" variant="outline" onClick={() => void pwa.install()}>
          <Download size={14} /> Install
        </Button>
      )}
    </div>
    <div className="flex min-h-16 items-center justify-between gap-5 py-3">
      <span className="min-w-0 text-sm">
        Anonymous product analytics
        <span className="block text-xs text-muted-foreground">
          Counts basic feature usage and onboarding progress only. Never tracks wallet addresses, keys, balances, or amounts.
        </span>
      </span>
      <Switch
        aria-label="Anonymous product analytics"
        checked={!optedOut}
        onCheckedChange={(enabled) => setOptOut(!enabled)}
      />
    </div>
    {eventCount > 0 && (
      <div className="flex items-center justify-between gap-4 py-3">
        <span className="text-xs text-muted-foreground">{eventCount} local event{eventCount === 1 ? "" : "s"} stored on this device.</span>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            clearAnalyticsEvents();
            setEventCount(0);
            toast.success("Local analytics cleared");
          }}
        >
          Clear stats
        </Button>
      </div>
    )}
  </div>;
}