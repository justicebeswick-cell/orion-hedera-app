// Live Hedera NFT market figures from SentX's public, keyless feed. Read-only: nothing here signs or spends.
const API = "https://api.sentx.io/v1/public";
export const MARKET_HOME = "https://sentx.io/nft-marketplace/collections";

export type MarketCollection = { token: string; name: string; creator: string; floor: number | null; volume: number | null; sales: number | null; owners: number | null; supply: number | null; url: string };
export type MarketFacts = MarketCollection & { highestOffer: number | null; floor24hAgo: number | null };
export type MarketSummary = { volume24h: number | null; sales24h: number | null; collections: number | null };

const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null);
const text = (value: unknown, max = 120) => (typeof value === "string" ? value.slice(0, max) : "");
const TOKEN = /^0\.0\.\d{1,12}$/;

/** Market pages come from a third party, so only the marketplace's own secure address is ever opened. */
export function marketUrl(value: unknown): string {
  try {
    const url = new URL(typeof value === "string" ? value : "");
    if (url.protocol === "https:" && (url.hostname === "sentx.io" || url.hostname === "www.sentx.io") && !url.username && !url.password) return url.href;
  } catch { /* fall through */ }
  return MARKET_HOME;
}

function collection(row: unknown): MarketCollection | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  const token = text(r["token"], 20);
  if (!TOKEN.test(token)) return null;
  return { token, name: text(r["name"]) || token, creator: text(r["creator"]), floor: num(r["floor"]), volume: num(r["volume"] ?? r["volume24h"]), sales: num(r["sales"] ?? r["sales24h"]), owners: num(r["owners"]), supply: num(r["supply"] ?? r["nfts"]), url: marketUrl(r["marketplaceUrl"]) };
}

async function read(path: string): Promise<Record<string, unknown>> {
  const response = await fetch(`${API}${path}`, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(15000) });
  if (response.status === 404) throw new Error("This collection is not on the market yet.");
  if (!response.ok) throw new Error("Market prices are unavailable. Try again.");
  const body: unknown = await response.json();
  if (!body || typeof body !== "object") throw new Error("Market prices are unavailable. Try again.");
  return body as Record<string, unknown>;
}

const rows = (value: unknown) => (Array.isArray(value) ? value.map(collection).filter((row): row is MarketCollection => !!row) : []);

export async function getTopCollections(): Promise<MarketCollection[]> {
  return rows((await read("/market/topcollections/facts?range=24h"))["collections"]);
}

export async function getMarketSummary(): Promise<MarketSummary> {
  const body = await read("/market/facts");
  return { volume24h: num(body["volume24h"]), sales24h: num(body["sales24h"]), collections: num(body["collectionsTracked"]) };
}

export async function searchCollections(query: string): Promise<MarketCollection[]> {
  const q = query.trim().slice(0, 60);
  if (q.length < 2) return [];
  return rows((await read(`/collection/resolve?q=${encodeURIComponent(q)}`))["matches"]);
}

export async function getCollectionFacts(token: string): Promise<MarketFacts> {
  if (!TOKEN.test(token)) throw new Error("This collection is not on the market yet.");
  const body = await read(`/collection/${token}/facts`);
  const base = collection(body);
  if (!base) throw new Error("This collection is not on the market yet.");
  return { ...base, highestOffer: num(body["highestOffer"]), floor24hAgo: num(body["floor24hAgo"]) };
}

export const hbar = (value: number | null) => (value === null ? "—" : `${value.toLocaleString("en-US", { maximumFractionDigits: value < 10 ? 2 : 0 })} ℏ`);
