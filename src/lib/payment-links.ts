import { ACCOUNT_RE } from "./hedera";
import { EVM_RE, isHbarRecipient, parseQrRecipient, parseTypedAccountId } from "./recipient";

export type PaymentRequest = {
  to: string;
  amount?: string;
  memo?: string;
};

export const CANONICAL_ORIGIN = "https://orion-hedera.app";

function cleanAmount(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  // Limit to 8 decimal places (Hedera tinybar precision)
  return String(Math.round(n * 1e8) / 1e8);
}

function cleanMemo(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim().slice(0, 100);
  return trimmed || undefined;
}

/** Build a shareable Orion deep link that opens Send prefilled with recipient, optional amount, and optional note. */
export function buildPaymentRequestUrl(req: PaymentRequest, origin = CANONICAL_ORIGIN): string {
  const to = req.to.trim();
  if (!isHbarRecipient(to)) throw new Error("Invalid Hedera recipient address.");
  const base = origin.replace(/\/+$/, "");
  const params = new URLSearchParams({ section: "send", to });
  const amount = cleanAmount(req.amount);
  const memo = cleanMemo(req.memo);
  if (amount) params.set("amount", amount);
  if (memo) params.set("memo", memo);
  return `${base}/vault?${params.toString()}`;
}

/** Parse an Orion payment URL, hedera:/web+hedera: URI, or raw QR payload into a structured payment request. */
export function parsePaymentRequest(input: string, allowEvm = true): PaymentRequest | null {
  const raw = input.trim();
  if (!raw) return null;

  // 1. Orion or any http(s) URL carrying query params (?to=...&amount=...&memo=... or ?uri=...)
  if (/^https?:\/\//i.test(raw)) {
    try {
      const u = new URL(raw);
      const nested = u.searchParams.get("uri");
      if (nested) return parsePaymentRequest(nested, allowEvm);
      const toParam = u.searchParams.get("to") ?? u.searchParams.get("recipient") ?? "";
      const to = isHbarRecipient(toParam)
        ? (EVM_RE.test(toParam.trim()) ? toParam.trim().toLowerCase() : parseTypedAccountId(toParam) ?? toParam.trim())
        : parseQrRecipient(raw, allowEvm);
      if (!to) return null;
      const amount = cleanAmount(u.searchParams.get("amount"));
      const memo = cleanMemo(u.searchParams.get("memo") ?? u.searchParams.get("note"));
      return { to, ...(amount ? { amount } : {}), ...(memo ? { memo } : {}) };
    } catch {
      return null;
    }
  }

  // 2. hedera: or web+hedera: URI (e.g. web+hedera:0.0.12345?amount=25&memo=Rent)
  if (/^(?:web\+)?hedera:/i.test(raw)) {
    const withoutScheme = raw.replace(/^(?:web\+)?hedera:\/{0,2}/i, "");
    const [target = "", query = ""] = withoutScheme.split("?");
    const to = parseQrRecipient(target, allowEvm);
    if (!to) return null;
    const params = new URLSearchParams(query);
    const amount = cleanAmount(params.get("amount"));
    const memo = cleanMemo(params.get("memo") ?? params.get("note"));
    return { to, ...(amount ? { amount } : {}), ...(memo ? { memo } : {}) };
  }

  // 3. Plain Hedera account ID (with optional checksum) or EVM address
  const to = parseQrRecipient(raw, allowEvm);
  if (!to) return null;
  return { to: ACCOUNT_RE.test(to) ? to : to.toLowerCase() };
}

/** Human-readable share message for Web Share API or messaging apps. */
export function buildShareText(req: PaymentRequest, url: string): string {
  const amount = cleanAmount(req.amount);
  const memo = cleanMemo(req.memo);
  if (amount && memo) return `Requesting ${amount} HBAR (${memo}) via Orion: ${url}`;
  if (amount) return `Requesting ${amount} HBAR via Orion: ${url}`;
  return `Send HBAR to my Hedera account (${req.to}) via Orion: ${url}`;
}