import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCollectionFacts, hbar } from "@/lib/nft-market";
import { SellOnSentx } from "@/components/sentx-market";

/** Fallback for what Orion cannot do in-app (offers, or trading before it is switched on): SentX opens on its own site. */
export function MarketTrade({ url, verb }: { url: string; verb: string }) {
  return <div className="space-y-2">
    <Button asChild className="w-full"><a href={url} target="_blank" rel="noreferrer"><ArrowUpRight size={17} />{verb} on SentX</a></Button>
    <p className="vault-subtle">SentX opens on its own site. Choose WalletConnect there, copy the code, then use Paste &amp; connect under DAPPS. Orion asks for your approval before anything moves.</p>
  </div>;
}

/** Shown beside an NFT the wallet owns: what the collection trades for, and listing it without leaving Orion. */
export function ListForSale({ tokenId, serial, accountId }: { tokenId: string; serial: number; accountId: string }) {
  const facts = useQuery({ queryKey: ["nft-market-facts", tokenId], queryFn: () => getCollectionFacts(tokenId), staleTime: 60_000, retry: false });
  return <SellOnSentx token={tokenId} serial={serial} accountId={accountId} floor={facts.data ? <p className="vault-subtle tnum">Collection floor {hbar(facts.data.floor)} · best offer {hbar(facts.data.highestOffer)}</p> : null} />;
}
