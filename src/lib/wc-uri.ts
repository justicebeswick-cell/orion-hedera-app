// Finds a WalletConnect pairing code in whatever the owner pasted, scanned or was sent back with.
const WC = /wc:[0-9a-f]+@2\?[^\s"'<>]+/i;

/** Returns the pairing code, also when it is wrapped in a link such as …?uri=wc%3A… */
export function extractWcUri(text: string | null | undefined): string | null {
  const value = (text ?? "").trim();
  if (!value || value.length > 4096) return null;
  const direct = value.match(WC);
  if (direct) return direct[0];
  try {
    const decoded = decodeURIComponent(value);
    return decoded.match(WC)?.[0] ?? null;
  } catch { return null; }
}
