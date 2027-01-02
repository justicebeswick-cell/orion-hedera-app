// Wallet news: a periodic, device-local note on how the value of the owner's HBAR has moved.
// Nothing is sent anywhere; the last reading is kept on this device per account.
import { useSyncExternalStore } from "react";

export const NEWS_INTERVALS = [1, 4, 12, 24] as const;
export type NewsInterval = (typeof NEWS_INTERVALS)[number];
export type NewsPrefs = { enabled: boolean; everyHours: NewsInterval; system: boolean };
export type NewsReading = { price: number; at: number };
export type NewsItem = { direction: "up" | "down" | "steady"; percent: number; title: string; body: string };

const PREFS = "orion.news";
const LAST = "orion.news.last";
const EVENT = "orion:news";
const DEFAULTS: NewsPrefs = { enabled: false, everyHours: 4, system: false };
let cached: { raw: string | null; value: NewsPrefs } = { raw: null, value: DEFAULTS };

export function getNewsPrefs(): NewsPrefs {
  let raw: string | null = null;
  try { raw = localStorage.getItem(PREFS); } catch { return DEFAULTS; }
  if (raw === cached.raw) return cached.value;
  let value = DEFAULTS;
  try {
    const saved = JSON.parse(raw ?? "{}") as Partial<NewsPrefs>;
    value = {
      enabled: saved.enabled === true,
      everyHours: NEWS_INTERVALS.find((h) => h === saved.everyHours) ?? DEFAULTS.everyHours,
      system: saved.system === true,
    };
  } catch { /* unreadable choice: start from the defaults */ }
  cached = { raw, value };
  return value;
}

export function saveNewsPrefs(patch: Partial<NewsPrefs>) {
  try { localStorage.setItem(PREFS, JSON.stringify({ ...getNewsPrefs(), ...patch })); } catch { /* storage unavailable */ }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(listener: () => void) {
  window.addEventListener(EVENT, listener); window.addEventListener("storage", listener);
  return () => { window.removeEventListener(EVENT, listener); window.removeEventListener("storage", listener); };
}
export function useNewsPrefs(): NewsPrefs { return useSyncExternalStore(subscribe, getNewsPrefs, () => DEFAULTS); }

function readAll(): Record<string, NewsReading> {
  try { return JSON.parse(localStorage.getItem(LAST) ?? "{}") as Record<string, NewsReading>; } catch { return {}; }
}
export function readLastReading(accountId: string): NewsReading | null {
  const r = readAll()[accountId];
  return r && Number.isFinite(r.price) && r.price > 0 && Number.isFinite(r.at) ? r : null;
}
export function saveReading(accountId: string, reading: NewsReading) {
  try { localStorage.setItem(LAST, JSON.stringify({ ...readAll(), [accountId]: reading })); } catch { /* storage unavailable */ }
}

const money = (v: number) => v.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
function ago(ms: number) {
  const hours = Math.round(ms / 3_600_000);
  if (hours < 24) return `${Math.max(hours, 1)} hour${hours > 1 ? "s" : ""} ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days > 1 ? "s" : ""} ago`;
}

/**
 * The update to show now, or null when it is not time yet. `hbar` is the balance in whole HBAR and
 * both prices are real readings, so the percentage is the actual move since the last update.
 */
export function newsFor(last: NewsReading | null, price: number, hbar: number, now: number, everyHours: number): NewsItem | null {
  if (!last || !(price > 0) || !(hbar > 0)) return null;
  const elapsed = now - last.at;
  if (elapsed < everyHours * 3_600_000) return null;
  const percent = ((price - last.price) / last.price) * 100;
  const worth = hbar * price;
  const change = hbar * (price - last.price);
  const shown = Math.abs(percent).toFixed(Math.abs(percent) < 9.995 ? 2 : 1);
  if (Math.abs(percent) < 0.05) return { direction: "steady", percent: 0, title: "Your HBAR is holding steady", body: `${money(worth)} · no real change since ${ago(elapsed)}` };
  const up = percent > 0;
  return {
    direction: up ? "up" : "down",
    percent,
    title: `Your HBAR is ${up ? "up" : "down"} ${shown}%`,
    body: `Now ${money(worth)} · ${up ? "+" : "−"}${money(Math.abs(change))} since ${ago(elapsed)}`,
  };
}
