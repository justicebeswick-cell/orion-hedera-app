import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Gem } from "lucide-react";
import { getWalletNftRarities } from "@/lib/nft-rarity.functions";
import { rarityKey, type NftRarity } from "@/lib/nft-rarity";

/** One shared read for every owned-NFT display on the screen. */
export function useNftRarityMap(accountId: string) {
  const query = useQuery({
    queryKey: ["nft-rarity", accountId],
    queryFn: () => getWalletNftRarities({ data: { accountId } }),
    staleTime: 300_000,
    retry: 1,
    enabled: /^0\.0\.\d{1,12}$/.test(accountId),
  });
  const rarities = useMemo(() => new Map((query.data ?? []).map((rarity) => [rarityKey(rarity.token, rarity.serial), rarity])), [query.data]);
  return { rarities, isError: query.isError, isFetching: query.isFetching, refetch: query.refetch };
}

export function NftRarityBadge({ rarity, showLabel = false, className = "" }: { rarity: NftRarity | null; showLabel?: boolean; className?: string }) {
  if (!rarity) return null;
  const percent = rarity.fraction * 100;
  const top = percent < 0.1 ? percent.toFixed(2) : percent.toFixed(1);
  const description = `${rarity.label} rarity, rank ${rarity.rank.toLocaleString("en-US")}, top ${top}%`;
  return <span className={`nft-rarity ${className}`.trim()} data-tier={rarity.tier} role="img" aria-label={description} title={description}>
    <Gem size={13} strokeWidth={2.2} aria-hidden="true" />
    <span className="tnum">{rarity.rank.toLocaleString("en-US")}</span>
    {showLabel && <span className="nft-rarity-label">{rarity.label}</span>}
  </span>;
}
