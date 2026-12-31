import { createServerFn } from "@tanstack/react-start";
import { rarityFromRow, type NftRarity } from "./nft-rarity";

const API = "https://gbackend.sentx.io/nftmanager/nfts2";
const ACCOUNT = /^0\.0\.\d{1,12}$/;
const MAX_PAGES = 10;

async function readRarityPage(accountId: string, page: number, nextlink: string | null): Promise<Record<string, unknown>> {
  // This is SentX's public, read-only wallet-inventory feed. No wallet session or signature is sent.
  const response = await fetch(API, {
    method: "POST",
    headers: { "content-type": "application/json", "X-Sentx-App": "sentx/0.21.259" },
    body: JSON.stringify({
      f: null, amount: 100, isAuctions: false, isMyBids: false, ismynfts: true, ismarket: false, isexplorer: false,
      filterListingStatus: "all", filterAuctionStatusNFTs: "all", filterAuctionBidCount: 0, filterAuctionReserve: "all",
      auctionTimeWindow: "all", auctionOutcome: "all", token_id: null, searchName: null, ac: null,
      creatorfriendlyurl: null, collection: null, filters: "[]", page, orderBy: "serial-asc", filterBy: "all",
      filterMyNFTs: false, signingAcct: null, authToken: null, a: null, nextlink, creator: null, isWatchlist: false,
      metadatastring: null, publicUserAddress: accountId, paymentTokenId: 1, paymentTokenAddress: null,
      allHTSTokens: false, isHashinals: false, isTopCols: false, priceFilterMin: null, priceFilterMax: null,
      rarityFilterMin: 1, rarityFilterMax: null, categoryId: null,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("NFT rarity is unavailable.");
  const body: unknown = await response.json();
  if (!body || typeof body !== "object" || (body as Record<string, unknown>)["success"] !== true) throw new Error("NFT rarity is unavailable.");
  return body as Record<string, unknown>;
}

/** Public rarity for the wallet's collectibles, served on the server because SentX does not allow cross-origin browser reads here. */
export const getWalletNftRarities = createServerFn({ method: "GET" })
  .inputValidator((input: { accountId: string }) => {
    const accountId = typeof input?.accountId === "string" ? input.accountId.trim() : "";
    if (!ACCOUNT.test(accountId)) throw new Error("Choose a numbered Hedera account.");
    return { accountId };
  })
  .handler(async ({ data }): Promise<NftRarity[]> => {
    const found = new Map<string, NftRarity>();
    let nextlink: string | null = null;
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const body = await readRarityPage(data.accountId, page, nextlink);
      const response = body["response"];
      const rows = response && typeof response === "object" ? (response as Record<string, unknown>)["nfts"] : null;
      if (!Array.isArray(rows) || rows.length === 0) break;
      for (const row of rows) {
        const rarity = rarityFromRow(row);
        if (rarity) found.set(`${rarity.token}/${rarity.serial}`, rarity);
      }
      const total = Number(body["totalCount"]);
      if (body["isEnded"] === true || (Number.isFinite(total) && total > 0 && found.size >= total)) break;
      nextlink = typeof body["nextlink"] === "string" ? body["nextlink"] : null;
    }
    return [...found.values()];
  });
