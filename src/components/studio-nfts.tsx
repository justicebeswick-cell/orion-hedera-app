import { useEffect, useState } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ExternalLink, Flame, HandCoins, ImageIcon, LayoutGrid, Radio, Search, Sparkles, Store, Tag, UserRound } from "lucide-react";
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
import { CollectionCover, NftArtwork, nftMetaQuery } from "@/components/nft-artwork";
import { getCollectionNfts, type Nft } from "@/lib/nfts";
import { CollectionNfts, Collections, LiveActivity, MyListings, MyOffers, NewListings } from "@/components/sentx-market";

type View = "mine" | "market" | "create";
const VIEWS: { key: View; label: string; icon: typeof ImageIcon }[] = [
  { key: "market", label: "Market", icon: Store },
  { key: "mine", label: "My NFTs", icon: ImageIcon },
  { key: "create", label: "Create", icon: Sparkles },
];

/** Studio's NFT home: what the wallet holds, the live market, and the minter, side by side. */
export function StudioNfts() {
  const { id, ready } = useAccount();
  const [view, setView] = useState<View>("market");
  const [marketOpened, setMarketOpened] = useState(true);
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

type Board = "trending" | "collections" | "new" | "live" | "mine" | "offers";
const BOARDS: { key: Board; label: string; icon: typeof Flame }[] = [
  { key: "trending", label: "Trending", icon: Flame },
  { key: "collections", label: "Collections", icon: LayoutGrid },
  { key: "new", label: "New listings", icon: Tag },
  { key: "live", label: "Live", icon: Radio },
  { key: "mine", label: "My listings", icon: UserRound },
  { key: "offers", label: "My offers", icon: HandCoins },
];

function Market({ accountId }: { accountId: string }) {
  const [board, setBoard] = useState<Board>("trending");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<MarketCollection | null>(null);
  const term = query.trim();
  const summary = useQuery({ queryKey: ["nft-market-summary"], queryFn: getMarketSummary, staleTime: 60_000, retry: 1 });
  const top = useQuery({ queryKey: ["nft-market-top"], queryFn: getTopCollections, staleTime: 60_000, retry: 1 });
  const found = useQuery({ queryKey: ["nft-market-search", term], queryFn: () => searchCollections(term), enabled: term.length >= 2, staleTime: 60_000, retry: 1 });
  const searching = term.length >= 2;
  const active = searching ? found : top;
  const list = active.data ?? [];
  const count = (value: number | null) => value?.toLocaleString("en-US") ?? "—";
  return <section className="studio-market">
    <div className="studio-market-stats">
      <div><span>24h volume</span><strong className="tnum">{hbar(summary.data?.volume24h ?? null)}</strong></div>
      <div><span>24h sales</span><strong className="tnum">{count(summary.data?.sales24h ?? null)}</strong></div>
      <div><span>Collections</span><strong className="tnum">{count(summary.data?.collections ?? null)}</strong></div>
    </div>
    <div className="market-boards" role="tablist" aria-label="Market sections">
      {BOARDS.map(({ key, label, icon: Icon }) => <button key={key} type="button" role="tab" aria-selected={board === key} onClick={() => setBoard(key)}><Icon size={14} aria-hidden="true" />{label}</button>)}
    </div>
    {board === "collections" && <Collections onOpen={setSelected} />}
    {board === "new" && <NewListings accountId={accountId} />}
    {board === "live" && <LiveActivity accountId={accountId} />}
    {board === "mine" && <MyListings accountId={accountId} />}
    {board === "offers" && <MyOffers accountId={accountId} />}
    <div hidden={board !== "trending"}>
    <label className="studio-market-search"><Search size={17} aria-hidden="true" /><input aria-label="Search NFT collections" placeholder="Search collections" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    <div className="vault-section-title"><h2>{searching ? "Results" : "Trending today"}</h2><span className="vault-subtle">Live prices from SentX</span></div>
    {active.isPending && (searching || top.isPending) && <div className="nft-market-grid" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((key) => <div key={key} className="nft-card animate-pulse" />)}</div>}
    {active.isError && <p role="alert" className="text-sm text-destructive">{active.error.message}</p>}
    {!active.isPending && !active.isError && list.length === 0 && <div className="vault-empty"><Store size={28} /><p>No collections found</p></div>}
    <ul className="nft-market-grid">
      {list.map((row, index) => <li key={row.token}>
        <button type="button" className="nft-card" aria-label={`View ${row.name}`} onClick={() => setSelected(row)}>
          <CollectionCover token={row.token} name={row.name} className="nft-card-art" />
          <span className="nft-card-body">
            <span className="nft-card-name">{row.name}</span>
            <span className="nft-card-by">{row.creator || row.token}</span>
            <span className="nft-card-stats">
              <span><small>Floor</small><b className="tnum">{hbar(row.floor)}</b></span>
              <span><small>24h vol</small><b className="tnum">{hbar(row.volume)}</b></span>
              <span><small>Owners</small><b className="tnum">{count(row.owners)}</b></span>
            </span>
          </span>
          <span className="nft-card-foot">
            {searching ? <span>{row.token}</span> : <span className="nft-card-rank"><Flame size={13} aria-hidden="true" />#{index + 1} trending</span>}
            <span className="tnum">{row.sales !== null ? `${count(row.sales)} sales today` : `${count(row.supply)} items`}</span>
          </span>
        </button>
      </li>)}
    </ul>
    <p className="vault-subtle mt-4">Prices and volumes come from SentX; pictures are read from Hedera. Open a collection to browse its NFTs.</p>
    </div>
    <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}><DialogContent className="nft-sheet max-h-[88dvh] overflow-y-auto sm:max-w-2xl">{selected && <CollectionSheet key={selected.token} row={selected} accountId={accountId} />}</DialogContent></Dialog>
  </section>;
}

function CollectionSheet({ row, accountId }: { row: MarketCollection; accountId: string }) {
  const cache = useQueryClient();
  const [item, setItem] = useState<Nft | null>(null);
  const [contract, setContract] = useState(false);
  const facts = useQuery({ queryKey: ["nft-market-facts", row.token], queryFn: () => getCollectionFacts(row.token), staleTime: 60_000, retry: 1 });
  const data = facts.data ?? { ...row, highestOffer: null, floor24hAgo: null };
  const change = data.floor !== null && data.floor24hAgo ? ((data.floor - data.floor24hAgo) / data.floor24hAgo) * 100 : null;
  const fact = (label: string, value: string) => <div><dt>{label}</dt><dd className="tnum">{value}</dd></div>;
  if (item) return <ItemView nft={item} collection={data.name} accountId={accountId} url={data.url} onBack={() => setItem(null)} />;
  return <>
    <div className="nft-sheet-head">
      <CollectionCover token={row.token} name={data.name} className="nft-sheet-cover" />
      <div className="min-w-0">
        <DialogTitle className="break-words text-xl">{data.name}</DialogTitle>
        <DialogDescription className="mt-1.5">{data.creator ? `${data.creator} · ` : ""}{row.token}</DialogDescription>
        {change !== null && Math.abs(change) >= 0.1 && <span className="nft-change tnum" data-up={change > 0 ? "true" : "false"}>{change > 0 ? "▲" : "▼"} {Math.abs(change).toFixed(1)}% floor today</span>}
      </div>
    </div>
    <dl className="studio-market-facts">
      {fact("Floor", hbar(data.floor))}
      {fact("Best offer", hbar(data.highestOffer))}
      {fact("24h volume", hbar(data.volume))}
      {fact("Owners", data.owners?.toLocaleString("en-US") ?? "—")}
      {fact("Supply", data.supply?.toLocaleString("en-US") ?? "—")}
      {fact("Floor yesterday", hbar(data.floor24hAgo))}
    </dl>
    <CollectionNfts token={row.token} collection={data.name} accountId={accountId} fallback={<CollectionItems token={row.token} onOpen={setItem} onContract={setContract} />} />
    <LiveActivity accountId={accountId} token={row.token} />
    <MarketTrade url={data.url} verb="Buy or make an offer" />
    {!contract && <div className="space-y-2 border-t border-border pt-4">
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
    </div>}
  </>;
}

/** The collection's NFTs with their pictures, read straight from Hedera. */
function CollectionItems({ token, onOpen, onContract }: { token: string; onOpen: (nft: Nft) => void; onContract: (contract: boolean) => void }) {
  const items = useInfiniteQuery({ queryKey: ["nft-collection-items", token], initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => getCollectionNfts(token, pageParam), getNextPageParam: (last) => last.links.next ?? undefined, staleTime: 300_000, retry: 1 });
  const rows = items.data?.pages.flatMap((page) => page.nfts) ?? [];
  // Contract-based collections carry no owner account on their NFTs and need no "add to wallet" step.
  const contract = rows.length > 0 && rows[0]?.account_id === "";
  useEffect(() => { onContract(contract); }, [contract, onContract]);
  return <section className="grid gap-3" aria-label="NFTs in this collection">
    <div className="vault-section-title"><h2>In this collection</h2><span className="vault-subtle">Tap one for details</span></div>
    {items.isPending && <div className="nft-tile-grid" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((key) => <div key={key} className="nft-art" data-busy="true" />)}</div>}
    {items.isError && <p role="alert" className="text-sm text-destructive">{items.error.message}</p>}
    {items.isSuccess && rows.length === 0 && <p className="vault-subtle">No NFTs have been minted in this collection yet.</p>}
    <ul className="nft-tile-grid">{rows.map((nft) => <li key={nft.serial_number}><ItemTile nft={nft} onOpen={() => onOpen(nft)} /></li>)}</ul>
    {items.hasNextPage && <Button variant="outline" className="w-full" disabled={items.isFetchingNextPage} onClick={() => items.fetchNextPage()}>{items.isFetchingNextPage ? "Loading…" : "Show more"}</Button>}
  </section>;
}

function ItemTile({ nft, onOpen }: { nft: Nft; onOpen: () => void }) {
  const meta = useQuery(nftMetaQuery(nft));
  return <button type="button" className="nft-tile" aria-label={`View item #${nft.serial_number}`} onClick={onOpen}>
    <NftArtwork images={meta.data?.images ?? []} name={meta.data?.name ?? `#${nft.serial_number}`} pending={meta.isPending} />
    <span className="nft-tile-name">{meta.data?.name ?? `#${nft.serial_number}`}</span>
    <span className="nft-tile-sub tnum">#{nft.serial_number}</span>
  </button>;
}

function ItemView({ nft, collection, accountId, url, onBack }: { nft: Nft; collection: string; accountId: string; url: string; onBack: () => void }) {
  const meta = useQuery(nftMetaQuery(nft));
  const name = meta.data?.name ?? `${collection} #${nft.serial_number}`;
  return <div className="nft-item">
    <Button data-back variant="ghost" size="sm" className="nft-item-back" onClick={onBack}><ArrowLeft size={16} />Back to collection</Button>
    <NftArtwork images={meta.data?.images ?? []} name={name} pending={meta.isPending} fit="contain" className="nft-item-art" />
    <div className="nft-item-info">
      <div>
        <DialogTitle className="break-words text-xl">{name}</DialogTitle>
        <DialogDescription className="mt-1.5">{collection} · Serial #{nft.serial_number}</DialogDescription>
      </div>
      <dl className="nft-item-rows">
        {nft.account_id && <div><dt>Owner</dt><dd className="tnum">{nft.account_id === accountId ? "You own this" : nft.account_id}</dd></div>}
        <div><dt>Collection</dt><dd className="tnum">{nft.token_id}</dd></div>
      </dl>
      {meta.data?.description && <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{meta.data.description}</p>}
      {!!meta.data?.traits.length && <ul className="nft-traits" aria-label="Traits">{meta.data.traits.map((trait, index) => <li key={index}><small>{trait.trait}</small><b>{trait.value}</b></li>)}</ul>}
      {nft.account_id !== accountId && <MarketTrade url={url} verb="Buy or make an offer" />}
      <Button asChild variant="ghost" className="justify-start"><a href={nft.account_id ? `${HASHSCAN}/token/${nft.token_id}/${nft.serial_number}` : `${HASHSCAN}/contract/${nft.token_id}`} target="_blank" rel="noreferrer"><ExternalLink size={15} />View on HashScan</a></Button>
    </div>
  </div>;
}
