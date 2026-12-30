import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCollectionFacts, hbar, MARKET_HOME } from "@/lib/nft-market";

/** Opens the marketplace page; every purchase, listing or offer comes back to Orion for approval. */
export function MarketTrade({ url, verb }: { url: string; verb: string }) {
  return <div className="space-y-2">
    <Button asChild className="w-full"><a href={url} target="_blank" rel="noreferrer"><ArrowUpRight size={17} />{verb} on SentX</a></Button>
    <p className="vault-subtle">On SentX choose WalletConnect and copy the code, then use Paste &amp; connect under Discover. Orion shows every trade for your approval before anything moves.</p>
  </div>;
}

/** Shown beside an NFT the wallet owns: takes the owner to that collection's market page to list it. */
export function ListForSale({ tokenId }: { tokenId: string }) {
  const facts = useQuery({ queryKey: ["nft-market-facts", tokenId], queryFn: () => getCollectionFacts(tokenId), staleTime: 60_000, retry: false });
  return <div className="space-y-2 border-t border-border pt-4">
    <p className="text-sm font-medium">Sell this NFT</p>
    {facts.data && <p className="vault-subtle tnum">Collection floor {hbar(facts.data.floor)} · best offer {hbar(facts.data.highestOffer)}</p>}
    <MarketTrade url={facts.data?.url ?? MARKET_HOME} verb="List for sale" />
  </div>;
}
