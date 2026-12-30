import { useEffect, useSyncExternalStore } from "react";

export type KycStatus = "none" | "pending" | "approved" | "rejected" | "retry";
const KEY = "aurion.account";

function readAccountId() {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function subscribe(onStoreChange: () => void) {
  window.addEventListener("aurion-account", onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener("aurion-account", onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

function clientReady() {
  return true;
}
function serverReady() {
  return false;
}
function serverAccount() {
  return null;
}

/** Account binding for this device. */
export function useAccount() {
  const id = useSyncExternalStore(subscribe, readAccountId, serverAccount);
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  useEffect(() => {
    if (id) import("./keystore").then((k) => k.rememberAccount(id)).catch(() => {});
  }, [id]);
  const bind = (v: string | null) => {
    if (v) {
      localStorage.setItem(KEY, v);
      import("./keystore").then((k) => k.rememberAccount(v)).catch(() => {});
    } else localStorage.removeItem(KEY);
    window.dispatchEvent(new Event("aurion-account"));
  };
  // Identity verification is not connected yet, so status is always "none".
  const kyc: KycStatus = "none";
  return { id, ready, bind, kyc };
}
