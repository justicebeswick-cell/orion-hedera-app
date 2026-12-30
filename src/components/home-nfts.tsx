import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { getNfts, type Nft } from "@/lib/nfts";
import { NftArtwork, nftMetaQuery } from "@/components/nft-artwork";
import { REFRESH_MS } from "@/lib/refresh";

export function HomeNfts({ accountId }: { accountId: string }) {
  const query = useQuery({
    queryKey: ["home-nfts", accountId],
    queryFn: () => getNfts(accountId),
    refetchInterval: REFRESH_MS,
  });
  const rows = query.data?.nfts ?? [];
  if (query.isPending) return <div className="h-16 animate-pulse bg-muted/20" />;
  if (query.isError) return <p role="alert" className="py-4 text-sm text-destructive">NFTs unavailable.</p>;
  if (!rows.length) {
    return (
      <Link to="/vault" search={{ section: "nfts" }} className="home-asset text-sm text-muted-foreground">
        <span className="flex-1">No collectibles yet.</span>
        <ChevronRight size={14} className="shrink-0" />
      </Link>
    );
  }
  return <>{rows.map((nft) => <HomeNft key={`${nft.token_id}/${nft.serial_number}`} nft={nft} />)}</>;
}

function HomeNft({ nft }: { nft: Nft }) {
  const meta = useQuery(nftMetaQuery(nft));
  const name = meta.data?.name ?? nft.token_id;
  return (
    <Link to="/vault" search={{ section: "nfts" }} className="home-asset">
      <NftArtwork images={meta.data?.images ?? []} name={name} pending={meta.isPending} className="home-nft-art" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{name}</span>
        <span className="block truncate text-xs text-muted-foreground">{nft.token_id} · #{nft.serial_number}</span>
      </span>
      <ChevronRight size={14} className="shrink-0 text-muted-foreground" />
    </Link>
  );
}
