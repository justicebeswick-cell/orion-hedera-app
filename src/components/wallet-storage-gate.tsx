import { useEffect, useState, type ReactNode } from "react";
import { initializeWalletStorage, nativeWalletStorage } from "@/lib/wallet-storage";

export function WalletStorageGate({ children }: { children: ReactNode }) {
  // Only the native app has storage to open first; the website renders at once,
  // so the server-sent page already carries the splash and the page content.
  const [ready, setReady] = useState(() => !nativeWalletStorage());
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setError("");
    initializeWalletStorage().then(() => { if (live) setReady(true); }).catch(() => {
      if (live) setError("Secure wallet storage could not be opened or migration could not be verified. Your original saved copies were not deleted. Keep your recovery backup before upgrading from the hosted app.");
    });
    return () => { live = false; };
  }, [attempt]);
  if (error) return <div className="app-safe-screen flex min-h-dvh flex-col items-center justify-center gap-4 px-5"><p role="alert">{error}</p><button className="btn" onClick={() => setAttempt((n) => n + 1)}>Retry secure storage</button></div>;
  if (!ready) return <p role="status" className="sr-only">Opening secure wallet storage…</p>;
  return children;
}
