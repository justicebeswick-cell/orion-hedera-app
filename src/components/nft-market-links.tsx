import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCollectionFacts, hbar, MARKET_HOME } from "@/lib/nft-market";
import { KabilaSell } from "@/components/kabila-trade";

/** SentX only trades in-app for approved partners, so it opens on its own site and sends each trade back to Orion for approval. */
export function MarketTrade({ url, verb }: { url: string; verb: string }) {
  return <div className="space-y-2">
    <Button asChild variant="outline" className="w-full"><a href={url} target="_blank" rel="noreferrer"><ArrowUpRight size={17} />{verb} on SentX</a></Button>
    <p className="vault-subtle">SentX opens on its own site. Choose WalletConnect there, copy the code, then use Paste &amp; connect under Discover. Orion asks for your approval before anything moves.</p>
  </div>;
}

/** Shown beside an NFT the wallet owns: list it inside Orion on Kabila, or on SentX's own site. */
export function ListForSale({ accountId, tokenId, serial }: { accountId: string; tokenId: string; serial: number }) {
  const facts = useQuery({ queryKey: ["nft-market-facts", tokenId], queryFn: () => getCollectionFacts(tokenId), staleTime: 60_000, retry: false });
  return <div className="space-y-3 border-t border-border pt-4">
    <p className="text-sm font-medium">Sell this NFT</p>
    {facts.data && <p className="vault-subtle tnum">Collection floor {hbar(facts.data.floor)} · best offer {hbar(facts.data.highestOffer)}</p>}
    <KabilaSell accountId={accountId} tokenId={tokenId} serial={serial} />
    <MarketTrade url={facts.data?.url ?? MARKET_HOME} verb="List for sale" />
  </div>;
}
