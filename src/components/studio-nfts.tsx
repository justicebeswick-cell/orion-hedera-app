import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ImageIcon, Search, Sparkles, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { SignButton } from "@/components/aurion";
import { NftGallery } from "@/components/nft-gallery";
import { TokenStudio } from "@/components/token-studio";
import { useAccount } from "@/lib/account";
import { HASHSCAN } from "@/lib/hedera";
import { audit } from "@/lib/guard";
import { getCollectionFacts, getMarketSummary, getTopCollections, hbar, searchCollections, type MarketCollection } from "@/lib/nft-market";
import { MarketTrade } from "@/components/nft-market-links";
import { KabilaListings } from "@/components/kabila-trade";

type View = "mine" | "market" | "create";
const VIEWS: { key: View; label: string; icon: typeof ImageIcon }[] = [
  { key: "mine", label: "My NFTs", icon: ImageIcon },
  { key: "market", label: "Market", icon: Store },
  { key: "create", label: "Create", icon: Sparkles },
];

/** Studio's NFT home: what the wallet holds, the live market, and the minter, side by side. */
export function StudioNfts() {
  const { id, ready } = useAccount();
  const [view, setView] = useState<View>("mine");
  const [marketOpened, setMarketOpened] = useState(false);
  if (!ready) return null;
  if (!id) return <div className="studio-nfts"><div className="vault-empty"><ImageIcon size={30} /><p>Add a wallet to hold, trade and create NFTs</p><Link to="/wallet" className="btn">Create or connect a wallet</Link></div></div>;
  return <div className="studio-nfts">
    <div className="vault-segment" role="tablist" aria-label="NFT views">
      {VIEWS.map(({ key, label, icon: Icon }) => <Button key={key} variant="ghost" role="tab" aria-selected={view === key} onClick={() => { if (key === "market") setMarketOpened(true); setView(key); }}><Icon size={16} />{label}</Button>)}
    </div>
    <div hidden={view !== "mine"} role="tabpanel" aria-label="My NFTs"><NftGallery key={id} accountId={id} /></div>
    <div hidden={view !== "market"} role="tabpanel" aria-label="Market">{marketOpened && <Market accountId={id} />}</div>
    <div hidden={view !== "create"} role="tabpanel" aria-label="Create"><TokenStudio key={`studio-${id}`} accountId={id} /></div>
  </div>;
}

function Market({ accountId }: { accountId: string }) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<MarketCollection | null>(null);
  const term = query.trim();
  const summary = useQuery({ queryKey: ["nft-market-summary"], queryFn: getMarketSummary, staleTime: 60_000, retry: 1 });
  const top = useQuery({ queryKey: ["nft-market-top"], queryFn: getTopCollections, staleTime: 60_000, retry: 1 });
  const found = useQuery({ queryKey: ["nft-market-search", term], queryFn: () => searchCollections(term), enabled: term.length >= 2, staleTime: 60_000, retry: 1 });
  const searching = term.length >= 2;
  const active = searching ? found : top;
  const list = active.data ?? [];
  return <section className="studio-market">
    <div className="studio-market-stats">
      <div><span>24h volume</span><strong className="tnum">{hbar(summary.data?.volume24h ?? null)}</strong></div>
      <div><span>24h sales</span><strong className="tnum">{summary.data?.sales24h?.toLocaleString("en-US") ?? "—"}</strong></div>
      <div><span>Collections</span><strong className="tnum">{summary.data?.collections?.toLocaleString("en-US") ?? "—"}</strong></div>
    </div>
    <label className="studio-market-search"><Search size={17} aria-hidden="true" /><input aria-label="Search NFT collections" placeholder="Search collections" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    <div className="vault-section-title"><h2>{searching ? "Results" : "Trending today"}</h2><span className="vault-subtle">Prices from SentX · buy on Kabila</span></div>
    {active.isPending && (searching || top.isPending) && <div className="space-y-2">{[0, 1, 2].map((key) => <div key={key} className="h-16 animate-pulse rounded-2xl bg-secondary" />)}</div>}
    {active.isError && <p role="alert" className="text-sm text-destructive">{active.error.message}</p>}
    {!active.isPending && !active.isError && list.length === 0 && <div className="vault-empty"><Store size={28} /><p>No collections found</p></div>}
    <ul className="studio-market-list">
      {list.map((row, index) => <li key={row.token}>
        <button type="button" className="studio-market-row" aria-label={`View ${row.name}`} onClick={() => setSelected(row)}>
          <span className="studio-market-rank tnum">{index + 1}</span>
          <span className="min-w-0"><span className="block truncate text-sm font-semibold">{row.name}</span><span className="block truncate text-xs text-muted-foreground">{row.creator || row.token}</span></span>
          <span className="text-right"><span className="block text-sm font-semibold tnum">{hbar(row.floor)}</span><span className="block text-xs text-muted-foreground">{row.floor === null ? "No floor" : "Floor"}</span></span>
        </button>
      </li>)}
    </ul>
    <p className="vault-subtle mt-4">Collection figures come from SentX. Open a collection to buy what is listed on Kabila without leaving Orion; prices can change until you approve.</p>
    <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}><DialogContent className="max-h-[85dvh] overflow-y-auto">{selected && <CollectionSheet key={selected.token} row={selected} accountId={accountId} />}</DialogContent></Dialog>
  </section>;
}

function CollectionSheet({ row, accountId }: { row: MarketCollection; accountId: string }) {
  const cache = useQueryClient();
  const facts = useQuery({ queryKey: ["nft-market-facts", row.token], queryFn: () => getCollectionFacts(row.token), staleTime: 60_000, retry: 1 });
  const data = facts.data ?? { ...row, highestOffer: null, floor24hAgo: null };
  const fact = (label: string, value: string) => <div><dt>{label}</dt><dd className="tnum">{value}</dd></div>;
  return <>
    <DialogTitle className="break-words">{data.name}</DialogTitle>
    <DialogDescription>{data.creator ? `${data.creator} · ` : ""}{row.token}</DialogDescription>
    <dl className="studio-market-facts">
      {fact("Floor", hbar(data.floor))}
      {fact("Best offer", hbar(data.highestOffer))}
      {fact("24h volume", hbar(data.volume))}
      {fact("Owners", data.owners?.toLocaleString("en-US") ?? "—")}
      {fact("Supply", data.supply?.toLocaleString("en-US") ?? "—")}
      {fact("Floor yesterday", hbar(data.floor24hAgo))}
    </dl>
    <KabilaListings tokenId={row.token} accountId={accountId} />
    <MarketTrade url={data.url} verb="Buy or make an offer" />
    <div className="space-y-2 border-t border-border pt-4">
      <p className="text-sm font-medium">Add to this wallet</p>
      <p className="vault-subtle">Lets {accountId} receive NFTs from this collection. Network fee about $0.05.</p>
      <SignButton accountId={accountId} verb="Add collection to wallet" run={async (pass) => {
        try {
          const { associateNftCollection } = await import("@/lib/signer");
          const txId = await associateNftCollection(accountId, row.token, pass);
          audit({ action: "NFT association", detail: `${accountId} ${row.token}`, ok: true, txId });
          await cache.invalidateQueries({ queryKey: ["acct", accountId] });
          return txId;
        } catch (error) { audit({ action: "NFT association", detail: `${row.token} · ${(error as Error).message}`, ok: false }); throw error; }
      }} done={(txId) => <><p className="font-semibold text-success">Collection added to your wallet</p><a href={`${HASHSCAN}/transaction/${txId}`} target="_blank" rel="noreferrer" className="mt-2 block break-all text-xs text-foreground">View transaction ↗</a></>} />
    </div>
  </>;
}
