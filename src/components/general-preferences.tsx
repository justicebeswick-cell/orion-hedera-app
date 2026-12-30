import { useEffect } from "react";
import { usePreferences, resolvedTheme, resolveDock } from "@/lib/preferences";
import { setCurrencyRates } from "@/lib/display-currency";
import { applyThemedIcon } from "@/lib/themed-icon";

export function GeneralPreferences() {
  const prefs = usePreferences();
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const update = () => {
      document.documentElement.style.setProperty("--custom-color", prefs.customColor);
      document.documentElement.style.setProperty("--custom-bg", prefs.customBackground);
      document.documentElement.dataset["theme"] = resolvedTheme(prefs, media.matches);
      applyThemedIcon();
      // Safari fills the iPhone Duo side strip and status areas with theme-color; match the page exactly.
      const bg = toHex(getComputedStyle(document.body).backgroundColor);
      document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.setAttribute("content", bg));
    };
    update();
    media.addEventListener("change", update); return () => { media.removeEventListener("change", update); };
  }, [prefs.theme, prefs.customColor, prefs.customBackground]);
  useEffect(() => {
    const folds = [window.matchMedia("(horizontal-viewport-segments: 2)"), window.matchMedia("(vertical-viewport-segments: 2)")];
    let animation: Animation | undefined;
    const update = () => {
      const root = document.documentElement;
      const next = resolveDock(window.innerWidth, window.innerHeight, folds.some((media) => media.matches));
      if (root.dataset["dock"] === next) return;
      const nav = document.querySelector<HTMLElement>(".app-dock-nav");
      animation?.cancel();
      const before = nav?.getBoundingClientRect();
      const hadPosition = Boolean(root.dataset["dock"]);
      root.dataset["dock"] = next;
      const after = nav?.getBoundingClientRect();
      if (hadPosition && nav && before && after && after.width && after.height && !window.matchMedia("(prefers-reduced-motion: reduce)").matches && nav.animate) {
        animation = nav.animate([
          { transformOrigin: "top left", transform: `translate(${before.left - after.left}px, ${before.top - after.top}px) scale(${before.width / after.width}, ${before.height / after.height})`, opacity: 0.6 },
          { transformOrigin: "top left", transform: "none", opacity: 1 },
        ], { duration: 420, easing: "cubic-bezier(.22,1,.36,1)" });
      }
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    window.visualViewport?.addEventListener("resize", update);
    folds.forEach((media) => media.addEventListener("change", update));
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
      window.visualViewport?.removeEventListener("resize", update);
      folds.forEach((media) => media.removeEventListener("change", update));
      animation?.cancel();
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    if (prefs.currency === "USD") return;
    fetch("https://api.frankfurter.app/latest?from=USD", { signal: controller.signal }).then((response) => { if (!response.ok) throw new Error("Currency unavailable"); return response.json(); }).then((data) => { setCurrencyRates(data.rates); window.dispatchEvent(new Event("aurion:round")); }).catch(() => {});
    return () => controller.abort();
  }, [prefs.currency]);
  return null;
}
/** Normalise any CSS colour (e.g. oklch) to #rrggbb, which every browser accepts for theme-color. */
function toHex(color: string) {
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return "#000000";
  ctx.fillStyle = "#000"; ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = ctx.getImageData(0, 0, 1, 1).data;
  return "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
}
