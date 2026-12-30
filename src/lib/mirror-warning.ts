import { useEffect, useState } from "react";

/** Show a calm cache notice only after Hedera has been unreachable long enough to matter. */
export function useMirrorWarning(failed: boolean, hasCachedData: boolean, sustainMs = 45_000) {
  const [since, setSince] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!failed) {
      setSince(null);
      return;
    }
    setSince((prev) => prev ?? Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [failed]);

  if (!failed || since == null || now - since < sustainMs) return null;
  return hasCachedData
    ? "Showing last known balance."
    : "Hedera is taking longer than usual to respond.";
}
