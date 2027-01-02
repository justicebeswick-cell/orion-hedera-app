// Server-only access to SentX with the owner's keys. Never import from a component.
import { rarityFromRow, type NftRarity } from "./nft-rarity";

const API = "https://api.sentx.io";
const PROJECT = "Orion";
export class SentxUnavailable extends Error {}

function headers(extra: Record<string, string> = {}) {
  return { Accept: "application/json", "User-Agent": "Orion/1.0", "X-Sentx-Project": PROJECT, ...extra };
}

type Params = Record<string, string | number | undefined>;
type EdgeCache = { match(key: string): Promise<Response | undefined>; put(key: string, response: Response): Promise<void> };
/** The hosting edge's shared store, so one answer from SentX serves every visitor for a short while. Absent in development and tests. */
function edgeCache(): EdgeCache | null {
  return (globalThis as { caches?: { default?: EdgeCache } }).caches?.default ?? null;
}
/** Seconds an answer may be reused. Rarity lists rarely change; prices and purchase checks are always read fresh. */
function reuseSeconds(path: string, params: Params): number {
  if (path === "token/nft" || path === "market/quote") return 0;
  if (path === "token/nfts" && params["sortBy"] === "serial") return 600;
  if (path === "market/topcollections") return 300;
  if (path === "token/accountnfts") return 60;
  return 15;
}
function address(path: string, params: Params): URL {
  const url = new URL(`${API}/v1/public/${path}`);
  for (const [name, value] of Object.entries(params).sort(([a], [b]) => a.localeCompare(b))) if (value !== undefined && value !== "") url.searchParams.set(name, String(value));
  return url;
}
const cacheKey = (url: URL) => `https://sentx-cache.orion-hedera.app${url.pathname}${url.search}`;

/** A recent shared answer, if the edge still holds one. Costs no SentX request. */
export async function sentxPeek(path: string, params: Params = {}): Promise<Record<string, unknown> | null> {
  const cache = edgeCache();
  if (!cache || reuseSeconds(path, params) === 0) return null;
  try {
    const hit = await cache.match(cacheKey(address(path, params)));
    const body: unknown = hit ? await hit.json() : null;
    return body && typeof body === "object" ? body as Record<string, unknown> : null;
  } catch { return null; }
}

/** Read-only marketplace data with the owner's public-data key. */
export async function sentxRead(path: string, params: Params = {}): Promise<Record<string, unknown>> {
  const key = process.env["SENTX_API_KEY"];
  if (!key) throw new SentxUnavailable("SentX is not connected.");
  const shared = await sentxPeek(path, params);
  if (shared) return shared;
  const url = address(path, params);
  const response = await fetch(url, { headers: headers({ "x-api-key": key }), signal: AbortSignal.timeout(15000) });
  if (!response.ok) {
    console.error(`SentX read ${path} failed [${response.status}]: ${(await response.text()).slice(0, 300)}`);
    throw new SentxUnavailable("SentX is unavailable right now.");
  }
  const body: unknown = await response.json();
  if (!body || typeof body !== "object" || (body as Record<string, unknown>)["success"] === false) throw new SentxUnavailable("SentX is unavailable right now.");
  const seconds = reuseSeconds(path, params), cache = edgeCache();
  if (cache && seconds > 0) {
    try { await cache.put(cacheKey(url), new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${seconds}` } })); } catch { /* the answer is still returned */ }
  }
  return body as Record<string, unknown>;
}

export const sentxTradeEnabled = () => !!process.env["SENTX_AFFILIATE_KEY"];

/** Trade preparation and confirmation with the owner's affiliate key. The key travels only in SentX's own query parameter. */
export async function sentxTrade(path: string, params: Record<string, string | number>, body?: Record<string, unknown>): Promise<Record<string, unknown>> {
  const key = process.env["SENTX_AFFILIATE_KEY"];
  if (!key) throw new SentxUnavailable("Trading inside Orion is not switched on yet.");
  const url = new URL(`${API}/v1/affiliate/market/${path}`);
  url.searchParams.set("apikey", key);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, String(value));
  const response = await fetch(url, { method: "POST", headers: headers({ "content-type": "application/json" }), body: JSON.stringify(body ?? {}), signal: AbortSignal.timeout(25000) });
  const raw = await response.text();
  let parsed: unknown = null;
  try { parsed = JSON.parse(raw); } catch { /* not JSON */ }
  if (!parsed || typeof parsed !== "object") {
    console.error(`SentX trade ${path} failed [${response.status}]: ${raw.replaceAll(key, "[key]").slice(0, 300)}`);
    throw new SentxUnavailable("SentX could not prepare this right now.");
  }
  if (!response.ok) console.error(`SentX trade ${path} answered [${response.status}]: ${raw.replaceAll(key, "[key]").slice(0, 300)}`);
  return parsed as Record<string, unknown>;
}

const PAGE = 200;
/** The most new SentX requests one rarity lookup may cause, however many NFTs it names. */
export const MAX_RARITY_READS = 8;

/** Genuine rarity for chosen NFTs, read from each collection's SentX list. NFTs SentX has no rank for are left out. */
export async function sentxRarities(items: { token: string; serial: number }[], maxReads = MAX_RARITY_READS): Promise<NftRarity[]> {
  if (items.length > 200) throw new SentxUnavailable("Choose at most 200 NFTs per request.");
  const budget = Math.min(Math.max(0, maxReads), MAX_RARITY_READS);
  const pages = new Map<string, Promise<{ rows: Record<string, unknown>[]; total: number | null } | null>>();
  let reads = 0;
  const page = (token: string, number: number) => {
    const id = `${token}/${number}`;
    let pending = pages.get(id);
    if (!pending) {
      const params = { token, limit: PAGE, page: number, sortBy: "serial", sortDirection: "ASC" };
      // A shared recent answer is free; only new requests to SentX count against this lookup's allowance.
      pending = sentxPeek("token/nfts", params).then((shared) => {
        if (shared) return shared;
        if (reads >= budget) return null;
        reads += 1;
        return sentxRead("token/nfts", params);
      }).then((body) => {
        if (!body) return null;
        const rows = Array.isArray(body["nfts"]) ? (body["nfts"] as unknown[]).filter((row): row is Record<string, unknown> => !!row && typeof row === "object") : [];
        const total = Number(body["total"]);
        return { rows, total: Number.isFinite(total) && total > 0 ? total : null };
      }, () => null);
      pages.set(id, pending);
    }
    return pending;
  };
  const one = async ({ token, serial }: { token: string; serial: number }): Promise<NftRarity | null> => {
    // Burned serials shift positions, so start at the page the serial would be on and step toward it.
    let number = Math.max(1, Math.ceil(serial / PAGE));
    for (let hop = 0; hop < 4; hop += 1) {
      const result = await page(token, number);
      if (!result || result.rows.length === 0) { if (number > 1 && result) { number -= 1; continue; } return null; }
      const row = result.rows.find((candidate) => Number(candidate["serialId"]) === serial);
      if (row) return rarityFromRow({ ...row, token, nftcount: result.total });
      const first = Number(result.rows[0]?.["serialId"]), last = Number(result.rows[result.rows.length - 1]?.["serialId"]);
      if (serial < first && number > 1) number -= 1;
      else if (serial > last) number += 1;
      else return null;
    }
    return null;
  };
  const found: NftRarity[] = [];
  for (let start = 0; start < items.length; start += 4) {
    const batch = await Promise.all(items.slice(start, start + 4).map(one));
    for (const rarity of batch) if (rarity) found.push(rarity);
  }
  return found;
}
