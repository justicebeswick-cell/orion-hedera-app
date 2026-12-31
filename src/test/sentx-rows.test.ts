import { describe, expect, it } from "vitest";
import { collectionListingFromRow, eventFromRow, listingFromRow, parseListPrice, sentxImages, sentxTime, timeAgo } from "@/lib/sentx";

describe("SentX marketplace rows", () => {
  it("reads an HBAR listing and leaves out malformed or token-priced rows", () => {
    const row = { nftTokenAddress: "0.0.8001", nftSerialId: 7, salePrice: 2400, sellerAccount: "0.0.2002", isAvailableForPurchase: 1, listingDate: "2026-12-31 14:43:43", nftName: "Star 7", nftImage: "hcs://1/0.0.9001", paymentToken: { symbol: "HBAR" } };
    expect(listingFromRow(row)).toMatchObject({ token: "0.0.8001", serial: 7, price: 2400, seller: "0.0.2002", listedAt: Date.UTC(2026, 11, 31, 14, 43, 43), images: ["https://kiloscribe.com/api/inscription-cdn/0.0.9001?network=mainnet", "https://sentx.b-cdn.net/hcs://1/0.0.9001?optimizer=image"] });
    expect(listingFromRow({ ...row, paymentToken: { symbol: "SAUCE" } })).toBeNull();
    expect(listingFromRow({ ...row, sellerAccount: "evil" })).toBeNull();
    expect(listingFromRow({ ...row, salePrice: -1 })).toBeNull();
    expect(listingFromRow({ ...row, isAvailableForPurchase: 0 })).toBeNull();
  });
  it("reads a collection's listed NFT with its published rarity and skips unlisted ones", () => {
    const row = { serialId: 2777, name: "2777", image: "ipfs://bafymadeup/2777.png", rarityRank: 51, rarityPct: "0.0102", isListed: true, listingPrice: 2400, sellerAddress: "0.0.2002", listingDate: "2026-12-31 14:43:43" };
    expect(collectionListingFromRow("0.0.8001", 4999, row)?.rarity).toMatchObject({ rank: 51, tier: "legendary", supply: 4999 });
    expect(collectionListingFromRow("0.0.8001", 4999, { ...row, isListed: false, listingPrice: null })).toBeNull();
  });
  it("reads the four kinds of market event and nothing else", () => {
    const row = { eventType: "sold", token: "0.0.8001", serialId: 3, nftName: "Star 3", price: 300, priceSymbol: "HBAR", sellerAddress: "0.0.2002", buyerAddress: "0.0.3003", eventDateUnix: "1798732061" };
    expect(eventFromRow(row)).toMatchObject({ type: "sold", price: 300, buyer: "0.0.3003", at: 1798732061000 });
    expect(eventFromRow({ ...row, eventType: "burned" })).toBeNull();
  });
  it("accepts listing prices from 1 HBAR with up to two decimals", () => {
    expect(parseListPrice("2,400")).toBe(2400);
    expect(parseListPrice("12.5")).toBe(12.5);
    expect(parseListPrice("0.5")).toBeNull();
    expect(parseListPrice("1.234")).toBeNull();
    expect(parseListPrice("abc")).toBeNull();
  });
  it("only yields safe picture addresses and reads SentX times as UTC", () => {
    expect(sentxImages("javascript:alert(1)")).toEqual([]);
    expect(sentxTime("2026-12-31 15:51:17")).toBe(Date.UTC(2026, 11, 31, 15, 51, 17));
    expect(timeAgo(1000, 1000 + 5 * 60_000)).toBe("5m ago");
  });
});
