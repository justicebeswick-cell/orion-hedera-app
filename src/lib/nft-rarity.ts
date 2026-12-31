export const RARITY_LABELS = {
  legendary: "Legendary",
  mythic: "Mythic",
  epic: "Epic",
  rare: "Rare",
  uncommon: "Uncommon",
  common: "Common",
} as const;

export type NftRarityTier = keyof typeof RARITY_LABELS;
export type NftRarity = {
  token: string;
  serial: number;
  rank: number;
  supply: number | null;
  fraction: number;
  tier: NftRarityTier;
  label: string;
};

const TOKEN = /^0\.0\.\d{1,12}$/;
const COLORS: Record<string, NftRarityTier> = {
  rrank0: "legendary",
  rrank1: "mythic",
  rrank2: "epic",
  rrank3: "rare",
  rrank4: "uncommon",
  rrank5: "common",
  rrank6: "common",
};
const number = (value: unknown) => {
  const parsed = typeof value === "number" || typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
};

/** SentX's six public rarity tiers, from its rank percentage or its published rrank color. */
export function rarityTier(fraction: number, color?: unknown): NftRarityTier {
  if (typeof color === "string") {
    const published = COLORS[color.trim().toLowerCase()];
    if (published) return published;
  }
  if (fraction < 0.015) return "legendary";
  if (fraction < 0.05) return "mythic";
  if (fraction < 0.125) return "epic";
  if (fraction < 0.25) return "rare";
  if (fraction < 0.5) return "uncommon";
  return "common";
}

/** Validate a public SentX row. Hidden or missing rarity stays hidden; Orion never invents a rank. */
export function rarityFromRow(value: unknown): NftRarity | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (row["hideRarity"] === true || number(row["hideRarity"]) === 1) return null;
  const token = typeof row["tokenaddress"] === "string" ? row["tokenaddress"] : row["token"];
  const serial = number(row["serialId"] ?? row["serial"]);
  const rank = number(row["rarityRank"]);
  const supply = number(row["nftcount"] ?? row["collectionNftCount"]);
  if (typeof token !== "string" || !TOKEN.test(token) || serial === null || rank === null) return null;
  if (!Number.isSafeInteger(serial) || serial < 1 || !Number.isSafeInteger(rank) || rank < 1) return null;
  const published = number(row["rarityPct"]);
  const calculated = supply !== null && supply > 0 ? rank / supply : 0;
  const fraction = published !== null && published > 0 ? (published > 1 ? published / 100 : published) : calculated;
  if (!Number.isFinite(fraction) || fraction <= 0) return null;
  const tier = rarityTier(fraction, row["rarityColor"]);
  return { token, serial, rank, supply: supply !== null && supply > 0 ? Math.trunc(supply) : null, fraction, tier, label: RARITY_LABELS[tier] };
}

export const rarityKey = (token: string, serial: number) => `${token}/${serial}`;
