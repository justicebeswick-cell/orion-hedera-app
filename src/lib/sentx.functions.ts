import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { sentxRarities, sentxRead, sentxTrade, sentxTradeEnabled, SentxUnavailable } from "./sentx.server";
import { activityExtras, collectionFromRow, collectionListingFromRow, collectionNftFromRow, type CollectionNft, type CollectionRow, eventFromRow, listingFromRow, offerFromRow, type BuyQuote, type ListingState, type MarketEvent, type MarketListing, type MarketOffer } from "./sentx";

const id = z.string().regex(/^0\.0\.\d{1,12}$/);
const serial = z.number().int().min(1).max(2_147_483_647);
const failure = (error: unknown) => (error instanceof SentxUnavailable ? error.message : "SentX is unavailable right now.");
const list = (value: unknown) => (Array.isArray(value) ? value : []);
const shortCache = () => setResponseHeader("Cache-Control", "public, max-age=8");

/** Newest listings across SentX, one collection's listings, or one wallet's listings — each with its genuine rarity where published. */
export const getSentxListings = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ token: id.optional(), seller: id.optional() }).parse(input ?? {}))
  .handler(async ({ data }): Promise<{ listings: MarketListing[]; error: string | null }> => {
    try {
      shortCache();
      if (data.token && !data.seller) {
        const body = await sentxRead("token/nfts", { token: data.token, sortBy: "listingDate", sortDirection: "DESC", limit: 60, page: 1 });
        const total = Number(body["total"]);
        const supply = Number.isFinite(total) && total > 0 ? total : null;
        shortCache();
        return { listings: list(body["nfts"]).map((row) => collectionListingFromRow(data.token!, supply, row)).filter((row): row is MarketListing => !!row), error: null };
      }
      if (data.seller) {
        const body = await sentxRead("market/listings", { filterUserAccount: data.seller, token: data.token, limit: 60, sortBy: "listingDate", sortDirection: "DESC" });
        const listings = list(body["marketListings"]).map(listingFromRow).filter((row): row is MarketListing => !!row && row.seller === data.seller);
        const rarities = new Map((await sentxRarities(listings.filter((row) => !row.evm).slice(0, 24))).map((rarity) => [`${rarity.token}/${rarity.serial}`, rarity]));
        return { listings: listings.map((row) => ({ ...row, rarity: rarities.get(`${row.token}/${row.serial}`) ?? null })), error: null };
      }
      const [body, activity] = await Promise.all([
        sentxRead("market/listings", { limit: 36, sortBy: "listingDate", sortDirection: "DESC" }),
        sentxRead("market/activity", { amount: 100, activityFilter: "Listings" }).catch(() => ({} as Record<string, unknown>)),
      ]);
      const extras = activityExtras(activity["marketActivity"]);
      shortCache();
      return { listings: list(body["marketListings"]).map(listingFromRow).filter((row): row is MarketListing => !!row).map((row) => {
        const extra = extras.get(`${row.token}/${row.serial}`);
        return extra ? { ...row, rarity: extra.rarity, collection: extra.collection, images: row.images.length ? row.images : extra.images } : row;
      }), error: null };
    } catch (error) { return { listings: [], error: failure(error) }; }
  });

/** The collections SentX ranks across today, the month and the year, biggest all-time volume first. */
export const getSentxCollections = createServerFn({ method: "GET" })
  .handler(async (): Promise<{ collections: CollectionRow[]; error: string | null }> => {
    try {
      const bodies = await Promise.all([365, 30, 7, 1].map((range) => sentxRead("market/topcollections", { range }).catch(() => null)));
      if (bodies.every((body) => !body)) throw new SentxUnavailable("SentX is unavailable right now.");
      const found = new Map<string, CollectionRow>();
      for (const body of bodies) for (const row of list(body?.["collections"]).map(collectionFromRow)) if (row && !found.has(row.token)) found.set(row.token, row);
      setResponseHeader("Cache-Control", "public, max-age=60");
      return { collections: [...found.values()].sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0)), error: null };
    } catch (error) { return { collections: [], error: failure(error) }; }
  });

const NFT_PAGE = 60;
/** One page of every NFT in a collection with its status, or only the ones for sale (newest listing first). */
export const getSentxCollectionNfts = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ token: id, page: z.number().int().min(1).max(100_000), sale: z.boolean().optional() }).parse(input))
  .handler(async ({ data }): Promise<{ nfts: CollectionNft[]; total: number | null; more: boolean; error: string | null }> => {
    try {
      const body = await sentxRead("token/nfts", { token: data.token, limit: NFT_PAGE, page: data.page, sortBy: data.sale ? "listingDate" : "serial", sortDirection: data.sale ? "DESC" : "ASC" });
      const total = Number(body["total"]);
      const supply = Number.isFinite(total) && total > 0 ? total : null;
      const raw = list(body["nfts"]);
      const all = raw.map((row) => collectionNftFromRow(data.token, supply, row)).filter((row): row is CollectionNft => !!row);
      const nfts = data.sale ? all.filter((row) => row.listed) : all;
      shortCache();
      // For-sale pages end when a page stops holding listings; the full list ends at the collection's size.
      const more = raw.length >= NFT_PAGE && (data.sale ? nfts.length === all.length : supply === null || data.page * NFT_PAGE < supply);
      return { nfts, total: supply, more, error: null };
    } catch (error) { return { nfts: [], total: null, more: false, error: failure(error) }; }
  });

/** Everything happening on SentX right now: listings, price changes, sales and delistings. */
export const getSentxEvents = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ token: id.optional(), serial: serial.optional() }).parse(input ?? {}))
  .handler(async ({ data }): Promise<{ events: MarketEvent[]; error: string | null }> => {
    try {
      const one = data.token && data.serial ? data.serial : undefined;
      const [body, activity] = await Promise.all([
        sentxRead("market/events", { limit: one ? 40 : 60, token: data.token, serial: one }),
        one ? Promise.resolve({} as Record<string, unknown>) : sentxRead("market/activity", { amount: 100, token: data.token }).catch(() => ({} as Record<string, unknown>)),
      ]);
      const extras = activityExtras(activity["marketActivity"]);
      shortCache();
      return { events: list(body["events"]).map(eventFromRow).filter((row): row is MarketEvent => !!row).map((row) => {
        const extra = extras.get(`${row.token}/${row.serial}`);
        return extra ? { ...row, images: extra.images, rarity: extra.rarity } : row;
      }), error: null };
    } catch (error) { return { events: [], error: failure(error) }; }
  });

/** Offers on SentX for a collection, one NFT, or made and received by one wallet. Viewing only. */
export const getSentxOffers = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ token: id.optional(), serial: serial.optional(), account: id.optional() }).parse(input ?? {}))
  .handler(async ({ data }): Promise<{ offers: MarketOffer[]; error: string | null }> => {
    try {
      const body = await sentxRead("market/offers", { token: data.token, serial: data.token ? data.serial : undefined, filterUserAccount: data.account, limit: 30 });
      shortCache();
      return { offers: list(body["response"]).map(offerFromRow).filter((row): row is MarketOffer => !!row), error: null };
    } catch (error) { return { offers: [], error: failure(error) }; }
  });

/** Whether one NFT is for sale right now and, for a buyer, whether SentX would accept the purchase. */
export const getSentxNftState = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ token: id, serial, buyer: id.optional() }).parse(input))
  .handler(async ({ data }): Promise<{ state: ListingState; quote: BuyQuote | null; trading: boolean; error: string | null }> => {
    const none: ListingState = { listed: false, price: null, seller: null };
    try {
      const body = await sentxRead("token/nft", { token: data.token, serial: data.serial });
      const row = body["listing"] && typeof body["listing"] === "object" ? body["listing"] as Record<string, unknown> : null;
      const price = Number(row?.["price"]);
      const hbar = row ? Number(row["paymentTokenId"] ?? 1) === 1 : false;
      const state: ListingState = body["isListed"] === true && row && hbar && Number.isFinite(price) && price > 0
        ? { listed: true, price, seller: typeof row["sellerAddress"] === "string" ? row["sellerAddress"] : null } : none;
      let quote: BuyQuote | null = null;
      if (state.listed && data.buyer) {
        const q = await sentxRead("market/quote", { token: data.token, serial: data.serial, buyer: data.buyer }).catch(() => null);
        if (q) {
          const buyer = q["buyer"] && typeof q["buyer"] === "object" ? q["buyer"] as Record<string, unknown> : {};
          const quoted = Number(q["price"]);
          quote = { quotable: q["quotable"] === true && q["currency"] === "HBAR", price: Number.isFinite(quoted) && quoted > 0 ? quoted : null,
            seller: typeof q["seller"] === "string" ? q["seller"] : null, reason: typeof q["reason"] === "string" ? q["reason"].slice(0, 60) : null,
            associated: typeof buyer["associated"] === "boolean" ? buyer["associated"] : null,
            affordable: typeof buyer["hbarBalanceCoversPrice"] === "boolean" ? buyer["hbarBalanceCoversPrice"] : null };
        }
      }
      return { state, quote, trading: sentxTradeEnabled(), error: null };
    } catch (error) { return { state: none, quote: null, trading: sentxTradeEnabled(), error: failure(error) }; }
  });

export const getSentxRarities = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ items: z.array(z.object({ token: id, serial })).max(24) }).parse(input))
  .handler(async ({ data }) => sentxRarities(data.items).catch(() => []));

export type PreparedTrade = { ok: true; bytes: string; code: string; spender: string | null; evm: boolean } | { ok: false; message: string; retryable: boolean };
const bytesOf = (value: unknown): string | null => {
  const data = value && typeof value === "object" ? (value as Record<string, unknown>)["data"] : null;
  if (!Array.isArray(data) || data.length === 0 || data.length > 12_000 || !data.every((byte) => Number.isInteger(byte) && byte >= 0 && byte <= 255)) return null;
  let binary = "";
  for (const byte of data as number[]) binary += String.fromCharCode(byte);
  return btoa(binary);
};
const said = (body: Record<string, unknown>, fallback: string) => (typeof body["apimessage"] === "string" && body["apimessage"] ? body["apimessage"].slice(0, 220) : fallback);

/** Asks SentX to prepare a purchase, a listing or a delisting. Nothing happens until the wallet checks and signs the result. */
export const prepareSentxTrade = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ kind: z.enum(["buy", "list", "unlist"]), token: id, serial, account: id, price: z.number().int().positive().max(2_147_483_647).optional() }).parse(input))
  .handler(async ({ data }): Promise<PreparedTrade> => {
    try {
      if (data.kind !== "unlist" && data.price === undefined) return { ok: false, message: "A price is needed.", retryable: false };
      const path = data.kind === "buy" ? "buynft" : data.kind === "list" ? "listnft" : "unlistnft";
      // SentX reads these from the request body on some routes and from the address on others, so both carry them.
      const fields = { token_address: data.token, serial_number: data.serial, user_address: data.account, ...(data.price !== undefined ? { price: data.price } : {}) };
      const body = await sentxTrade(path, fields, fields);
      const bytes = bytesOf(body["transBytes"]);
      const code = typeof body["saleVerificationCode"] === "string" ? body["saleVerificationCode"] : "";
      if (body["success"] !== true || !bytes || !code) return { ok: false, message: said(body, "SentX could not prepare this right now."), retryable: body["retryable"] === true };
      return { ok: true, bytes, code, spender: typeof body["spender"] === "string" ? body["spender"] : null, evm: body["isEvmNft"] === true };
    } catch (error) { return { ok: false, message: failure(error), retryable: false }; }
  });

/** Tells SentX the wallet's transaction went through, so it records the sale, listing or delisting. SentX verifies it on Hedera itself. */
export const confirmSentxTrade = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ kind: z.enum(["buy", "list", "unlist"]), code: z.string().min(4).max(200), transactionId: z.string().regex(/^0\.0\.\d{1,12}[@-]\d{1,12}[.-]\d{1,9}$/), account: id }).parse(input))
  .handler(async ({ data }): Promise<{ ok: boolean; retryable: boolean; message: string }> => {
    try {
      const path = data.kind === "buy" ? "buynftres" : data.kind === "list" ? "listnftres" : "unlistnftres";
      const body = await sentxTrade(path, { saleVerificationCode: data.code }, { saleVerificationCode: data.code, transactionId: data.transactionId, user_address: data.account });
      if (body["success"] === true) return { ok: true, retryable: false, message: "" };
      const code = typeof body["errorCode"] === "string" ? body["errorCode"] : "";
      const retryable = body["retryable"] === true || /TXUNCONFIRMED|LISTING_BUYER_LOCKED|TRADE_CHECK_UNAVAILABLE/.test(`${code} ${said(body, "")}`);
      return { ok: false, retryable, message: said(body, "SentX did not confirm this.") };
    } catch (error) { return { ok: false, retryable: true, message: failure(error) }; }
  });
