import { useEffect, useState } from "react";
import { trackEvent } from "./analytics";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_KEY = "orion.pwa.installDismissed";

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
let initialized = false;

function notify() {
  listeners.forEach((fn) => fn());
}

export function initPwaListeners() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    trackEvent("pwa_install_prompted");
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    trackEvent("pwa_installed");
    notify();
  });
}

export function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia?.("(display-mode: standalone)").matches || nav.standalone === true;
}

export function isIosSafari(): boolean {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return isIos && isSafari;
}

export function isInstallDismissed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

export function dismissInstallBanner(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(DISMISS_KEY, "1");
  } catch {
    /* ignore */
  }
  notify();
}

export async function triggerPwaInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  if (!deferredPrompt) return "unavailable";
  const promptEvent = deferredPrompt;
  deferredPrompt = null;
  notify();
  await promptEvent.prompt();
  const choice = await promptEvent.userChoice;
  if (choice.outcome === "accepted") trackEvent("pwa_installed");
  return choice.outcome;
}

export function usePwaStatus() {
  const [online, setOnline] = useState(true);
  const [canInstall, setCanInstall] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [iosSafari, setIosSafari] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    initPwaListeners();
    const sync = () => {
      setOnline(navigator.onLine);
      setCanInstall(Boolean(deferredPrompt));
      setStandalone(isStandaloneMode());
      setIosSafari(isIosSafari());
      setDismissed(isInstallDismissed());
    };
    sync();
    listeners.add(sync);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      listeners.delete(sync);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  return { online, canInstall, standalone, iosSafari, dismissed, install: triggerPwaInstall, dismiss: dismissInstallBanner };
}