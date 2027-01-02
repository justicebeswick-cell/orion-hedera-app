import { useEffect, useState } from "react";
import { z } from "zod";

export const THEME_OPTIONS = [
  { id: "dark", label: "Default" },
  { id: "lavender", label: "Lavender" },
  { id: "amethyst", label: "Velvet Noir" },
  { id: "sapphire", label: "Midnight Iris" },
  { id: "jade", label: "Opal Twilight" },
  { id: "rose", label: "Mulberry Silk" },
  { id: "ember", label: "Champagne Dusk" },
  { id: "pearl", label: "Obsidian Pearl" },
  { id: "custom", label: "Custom" },
] as const;
export const DEFAULT_PREFERENCES = { currency: "USD", systemFormat: false, showWorth: true, showPrices: true, showReserve: true, autoTheme: false, theme: "dark", customColor: "#7a3fd6", customBackground: "#000000", hideSpam: false, hideFees: false, haptics: true, showChecksum: false, dock: "auto" as "auto" | "bottom" | "side" };
export type Preferences = typeof DEFAULT_PREFERENCES;
const KEY = "aurion.general";
const EVENT = "aurion:general";
// Keep older saved colorways readable while offering the four current choices.
const schema = z.object({ currency: z.enum(["USD", "EUR", "GBP", "CAD", "AUD", "JPY"]), systemFormat: z.boolean(), showWorth: z.boolean(), showPrices: z.boolean(), showReserve: z.boolean(), autoTheme: z.boolean(), theme: z.enum(["default", "dark", "moonlight", "royal", "amethyst", "sapphire", "jade", "rose", "ember", "pearl", "lavender", "plum", "blue", "custom"]), customColor: z.string().regex(/^#[0-9a-f]{6}$/i), customBackground: z.string().regex(/^#[0-9a-f]{6}$/i), hideSpam: z.boolean(), hideFees: z.boolean(), haptics: z.boolean(), showChecksum: z.boolean(), dock: z.enum(["auto", "bottom", "side"]) });
export function getPreferences(): Preferences {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, unknown>;
    delete stored["showChart"];
    return schema.parse({ ...DEFAULT_PREFERENCES, ...stored, dock: "auto", showWorth: true, showPrices: true, showReserve: true });
  } catch { return { ...DEFAULT_PREFERENCES }; }
}
export function savePreferences(patch: Partial<Preferences>) {
  const next = schema.parse({ ...getPreferences(), ...patch, dock: "auto", showWorth: true, showPrices: true, showReserve: true });
  try { localStorage.setItem(KEY, JSON.stringify(next)); window.dispatchEvent(new Event(EVENT)); } catch { /* Storage may be unavailable. */ }
}
export function usePreferences() {
  const [prefs, setPrefs] = useState({ ...DEFAULT_PREFERENCES });
  useEffect(() => { const update = () => setPrefs(getPreferences()); update(); window.addEventListener(EVENT, update); window.addEventListener("storage", update); window.addEventListener("aurion:round", update); return () => { window.removeEventListener(EVENT, update); window.removeEventListener("storage", update); window.removeEventListener("aurion:round", update); }; }, []);
  return prefs;
}
// Light mode was retired: older saved Light or automatic choices now open in the dark Default.
export function resolvedTheme(prefs: Preferences, _light?: boolean) { return prefs.theme === "default" ? "dark" : prefs.theme; }
export function showAuditEvent(action: string, prefs: Preferences) { return !(prefs.hideFees && action === "swap fee"); }
/** Roomy inner displays use Side in either orientation; landscape phones stay Bottom. */
export function resolveDock(width: number, height: number, spanning = false): "bottom" | "side" {
  return spanning || Math.min(width, height) >= 600 ? "side" : "bottom";
}
