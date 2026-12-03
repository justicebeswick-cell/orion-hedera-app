import { useEffect, useState } from "react";

/**
 * Privacy-respecting product analytics for non-sensitive UI events only.
 * - Opt-out supported at any time (stored locally in `orion.analytics.optOut`).
 * - Strictly allowlists non-sensitive product event names.
 * - Never tracks wallet addresses, private keys, recovery phrases, balances, or transaction amounts.
 * - Stays device-local unless `VITE_ANALYTICS_ENDPOINT` is explicitly configured by the owner.
 */

export const ANALYTICS_EVENTS = [
  "onboarding_started",
  "onboarding_step_completed",
  "onboarding_completed",
  "onboarding_restored",
  "feature_send_opened",
  "feature_receive_shared",
  "feature_receive_link_copied",
  "feature_buy_opened",
  "feature_stake_opened",
  "feature_swap_opened",
  "feature_schedule_opened",
  "feature_dapp_connected",
  "pwa_install_prompted",
  "pwa_installed",
] as const;

export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number];

export type AnalyticsRecord = {
  event: AnalyticsEventName;
  step?: string;
  at: number;
};

const OPT_OUT_KEY = "orion.analytics.optOut";
const EVENTS_KEY = "orion.analytics.events";
const CHANGE_EVENT = "orion:analytics";
const MAX_LOCAL_EVENTS = 100;

const SENSITIVE_RE = /\b0\.0\.\d+\b|0x[0-9a-f]{40}/i;
const ALLOWED_SET = new Set<string>(ANALYTICS_EVENTS);

export function isAnalyticsOptedOut(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(OPT_OUT_KEY) === "1";
  } catch {
    return false;
  }
}

export function setAnalyticsOptOut(optOut: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (optOut) localStorage.setItem(OPT_OUT_KEY, "1");
    else localStorage.removeItem(OPT_OUT_KEY);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    /* Storage may be unavailable. */
  }
}

export function readAnalyticsEvents(): AnalyticsRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(EVENTS_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function clearAnalyticsEvents(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(EVENTS_KEY);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    /* Storage may be unavailable. */
  }
}

export function trackEvent(event: AnalyticsEventName, step?: string): boolean {
  if (typeof window === "undefined") return false;
  if (isAnalyticsOptedOut()) return false;
  if (!ALLOWED_SET.has(event)) return false;

  // Never allow Hedera account IDs, EVM addresses, or long freeform strings in the optional step label.
  const safeStep =
    step && step.length <= 40 && !SENSITIVE_RE.test(step) && /^[a-z0-9_-]+$/i.test(step)
      ? step
      : undefined;

  const record: AnalyticsRecord = {
    event,
    ...(safeStep ? { step: safeStep } : {}),
    at: Date.now(),
  };

  try {
    const existing = readAnalyticsEvents();
    const next = [...existing.slice(-(MAX_LOCAL_EVENTS - 1)), record];
    localStorage.setItem(EVENTS_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    /* Storage may be unavailable. */
  }

  const endpoint = import.meta.env["VITE_ANALYTICS_ENDPOINT"] as string | undefined;
  if (endpoint && /^https:\/\//i.test(endpoint)) {
    try {
      const payload = JSON.stringify({ event: record.event, ...(record.step ? { step: record.step } : {}) });
      if (navigator.sendBeacon) {
        navigator.sendBeacon(endpoint, new Blob([payload], { type: "application/json" }));
      } else {
        void fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: payload, keepalive: true }).catch(() => {});
      }
    } catch {
      /* Non-blocking telemetry. */
    }
  }

  return true;
}

export function useAnalyticsOptOut(): [boolean, (optOut: boolean) => void] {
  const [optedOut, setOptedOut] = useState(false);
  useEffect(() => {
    const sync = () => setOptedOut(isAnalyticsOptedOut());
    sync();
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return [optedOut, setAnalyticsOptOut];
}