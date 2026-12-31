// SentX marketplace rows, validated before anything is shown or traded. Client-safe: no keys, no network.
import { nftUrls } from "./nfts";
import { rarityFromRow, type NftRarity } from "./nft-rarity";

const ID = /^0\.0\.\d{1,12}$/;
export const isHederaId = (value: unknown): value is string => typeof value === "string" && ID.test(value);

export type MarketListing = {
  token: string; serial: number; name: string; collection: string; price: number; seller: string;
  listedAt: number | null; images: string[]; evm: boolean; rarity: NftRarity | null;
};
export type MarketEventType = "listed" | "price_changed" | "sold" | "delisted";
export type MarketEvent = {
  id: string; type: MarketEventType; token: string; serial: number; name: string; price: number | null;
  seller: string | null; buyer: string | null; at: number; images: string[]; rarity: NftRarity | null;
};
export type MarketOffer = { id: string; token: string; serial: number | null; buyer: string; seller: string | null; price: number; listedPrice: number | null; at: number | null; status: string };
/** One NFT in a collection with its market status: for sale at a price, or not listed. */
export type CollectionNft = { token: string; serial: number; name: string; images: string[]; listed: boolean; price: number | null; seller: string | null; listedAt: number | null; rarity: NftRarity | null };
export type CollectionRow = { token: string; name: string; creator: string; floor: number | null; volume: number | null; sales: number | null; owners: number | null; supply: number | null; url: string; listed: number | null };
export type ListingState = { listed: boolean; price: number | null; seller: string | null };
export type BuyQuote = { quotable: boolean; price: number | null; seller: string | null; reason: string | null; associated: boolean | null; affordable: boolean | null };

export const EVENT_LABELS: Record<MarketEventType, string> = { listed: "Listed", price_changed: "Price changed", sold: "Sold", delisted: "Delisted" };

const text = (value: unknown, max = 140) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const whole = (value: unknown) => { const n = typeof value === "number" || typeof value === "string" ? Number(value) : NaN; return Number.isSafeInteger(n) && n > 0 ? n : null; };
const amount = (value: unknown) => { const n = typeof value === "number" || typeof value === "string" ? Number(value) : NaN; return Number.isFinite(n) && n > 0 && n < 1e12 ? n : null; };
/** SentX dates are UTC without a zone mark. */
export function sentxTime(value: unknown): number | null {
  if (typeof value !== "string" || !value) return null;
  const at = Date.parse(/Z|[+-]\d\d:?\d\d$/.test(value) ? value : `${value.replace(" ", "T")}Z`);
  return Number.isFinite(at) ? at : null;
}

/** Safe picture addresses for a SentX image reference, including on-chain (hcs) artwork served by SentX's picture host. */
export function sentxImages(value: unknown): string[] {
  if (typeof value !== "string") return [];
  const ref = value.trim();
  const inscribed = /^hcs:\/\/\d+\/(0\.0\.\d{1,12})$/.exec(ref);
  // Artwork written onto Hedera itself (a Hashinal) is read through the inscription host, then SentX's picture host.
  if (inscribed) return [`https://kiloscribe.com/api/inscription-cdn/${inscribed[1]}?network=mainnet`, `https://sentx.b-cdn.net/${ref}?optimizer=image`];
  return nftUrls(ref);
}

const hbarOnly = (row: Record<string, unknown>) => {
  const token = row["paymentToken"];
  const symbol = token && typeof token === "object" ? (token as Record<string, unknown>)["symbol"] : row["priceSymbol"] ?? row["salePriceSymbol"];
  return symbol === undefined || symbol === null || symbol === "HBAR";
};

/** One row of SentX's listings feed. Listings priced in anything but HBAR are left out. */
export function listingFromRow(value: unknown): MarketListing | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const token = row["nftTokenAddress"], serial = whole(row["nftSerialId"] ?? row["serialId"]), price = amount(row["salePrice"]), seller = row["sellerAccount"] ?? row["sellerAddress"];
  if (!isHederaId(token) || !isHederaId(seller) || serial === null || price === null || !hbarOnly(row)) return null;
  if (row["isAvailableForPurchase"] !== undefined && Number(row["isAvailableForPurchase"]) !== 1) return null;
  return { token, serial, name: text(row["nftName"]) || `#${serial}`, collection: text(row["collectionName"]), price, seller,
    listedAt: sentxTime(row["listingDate"] ?? row["saleDate"]), images: sentxImages(row["nftImage"]), evm: whole(row["token_type_id"]) !== null, rarity: null };
}

/** One row of a collection's NFT list that is for sale, with its rarity. */
export function collectionListingFromRow(token: string, supply: number | null, value: unknown): MarketListing | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const serial = whole(row["serialId"]), price = amount(row["listingPrice"]), seller = row["sellerAddress"];
  if (row["isListed"] !== true || serial === null || price === null || !isHederaId(seller)) return null;
  return { token, serial, name: text(row["name"]) || `#${serial}`, collection: "", price, seller, listedAt: sentxTime(row["listingDate"]),
    images: sentxImages(row["image"]), evm: false, rarity: rarityFromRow({ ...row, token, nftcount: supply }) };
}

/** Any NFT of a collection, listed or not. A listing without a usable HBAR price counts as not listed. */
export function collectionNftFromRow(token: string, supply: number | null, value: unknown): CollectionNft | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const serial = whole(row["serialId"]);
  if (serial === null) return null;
  const price = amount(row["listingPrice"]), seller = row["sellerAddress"];
  const listed = row["isListed"] === true && price !== null && isHederaId(seller);
  return { token, serial, name: text(row["name"]) || `#${serial}`, images: sentxImages(row["image"]), listed, price: listed ? price : null, seller: listed ? seller as string : null,
    listedAt: listed ? sentxTime(row["listingDate"]) : null, rarity: rarityFromRow({ ...row, token, nftcount: supply }) };
}

/** One collection from SentX's collection rankings. */
export function collectionFromRow(value: unknown): CollectionRow | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const token = row["token"];
  if (!isHederaId(token)) return null;
  const count = (v: unknown) => { const n = Number(v); return (typeof v === "number" || typeof v === "string") && v !== "" && Number.isFinite(n) && n >= 0 ? n : null; };
  const slug = text(row["slug"], 80);
  return { token, name: text(row["name"]) || token, creator: "", floor: amount(row["floor"]), volume: count(row["volumetotal"] ?? row["volume"]), sales: count(row["sales"]), owners: count(row["owners"]), supply: count(row["supply"]),
    url: /^[a-z0-9-]+$/.test(slug) ? `https://sentx.io/nft-marketplace/${slug}` : "https://sentx.io/nft-marketplace/collections", listed: count(row["listed"]) };
}

export function eventFromRow(value: unknown): MarketEvent | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const type = row["eventType"], token = row["token"], serial = whole(row["serialId"]), at = whole(row["eventDateUnix"]);
  if ((type !== "listed" && type !== "price_changed" && type !== "sold" && type !== "delisted") || !isHederaId(token) || serial === null || at === null || !hbarOnly(row)) return null;
  const seller = row["sellerAddress"], buyer = row["buyerAddress"];
  return { id: `${type}/${token}/${serial}/${at}`, type, token, serial, name: text(row["nftName"]) || `#${serial}`, price: amount(row["price"]),
    seller: isHederaId(seller) ? seller : null, buyer: isHederaId(buyer) ? buyer : null, at: at * 1000, images: [], rarity: null };
}

export function offerFromRow(value: unknown): MarketOffer | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const token = row["token"], buyer = row["buyerAccount"], seller = row["sellerAccount"], price = amount(row["offeredPrice"]);
  if (!isHederaId(token) || !isHederaId(buyer) || price === null) return null;
  const serial = whole(row["serialId"]), at = sentxTime(row["offerDate"]);
  return { id: `${token}/${serial ?? 0}/${buyer}/${at ?? 0}/${price}`, token, serial, buyer, seller: isHederaId(seller) ? seller : null, price, listedPrice: amount(row["listedPrice"]), at, status: text(row["statusName"], 30) || "Offer" };
}

/** Picture and rarity that SentX's activity feed publishes for an NFT, keyed token/serial. */
export function activityExtras(rows: unknown): Map<string, { images: string[]; rarity: NftRarity | null; collection: string }> {
  const found = new Map<string, { images: string[]; rarity: NftRarity | null; collection: string }>();
  if (!Array.isArray(rows)) return found;
  for (const value of rows) {
    if (!value || typeof value !== "object") continue;
    const row = value as Record<string, unknown>;
    const token = row["nftTokenAddress"], serial = whole(row["nftSerialId"]);
    if (!isHederaId(token) || serial === null || found.has(`${token}/${serial}`)) continue;
    found.set(`${token}/${serial}`, { images: sentxImages(row["nftImage"]), rarity: rarityFromRow({ ...row, token, serial }), collection: text(row["collectionName"]) });
  }
  return found;
}

/** A listing price typed by the owner: SentX takes whole HBAR only, at least 1. */
export function parseListPrice(value: string): number | null {
  const typed = value.trim().replace(/,/g, "");
  if (!/^\d{1,9}$/.test(typed)) return null;
  const price = Number(typed);
  return price >= 1 ? price : null;
}

export function shortDate(at: number | null): string {
  return at === null ? "" : new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function timeAgo(at: number | null, now = Date.now()): string {
  if (at === null) return "";
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < 45) return "just now";
  if (seconds < 3600) return `${Math.max(1, Math.round(seconds / 60))}m ago`;
  if (seconds < 86_400) return `${Math.round(seconds / 3600)}h ago`;
  return `${Math.round(seconds / 86_400)}d ago`;
}
