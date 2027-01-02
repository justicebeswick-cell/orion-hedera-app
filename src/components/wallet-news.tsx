import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { useAccount } from "@/lib/account";
import { getAccount, hbarUsdLive } from "@/lib/hedera";
import { isNativeApp } from "@/lib/native";
import { NEWS_INTERVALS, newsFor, readLastReading, saveNewsPrefs, saveReading, useNewsPrefs } from "@/lib/wallet-news";

const CHECK_MS = 60_000;

/** Shows the periodic value update while Orion is open. Mounted once, inside the unlocked app. */
export function WalletNews() {
  const { id, ready } = useAccount();
  const prefs = useNewsPrefs();
  return ready && id && prefs.enabled ? <AccountNews key={id} accountId={id} everyHours={prefs.everyHours} system={prefs.system} /> : null;
}

function AccountNews({ accountId, everyHours, system }: { accountId: string; everyHours: number; system: boolean }) {
  const rate = useQuery({ queryKey: ["news-rate"], queryFn: hbarUsdLive, refetchInterval: CHECK_MS, staleTime: CHECK_MS });
  const acct = useQuery({ queryKey: ["news-acct", accountId], queryFn: () => getAccount(accountId), refetchInterval: CHECK_MS, staleTime: CHECK_MS });
  const price = rate.data;
  const tinybars = acct.data?.tinybar;
  useEffect(() => {
    if (!price || tinybars === undefined) return;
    const now = Date.now();
    const last = readLastReading(accountId);
    if (!last) { saveReading(accountId, { price, at: now }); return; }
    const item = newsFor(last, price, tinybars / 1e8, now, everyHours);
    if (!item) return;
    saveReading(accountId, { price, at: now });
    toast(item.title, { description: item.body, duration: 9000 });
    if (system && typeof Notification !== "undefined" && Notification.permission === "granted" && document.visibilityState === "hidden") {
      try { new Notification(item.title, { body: item.body, icon: "/theme-icons/v74/default-180.png", tag: "orion-wallet-news" }); } catch { /* not supported here */ }
    }
  }, [price, tinybars, accountId, everyHours, system]);
  return null;
}

/** Settings → General: turn wallet news on and choose how often. */
export function WalletNewsSettings() {
  const prefs = useNewsPrefs();
  const [note, setNote] = useState("");
  const [canAsk, setCanAsk] = useState(false);
  useEffect(() => setCanAsk(!isNativeApp() && typeof Notification !== "undefined"), []);
  const askSystem = async (on: boolean) => {
    setNote("");
    if (!on) { saveNewsPrefs({ system: false }); return; }
    if (window.top !== window.self) { setNote("Open Orion in its own tab to allow notifications."); return; }
    const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (permission !== "granted") { setNote("Notifications are blocked for Orion in your browser settings."); return; }
    saveNewsPrefs({ system: true });
  };
  return (
    <div>
      <h2 className="-mx-5 mt-5 bg-secondary px-5 py-3 text-sm font-semibold">Wallet news</h2>
      <div className="flex min-h-16 items-center justify-between gap-5 py-3">
        <span className="text-sm">HBAR value updates<span className="block text-xs text-muted-foreground">How much your HBAR is up or down, with the percentage.</span></span>
        <Switch aria-label="HBAR value updates" checked={prefs.enabled} onCheckedChange={(enabled) => saveNewsPrefs({ enabled })} />
      </div>
      {prefs.enabled && <>
        <div className="py-3">
          <p className="mb-2 text-sm">How often</p>
          <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="How often">
            {NEWS_INTERVALS.map((h) => <Button key={h} variant={prefs.everyHours === h ? "default" : "outline"} size="sm" role="radio" aria-checked={prefs.everyHours === h} onClick={() => saveNewsPrefs({ everyHours: h })}>{h === 24 ? "Daily" : `${h} hr`}</Button>)}
          </div>
        </div>
        {canAsk && <div className="flex min-h-16 items-center justify-between gap-5 py-3">
          <span className="text-sm">Also notify me when Orion is in the background<span className="block text-xs text-muted-foreground">Works while Orion is still open in a tab.</span></span>
          <Switch aria-label="Notify in the background" checked={prefs.system} onCheckedChange={(on) => void askSystem(on)} />
        </div>}
        {note && <p role="alert" className="pb-2 text-xs text-destructive">{note}</p>}
        <p className="pb-3 text-xs text-muted-foreground">Updates appear while Orion is open. Notifications when the app is fully closed are not available yet.</p>
      </>}
    </div>
  );
}
