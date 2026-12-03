import { useEffect, useState } from "react";
import { contactFor } from "./contacts";

/** Highlighted start and end of a Hedera or EVM address so users can verify it visually. */
export function addressEdges(addr: string): { start: string; end: string; compact: string } {
  const clean = addr.trim();
  if (/^0x[0-9a-f]{40}$/i.test(clean)) {
    const start = clean.slice(0, 6);
    const end = clean.slice(-4);
    return { start, end, compact: `${start}…${end}` };
  }
  if (/^0\.0\.\d+$/.test(clean)) {
    const num = clean.slice(4);
    if (num.length <= 4) return { start: clean, end: clean, compact: clean };
    const start = `0.0.${num.slice(0, 2)}`;
    const end = num.slice(-3);
    return { start, end, compact: `${start}…${end}` };
  }
  if (clean.length <= 10) return { start: clean, end: clean, compact: clean };
  const start = clean.slice(0, 5);
  const end = clean.slice(-4);
  return { start, end, compact: `${start}…${end}` };
}

export function isKnownAddress(addr: string, selfAccount?: string | null): { known: boolean; name?: string } {
  const clean = addr.trim();
  if (!clean) return { known: false };
  if (selfAccount && clean.toLowerCase() === selfAccount.trim().toLowerCase()) {
    return { known: true, name: "Your wallet" };
  }
  const c = contactFor(clean);
  if (c) return { known: true, name: c.name };
  return { known: false };
}

export type TokenRiskLevel = "verified" | "unknown" | "suspicious";
export type TokenRisk = { level: TokenRiskLevel; reason?: string };

const WELL_KNOWN_SYMBOLS = new Set(["HBAR", "WHBAR", "USDC", "USDT", "SAUCE", "HBARX", "WBTC", "WETH", "PACK", "HST", "DOVU", "KARATE"]);
const PHISHING_RE = /(https?:\/\/|www\.|\.(com|io|xyz|net|org|app|site|claim|airdrop|gift)\b|t\.me\/|discord\.gg|claim\s+(now|reward|bonus|free|airdrop)|visit\s+to\s+claim|free\s+(hbar|usdc|airdrop))/i;

/** Detect unverified or likely scam/spam HTS tokens before display or association. */
export function assessTokenSafety(input: {
  id: string;
  symbol?: string | undefined;
  name?: string | undefined;
  verified?: boolean | undefined;
}): TokenRisk {
  if (input.verified) return { level: "verified" };
  const text = `${input.symbol ?? ""} ${input.name ?? ""}`.trim();
  if (PHISHING_RE.test(text)) {
    return {
      level: "suspicious",
      reason: "Name or symbol contains a link or phishing wording. Do not visit URLs in token names.",
    };
  }
  const sym = (input.symbol ?? "").trim().toUpperCase();
  if (sym && WELL_KNOWN_SYMBOLS.has(sym)) {
    return {
      level: "suspicious",
      reason: `Unverified token using the well-known symbol "${sym}". May be an impersonator.`,
    };
  }
  return {
    level: "unknown",
    reason: "Not on the verified Hedera token list. Only interact if you recognize the sender.",
  };
}

const HIDDEN_TOKENS_KEY = "orion.hiddenTokens.v1";
const HIDDEN_EVT = "orion:hidden-tokens";

export function readHiddenTokens(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(HIDDEN_TOKENS_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeHiddenTokens(ids: string[]) {
  localStorage.setItem(HIDDEN_TOKENS_KEY, JSON.stringify([...new Set(ids)]));
  window.dispatchEvent(new Event(HIDDEN_EVT));
}

export function hideToken(tokenId: string) {
  writeHiddenTokens([...readHiddenTokens(), tokenId]);
}

export function unhideToken(tokenId: string) {
  writeHiddenTokens(readHiddenTokens().filter((id) => id !== tokenId));
}

export function useHiddenTokens(): string[] {
  const [list, setList] = useState<string[]>([]);
  useEffect(() => {
    const load = () => setList(readHiddenTokens());
    load();
    window.addEventListener(HIDDEN_EVT, load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener(HIDDEN_EVT, load);
      window.removeEventListener("storage", load);
    };
  }, []);
  return list;
}

export type ApprovalSummary = {
  /** Plain-English action title, e.g. "Send HBAR", "Swap tokens", "Allow token in wallet". */
  action: string;
  /** Primary amount label, e.g. "50 HBAR" or "100 USDC". */
  amount?: string | undefined;
  /** HBAR value of the transaction amount (for fiat conversion & spending threshold check). */
  amountHbar?: number | undefined;
  /** Recipient account ID or EVM address, if applicable. */
  recipient?: string | undefined;
  /** Estimated Hedera network fee in HBAR. */
  feeHbar: number;
  /** Optional extra service fee in HBAR (e.g. swaps). */
  serviceFeeHbar?: number | undefined;
  /** Optional human-readable note or memo. */
  note?: string | undefined;
  /** Extra warning lines to highlight before signing. */
  warnings?: string[] | undefined;
};