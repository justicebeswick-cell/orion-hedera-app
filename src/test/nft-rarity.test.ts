import { describe, expect, it } from "vitest";
import { rarityFromRow, rarityTier } from "@/lib/nft-rarity";

describe("NFT rarity tiers follow SentX's scale", () => {
  it("places rank fractions in the six tiers at SentX's limits", () => {
    expect([0.01, 0.015, 0.049, 0.05, 0.124, 0.2, 0.4, 0.5, 1].map((f) => rarityTier(f))).toEqual(["legendary", "mythic", "mythic", "epic", "epic", "rare", "uncommon", "common", "common"]);
  });
  it("prefers the tier SentX published and falls back to rank over supply", () => {
    expect(rarityFromRow({ tokenaddress: "0.0.7001", serialId: 4, rarityRank: 3054, rarityPct: "0.6100", rarityColor: "rrank4" })?.tier).toBe("uncommon");
    expect(rarityFromRow({ tokenaddress: "0.0.7001", serialId: 4, rarityRank: 300, nftcount: 1000 })).toMatchObject({ tier: "uncommon", rank: 300, supply: 1000 });
  });
  it("returns nothing for hidden, missing or malformed rarity", () => {
    expect(rarityFromRow({ tokenaddress: "0.0.7001", serialId: 4, rarityRank: 5, rarityPct: "0.01", hideRarity: 1 })).toBeNull();
    expect(rarityFromRow({ tokenaddress: "0.0.7001", serialId: 4, rarityRank: 0, rarityPct: "0.01" })).toBeNull();
    expect(rarityFromRow({ tokenaddress: "javascript:1", serialId: 4, rarityRank: 5, rarityPct: "0.01" })).toBeNull();
    expect(rarityFromRow({ tokenaddress: "0.0.7001", serialId: 4, rarityRank: 5 })).toBeNull();
  });
});
