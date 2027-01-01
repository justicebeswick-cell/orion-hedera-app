import { useEffect, useState, type ReactNode } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, LayoutGrid, Search, BadgeCheck, CircleSlash, HandCoins, Radio, RefreshCw, ShoppingBag, Tag, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { SignButton } from "@/components/aurion";
import { CollectionCover, NftArtwork } from "@/components/nft-artwork";
import { NftRarityBadge } from "@/components/nft-rarity";
import { MarketTrade } from "@/components/nft-market-links";
import { HASHSCAN, MIRROR } from "@/lib/hedera";
import { audit } from "@/lib/guard";
import { hbar, marketUrl, searchCollections, type MarketCollection } from "@/lib/nft-market";
import { getCollectionNfts, getNftMetadata, type Nft } from "@/lib/nfts";
import { getSentxCollectionNfts, getSentxCollections, getSentxEvents, getSentxListings, getSentxNftState, getSentxOffers } from "@/lib/sentx.functions";
import { EVENT_LABELS, parseListPrice, shortDate, timeAgo, type CollectionNft, type MarketEvent, type MarketEventType, type MarketListing, type MarketOffer } from "@/lib/sentx";

export type MarketItem = Pick<MarketListing, "token" | "serial" | "name" | "collection" | "price" | "seller" | "images" | "rarity"> & { listedAt?: number | null };
const sentxPage = (token: string, serial: number) => marketUrl(`https://sentx.io/nft-marketplace/${token}/${serial}`);

/** The wallet's own SentX listings, shared by the Market and the wallet's NFT tiles. */
export function useMyListings(accountId: string) {
  return useQuery({ queryKey: ["sentx-listings", "mine", accountId], queryFn: () => getSentxListings({ data: { seller: accountId } }), enabled: /^0\.0\.\d{1,12}$/.test(accountId), staleTime: 15_000, refetchInterval: 45_000, retry: 1 });
}

function useRefreshMarket(accountId: string) {
  const cache = useQueryClient();
  return async (token: string, serial: number) => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: ["sentx-listings"] }), cache.invalidateQueries({ queryKey: ["sentx-events"] }),
      cache.invalidateQueries({ queryKey: ["sentx-nft", token, serial] }), cache.invalidateQueries({ queryKey: ["nfts", accountId] }), cache.invalidateQueries({ queryKey: ["acct", accountId] }),
    ]);
  };
}

/** Read the NFT's published artwork when SentX omits a picture or its supplied picture fails. */
function useNftPicture(token: string, serial: number, images: string[], failed: boolean, near: boolean) {
  const cache = useQueryClient();
  const [slow, setSlow] = useState(false);
  const picture = useQuery({ queryKey: ["sentx-nft-picture", token, serial], enabled: near && (images.length === 0 || failed), staleTime: 3_600_000, retry: 3, queryFn: async () => {
    const response = await fetch(`${MIRROR}/api/v1/tokens/${token}/nfts/${serial}`, { signal: AbortSignal.timeout(15000) });
    if (response.status === 404) {
      const page = await getCollectionNfts(token, `/api/v1/tokens/${token}/nfts?contract=${serial}`, 1);
      const nft = page.nfts.find((item) => item.serial_number === serial);
      if (nft) return (await getNftMetadata(nft)).images;
    }
    if (!response.ok) throw new Error("NFT artwork details are unavailable right now.");
    return (await getNftMetadata(await response.json() as Nft)).images;
  } });
  useEffect(() => {
    if (!near || images.length || !picture.isPending) return;
    const timer = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(timer);
  }, [near, token, serial, images.length, picture.isPending]);
  const needsIndex = failed || slow || picture.failureCount > 0 || picture.isError || (picture.isSuccess && picture.data.length === 0);
  const indexed = useQuery({ queryKey: ["sentx-indexed-artwork", token, serial], enabled: near && needsIndex, staleTime: 3_600_000, retry: 1, queryFn: async () => {
    let page = Math.max(1, Math.ceil(serial / 60));
    // Burned serials shift page positions. Share actual pages, but match only the exact NFT.
    for (let hop = 0; hop < 4; hop++) {
      const result = await cache.fetchQuery({ queryKey: ["sentx-artwork-page", token, page], queryFn: async () => {
        const result = await getSentxCollectionNfts({ data: { token, page } });
        if (result.error) throw new Error(result.error);
        return result;
      }, staleTime: 3_600_000 });
      const found = result.nfts.find((nft) => nft.serial === serial);
      if (found) return found.images;
      if (result.error) throw new Error(result.error);
      const first = result.nfts[0]?.serial;
      const last = result.nfts.at(-1)?.serial;
      if ((first === undefined || serial < first) && page > 1) page--;
      else if (last !== undefined && serial > last) page++;
      else break;
    }
    return [] as string[];
  } });
  const published = indexed.data ?? [];
  const alternatives = [...published, ...(picture.data ?? [])].filter((src) => !failed || !images.includes(src));
  return { images: images.length && !failed ? images : [...new Set([...alternatives, ...images])], pending: images.length === 0 && published.length === 0 && picture.isPending };
}
function MarketArt({ item, fit, className, priority }: { item: Pick<MarketItem, "token" | "serial" | "name" | "images">; fit?: "cover" | "contain"; className?: string; priority?: boolean }) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const [near, setNear] = useState(false);
  const identity = `${item.token}/${item.serial}/${item.images.join("|")}`;
  const picture = useNftPicture(item.token, item.serial, item.images, failedSource === identity, near);
  return <NftArtwork images={picture.images} name={item.name} pending={picture.pending} onNear={() => setNear(true)} onUnavailable={() => setFailedSource(identity)} {...(fit ? { fit } : {})} {...(className ? { className } : {})} {...(priority ? { priority } : {})} />;
}

function Tile({ item, tag, onOpen }: { item: MarketItem; tag?: ReactNode; onOpen: () => void }) {
  return <button type="button" className="market-tile" aria-label={`View ${item.name} for ${hbar(item.price)}`} onClick={onOpen}>
    <span className="market-art"><MarketArt item={item} /><NftRarityBadge rarity={item.rarity} /></span>
    <span className="market-tile-name">{item.name}</span>
    {item.collection && item.collection !== item.name && <span className="market-tile-sub">{item.collection}</span>}
    <span className="market-tile-price tnum">{hbar(item.price)}</span>
    <span className="market-tile-sub">{tag ?? timeAgo(item.listedAt ?? null)}</span>
  </button>;
}

function Listings({ rows, pending, error, empty, accountId, onRetry }: { rows: MarketListing[]; pending: boolean; error: string | null; empty: string; accountId: string; onRetry: () => void }) {
  const [open, setOpen] = useState<MarketItem | null>(null);
  return <>
    {pending && <div className="market-grid" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((key) => <div key={key} className="nft-art" data-busy="true" />)}</div>}
    {error && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive"><span>{error}</span><Button variant="ghost" size="sm" onClick={onRetry}>Try again</Button></div>}
    {!pending && !error && rows.length === 0 && <div className="vault-empty"><Tag size={28} /><p>{empty}</p></div>}
    <ul className="market-grid">{rows.map((row) => <li key={`${row.token}/${row.serial}`}><Tile item={row} tag={row.seller === accountId ? "Your listing" : undefined} onOpen={() => setOpen(row)} /></li>)}</ul>
    <ListingDialog item={open} accountId={accountId} onClose={() => setOpen(null)} />
  </>;
}

/** The newest NFTs put up for sale anywhere on SentX. */
export function NewListings({ accountId }: { accountId: string }) {
  const q = useQuery({ queryKey: ["sentx-listings", "new"], queryFn: () => getSentxListings({ data: {} }), staleTime: 10_000, refetchInterval: 20_000, retry: 1 });
  return <section aria-label="New listings">
    <LiveTitle title="New listings" busy={q.isFetching} onRefresh={() => { void q.refetch(); }} />
    <Listings rows={q.data?.listings ?? []} pending={q.isPending} error={q.isError ? "SentX is unavailable right now." : q.data?.error ?? null} empty="Nothing has been listed yet" accountId={accountId} onRetry={() => { void q.refetch(); }} />
  </section>;
}

export function MyListings({ accountId }: { accountId: string }) {
  const q = useMyListings(accountId);
  return <section aria-label="My listings">
    <LiveTitle title="My listings" busy={q.isFetching} onRefresh={() => { void q.refetch(); }} />
    <Listings rows={q.data?.listings ?? []} pending={q.isPending} error={q.isError ? "SentX is unavailable right now." : q.data?.error ?? null} empty="You have nothing for sale. Open an NFT under My NFTs to list it." accountId={accountId} onRetry={() => { void q.refetch(); }} />
    <MyOffers accountId={accountId} />
  </section>;
}

/** What is for sale in one collection, cheapest details first on tap. */
export function CollectionListings({ token, collection, accountId }: { token: string; collection: string; accountId: string }) {
  const q = useQuery({ queryKey: ["sentx-listings", "token", token], queryFn: () => getSentxListings({ data: { token } }), staleTime: 15_000, refetchInterval: 30_000, retry: 1 });
  const rows = (q.data?.listings ?? []).map((row) => ({ ...row, collection }));
  if (!q.isPending && !q.data?.error && !q.isError && rows.length === 0) return null;
  return <section className="grid gap-3" aria-label="For sale in this collection">
    <div className="vault-section-title"><h2>For sale now</h2><span className="vault-subtle">{rows.length ? `${rows.length} newest listings` : "Live from SentX"}</span></div>
    <Listings rows={rows} pending={q.isPending} error={q.isError ? "SentX is unavailable right now." : q.data?.error ?? null} empty="Nothing is for sale" accountId={accountId} onRetry={() => { void q.refetch(); }} />
  </section>;
}

/** Every collection SentX ranks, biggest first, with a search that reaches the rest of SentX. */
export function Collections({ onOpen }: { onOpen: (row: MarketCollection) => void }) {
  const [query, setQuery] = useState("");
  const term = query.trim();
  const q = useQuery({ queryKey: ["sentx-collections"], queryFn: () => getSentxCollections(), staleTime: 120_000, retry: 1 });
  const found = useQuery({ queryKey: ["nft-market-search", term], queryFn: () => searchCollections(term), enabled: term.length >= 3, staleTime: 60_000, retry: 1 });
  const all = q.data?.collections ?? [];
  const needle = term.toLowerCase();
  const local = needle ? all.filter((row) => row.name.toLowerCase().includes(needle) || row.token === term) : all;
  const extra = (found.data ?? []).filter((row) => !local.some((known) => known.token === row.token)).map((row) => ({ ...row, listed: null }));
  const rows = [...local, ...extra];
  const error = q.isError ? "SentX is unavailable right now." : q.data?.error ?? null;
  const count = (value: number | null) => value?.toLocaleString("en-US") ?? "—";
  return <section aria-label="Collections">
    <LiveTitle title="Collections" busy={q.isFetching} onRefresh={() => { void q.refetch(); }} />
    <label className="studio-market-search"><Search size={17} aria-hidden="true" /><input aria-label="Search all collections" placeholder="Search every collection on SentX" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    {q.isPending && <div className="nft-market-grid" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((key) => <div key={key} className="nft-card animate-pulse" />)}</div>}
    {error && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive"><span>{error}</span><Button variant="ghost" size="sm" onClick={() => { void q.refetch(); }}>Try again</Button></div>}
    {!q.isPending && !error && rows.length === 0 && !found.isFetching && <div className="vault-empty"><LayoutGrid size={28} /><p>No collections found</p></div>}
    <ul className="nft-market-grid">{rows.map((row) => <li key={row.token}>
      <button type="button" className="nft-card" aria-label={`Browse ${row.name}`} onClick={() => onOpen({ ...row, url: marketUrl(row.url) })}>
        <CollectionCover token={row.token} name={row.name} className="nft-card-art" />
        <span className="nft-card-body">
          <span className="nft-card-name">{row.name}</span>
          <span className="nft-card-by">{row.token}</span>
          <span className="nft-card-stats">
            <span><small>Floor</small><b className="tnum">{hbar(row.floor)}</b></span>
            <span><small>Items</small><b className="tnum">{count(row.supply)}</b></span>
            <span><small>For sale</small><b className="tnum">{count(row.listed)}</b></span>
          </span>
        </span>
        <span className="nft-card-foot"><span className="tnum">{count(row.owners)} owners</span><span>View all NFTs</span></span>
      </button>
    </li>)}</ul>
    {!term && rows.length > 0 && <p className="vault-subtle mt-4">These are the collections SentX ranks by trading. Search by name to open any other collection on SentX.</p>}
  </section>;
}

/** Every NFT in one collection with its status: for sale at a price, or not listed. Null when SentX has no list for it. */
export function CollectionNfts({ token, collection, accountId, fallback }: { token: string; collection: string; accountId: string; fallback: ReactNode }) {
  const [sale, setSale] = useState(false);
  const [open, setOpen] = useState<MarketItem | null>(null);
  const q = useInfiniteQuery({ queryKey: ["sentx-collection-nfts", token, sale], initialPageParam: 1, staleTime: 15_000, retry: 1,
    queryFn: ({ pageParam }) => getSentxCollectionNfts({ data: { token, page: pageParam, sale } }), getNextPageParam: (last, pages) => (last.more ? pages.length + 1 : undefined) });
  const rows = q.data?.pages.flatMap((page) => page.nfts) ?? [];
  const total = q.data?.pages[0]?.total ?? null;
  const error = q.isError ? "SentX is unavailable right now." : q.data?.pages[0]?.error ?? null;
  // Collections SentX keeps no list for (such as smart-contract ones) fall back to the list read from Hedera.
  if (!sale && !q.isPending && (error || rows.length === 0)) return <>{fallback}</>;
  const item = (nft: CollectionNft): MarketItem => ({ token, serial: nft.serial, name: nft.name, collection, price: nft.price ?? 0, seller: nft.seller ?? "", images: nft.images, rarity: nft.rarity, listedAt: nft.listedAt });
  return <section className="grid gap-3" aria-label="NFTs in this collection">
    <div className="vault-section-title"><h2>{sale ? "For sale" : "Every NFT"}</h2><span className="vault-subtle tnum">{total !== null ? `${total.toLocaleString("en-US")} in this collection` : "Live from SentX"}</span></div>
    <div className="market-chips" role="group" aria-label="Which NFTs to show">
      <button type="button" aria-pressed={!sale} onClick={() => setSale(false)}>All NFTs</button>
      <button type="button" aria-pressed={sale} onClick={() => setSale(true)}>For sale</button>
    </div>
    {q.isPending && <div className="market-grid" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((key) => <div key={key} className="nft-art" data-busy="true" />)}</div>}
    {sale && !q.isPending && rows.length === 0 && <p className="vault-subtle">{error ?? "Nothing in this collection is for sale right now."}</p>}
    <ul className="market-grid">{rows.map((nft) => <li key={nft.serial}>
      <button type="button" className="market-tile" data-listed={nft.listed ? "true" : "false"} aria-label={`View ${nft.name}, ${nft.listed ? `for sale at ${hbar(nft.price)}` : "not listed"}`} onClick={() => setOpen(item(nft))}>
        <span className="market-art"><MarketArt item={{ token, serial: nft.serial, name: nft.name, images: nft.images }} /><NftRarityBadge rarity={nft.rarity} /></span>
        <span className="market-tile-name">{nft.name}</span>
        <span className="market-tile-sub tnum">#{nft.serial}</span>
        {nft.listed ? <span className="market-tile-price tnum">{hbar(nft.price)}</span> : <span className="market-tile-status">Not listed</span>}
        <span className="market-tile-sub">{nft.listed ? (nft.seller === accountId ? "Your listing" : "For sale") : "Held by its owner"}</span>
      </button>
    </li>)}</ul>
    {q.hasNextPage && <Button variant="outline" className="w-full" disabled={q.isFetchingNextPage} onClick={() => { void q.fetchNextPage(); }}>{q.isFetchingNextPage ? "Loading…" : `Show more${!sale && total !== null ? ` (${rows.length.toLocaleString("en-US")} of ${total.toLocaleString("en-US")})` : ""}`}</Button>}
    <ListingDialog item={open} accountId={accountId} onClose={() => setOpen(null)} />
  </section>;
}

function LiveTitle({ title, busy, onRefresh }: { title: string; busy: boolean; onRefresh: () => void }) {
  return <div className="vault-section-title"><h2>{title}</h2><div className="flex items-center gap-2"><span className="market-live"><i aria-hidden="true" />Live from SentX</span>
    <Button variant="ghost" size="icon" aria-label={`Refresh ${title.toLowerCase()}`} disabled={busy} onClick={onRefresh}><RefreshCw size={16} className={busy ? "animate-spin" : ""} /></Button></div></div>;
}

const EVENT_ICONS: Record<MarketEventType, typeof Tag> = { listed: Tag, price_changed: TrendingUp, sold: BadgeCheck, delisted: CircleSlash };
const short = (id: string | null) => id ?? "";

/** Everything happening on SentX as it happens: listings, price changes, sales and delistings. */
export function LiveActivity({ accountId, token }: { accountId: string; token?: string }) {
  const q = useQuery({ queryKey: ["sentx-events", token ?? "all"], queryFn: () => getSentxEvents({ data: token ? { token } : {} }), staleTime: 8_000, refetchInterval: token ? 20_000 : 12_000, retry: 1 });
  const [open, setOpen] = useState<MarketItem | null>(null);
  const [only, setOnly] = useState<MarketEventType | "all">("all");
  const all = q.data?.events ?? [];
  const rows = only === "all" ? all : all.filter((row) => row.type === only);
  const error = q.isError ? "SentX is unavailable right now." : q.data?.error ?? null;
  const item = (row: MarketEvent): MarketItem => ({ token: row.token, serial: row.serial, name: row.name, collection: "", price: row.price ?? 0, seller: row.seller ?? "", images: row.images, rarity: row.rarity });
  return <section aria-label={token ? "Activity in this collection" : "Live activity"}>
    <LiveTitle title={token ? "Recent activity" : "Live activity"} busy={q.isFetching} onRefresh={() => { void q.refetch(); }} />
    <div className="market-chips" role="group" aria-label="Activity kinds">
      {(["all", "listed", "sold", "price_changed", "delisted"] as const).map((key) => <button key={key} type="button" aria-pressed={only === key} onClick={() => setOnly(key)}>{key === "all" ? "All" : EVENT_LABELS[key]}</button>)}
    </div>
    {q.isPending && <div className="market-feed" aria-hidden="true">{[0, 1, 2, 3, 4].map((key) => <div key={key} className="market-event animate-pulse" />)}</div>}
    {error && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive"><span>{error}</span><Button variant="ghost" size="sm" onClick={() => { void q.refetch(); }}>Try again</Button></div>}
    {!q.isPending && !error && rows.length === 0 && <div className="vault-empty"><Radio size={28} /><p>No activity yet</p></div>}
    <ul className="market-feed">{(token ? rows.slice(0, 12) : rows).map((row) => {
      const Icon = EVENT_ICONS[row.type];
      return <li key={row.id}><button type="button" className="market-event" data-kind={row.type} aria-label={`${EVENT_LABELS[row.type]}: ${row.name}`} onClick={() => setOpen(item(row))}>
        <span className="market-event-art"><MarketArt item={row} /></span>
        <span className="market-event-main">
          <span className="market-event-name">{row.name}</span>
          <span className="market-event-kind"><Icon size={12} aria-hidden="true" />{EVENT_LABELS[row.type]}{row.type === "sold" && row.buyer ? ` to ${short(row.buyer)}` : row.seller ? ` by ${short(row.seller)}` : ""}</span>
        </span>
        <span className="market-event-side">
          <b className="tnum">{row.type === "sold" ? "Sold " : ""}{hbar(row.price)}</b>
          <span className="flex items-center justify-end gap-1.5"><NftRarityBadge rarity={row.rarity} /><small>{timeAgo(row.at)}</small></span>
        </span>
      </button></li>;
    })}</ul>
    <ListingDialog item={open} accountId={accountId} onClose={() => setOpen(null)} />
  </section>;
}

const PAST: Record<MarketEventType, string> = { listed: "Listed for", price_changed: "Price changed to", sold: "Sold for", delisted: "Removed from sale at" };
const HISTORY_SHOWN = 6;

/** What one NFT was listed, sold and bought for on SentX, newest first, with any offers made on it. */
export function NftHistory({ token, serial, accountId }: { token: string; serial: number; accountId: string }) {
  const events = useQuery({ queryKey: ["sentx-events", token, serial], queryFn: () => getSentxEvents({ data: { token, serial } }), staleTime: 30_000, retry: 1 });
  const offers = useQuery({ queryKey: ["sentx-offers", token, serial], queryFn: () => getSentxOffers({ data: { token, serial } }), staleTime: 30_000, retry: 1 });
  const [all, setAll] = useState(false);
  const rows = events.data?.events ?? [];
  const shown = all ? rows : rows.slice(0, HISTORY_SHOWN);
  const bids = offers.data?.offers ?? [];
  const lastSale = rows.find((row) => row.type === "sold");
  const who = (id: string | null) => (id === accountId ? "you" : id ?? "");
  if (events.isPending) return <div className="h-16 animate-pulse rounded-2xl bg-secondary" aria-hidden="true" />;
  if (events.data?.error || events.isError) return <p role="status" className="vault-subtle">Price history is unavailable right now.</p>;
  return <section className="grid gap-2.5" aria-label="Price history">
    <div className="vault-section-title"><h2>Price history</h2><span className="vault-subtle">From SentX</span></div>
    {lastSale && <div className="market-price" data-listed="false"><small>{lastSale.buyer === accountId ? "You bought this for" : "Last sold for"}</small><strong className="tnum">{hbar(lastSale.price)}</strong><span className="vault-subtle">{shortDate(lastSale.at)}</span></div>}
    {rows.length === 0 && <p className="vault-subtle">This NFT has not been listed or sold on SentX yet.</p>}
    {rows.length > 0 && <ol className="market-history">{shown.map((row) => {
      const Icon = EVENT_ICONS[row.type];
      return <li key={row.id} data-kind={row.type}>
        <Icon size={14} aria-hidden="true" />
        <span className="min-w-0"><b>{row.price === null ? "Removed from sale" : <>{PAST[row.type]} <span className="tnum">{hbar(row.price)}</span></>}</b><small>{row.type === "sold" ? `${who(row.seller)} → ${who(row.buyer)}` : `by ${who(row.seller)}`}</small></span>
        <time dateTime={new Date(row.at).toISOString()}>{shortDate(row.at)}</time>
      </li>;
    })}</ol>}
    {rows.length > HISTORY_SHOWN && <Button variant="ghost" size="sm" className="justify-self-start" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show less" : `Show all ${rows.length}`}</Button>}
    {bids.length > 0 && <><div className="vault-section-title mt-2"><h2>Offers</h2><span className="vault-subtle">{bids.length} on SentX</span></div><OfferRows rows={bids} accountId={accountId} /></>}
  </section>;
}

function OfferRows({ rows, accountId, named = false }: { rows: MarketOffer[]; accountId: string; named?: boolean }) {
  return <ol className="market-history">{rows.map((row) => <li key={row.id} data-kind="offer">
    <HandCoins size={14} aria-hidden="true" />
    <span className="min-w-0"><b>{row.buyer === accountId ? "You offered" : "Offer of"} <span className="tnum">{hbar(row.price)}</span>{named ? ` · ${row.token}${row.serial ? ` #${row.serial}` : ""}` : ""}</b><small>{row.status}{row.buyer !== accountId ? ` · from ${row.buyer}` : ""}{row.listedPrice ? ` · listed at ${hbar(row.listedPrice)}` : ""}</small></span>
    <time>{shortDate(row.at)}</time>
  </li>)}</ol>;
}

export function useMyOffers(accountId: string) {
  return useQuery({ queryKey: ["sentx-offers", "account", accountId], queryFn: async () => {
    const result = await getSentxOffers({ data: { account: accountId } });
    if (result.error) throw new Error(result.error);
    return result;
  }, enabled: /^0\.0\.\d{1,12}$/.test(accountId), staleTime: 15_000, refetchInterval: 30_000, retry: 1 });
}

/** Offers the wallet made or received on SentX. Answering an offer happens on SentX itself. */
export function MyOffers({ accountId }: { accountId: string }) {
  const q = useMyOffers(accountId);
  const rows = q.data?.offers ?? [];
  return <section className="mt-6 grid gap-2.5" aria-label="My offers">
    <div className="vault-section-title"><h2>My offers</h2><span className="vault-subtle">Made and received</span></div>
    <Button variant="ghost" size="sm" disabled={q.isFetching} onClick={() => { void q.refetch(); }}><RefreshCw size={14} />Refresh offers</Button>
    {q.isPending && <p role="status">Loading offers…</p>}
    {q.isError && <p role="alert">SentX offers couldn’t load. Try Refresh offers.</p>}
    {!q.isPending && !q.isError && rows.length === 0 && <p className="vault-subtle">No offers yet. Offers you make and receive will appear here.</p>}
    <OfferRows rows={rows.filter((row) => row.seller === accountId)} accountId={accountId} named />
    {rows.some((row) => row.buyer === accountId) && <><h3>Offers you made</h3><OfferRows rows={rows.filter((row) => row.buyer === accountId)} accountId={accountId} named /></>}
    <Button asChild variant="ghost" className="justify-start"><a href={marketUrl("https://sentx.io/nft-marketplace/collections")} target="_blank" rel="noreferrer"><ArrowUpRight size={15} />Answer offers on SentX</a></Button>
  </section>;
}

function ListingDialog({ item, accountId, onClose }: { item: MarketItem | null; accountId: string; onClose: () => void }) {
  return <Dialog open={!!item} onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent className="nft-sheet max-h-[88dvh] overflow-y-auto sm:max-w-2xl">{item && <ListingSheet key={`${item.token}/${item.serial}`} item={item} accountId={accountId} />}</DialogContent></Dialog>;
}

function useLiveState(token: string, serial: number, buyer?: string) {
  return useQuery({ queryKey: ["sentx-nft", token, serial, buyer ?? ""], queryFn: () => getSentxNftState({ data: { token, serial, ...(buyer ? { buyer } : {}) } }), staleTime: 5_000, refetchInterval: 15_000, retry: 1 });
}

/** One NFT on the market: picture, rarity, live price, and buying or managing the listing with the wallet's approval. */
export function ListingSheet({ item, accountId }: { item: MarketItem; accountId: string }) {
  const live = useLiveState(item.token, item.serial, accountId);
  const refresh = useRefreshMarket(accountId);
  const state = live.data?.state;
  const listed = state ? state.listed : item.price > 0;
  const price = state?.price ?? (item.price > 0 ? item.price : null);
  const seller = state?.seller ?? (item.seller || null);
  const own = seller === accountId;
  const quote = live.data?.quote ?? null;
  const blocked = quote && !quote.quotable ? (quote.reason === "IN_CHECKOUT" ? "Someone is checking out this NFT right now." : quote.reason === "AUCTION" ? "This NFT is in an auction on SentX." : "This NFT can only be bought on SentX itself.") : quote?.affordable === false ? "This wallet does not hold enough HBAR for this NFT." : null;
  return <div className="nft-item">
    <MarketArt item={item} fit="contain" className="nft-item-art" priority />
    <div className="nft-item-info">
      <div>
        <DialogTitle className="break-words text-xl">{item.name}</DialogTitle>
        <DialogDescription className="mt-1.5">{item.collection ? `${item.collection} · ` : ""}{item.token} · Serial #{item.serial}</DialogDescription>
        <div className="mt-2.5"><NftRarityBadge rarity={item.rarity} showLabel /></div>
      </div>
      <div className="market-price" data-listed={listed ? "true" : "false"}>
        <small>{live.isPending ? "Checking the live price…" : listed ? (own ? "Your asking price" : "Price") : "Not for sale right now"}</small>
        {listed && <strong className="tnum">{hbar(price)}</strong>}
      </div>
      <dl className="nft-item-rows">
        {seller && listed && <div><dt>Seller</dt><dd className="tnum">{own ? "You" : seller}</dd></div>}
        <div><dt>Collection</dt><dd className="tnum">{item.token}</dd></div>
        {quote?.associated === false && !own && <div><dt>Your wallet</dt><dd>Collection not added yet</dd></div>}
      </dl>
      {live.data?.error && <p role="alert" className="text-sm text-destructive">{live.data.error}</p>}
      {listed && price !== null && !own && (live.data?.trading
        ? <div className="space-y-2">
          {blocked ? <p role="status" className="text-sm text-muted-foreground">{blocked}</p> : <SignButton accountId={accountId} verb={`Buy for ${hbar(price)}`} run={async (pass) => {
            const detail = `${accountId} buys ${item.token} #${item.serial} for ${price} HBAR`;
            try {
              const { buyOnSentx } = await import("@/lib/sentx-trade");
              const txId = await buyOnSentx(accountId, { token: item.token, serial: item.serial, price }, pass);
              audit({ action: "NFT purchase", detail, ok: true, txId });
              await refresh(item.token, item.serial);
              return txId;
            } catch (error) { audit({ action: "NFT purchase", detail: `${detail} · ${(error as Error).message}`, ok: false }); throw error; }
          }} done={(txId) => <><p className="font-semibold text-success">It’s yours — the NFT is in your wallet</p><a href={`${HASHSCAN}/transaction/${txId}`} target="_blank" rel="noreferrer" className="mt-2 block break-all text-xs text-foreground">View transaction ↗</a></>} />}
          <p className="vault-subtle">You pay the listed price plus a small network fee. Orion checks the purchase before your wallet signs it: it can only take this price and must deliver this NFT.</p>
        </div>
        : live.data && <MarketTrade url={sentxPage(item.token, item.serial)} verb="Buy" />)}
      {own && listed && <ManageListing token={item.token} serial={item.serial} accountId={accountId} price={price} trading={!!live.data?.trading} />}
      <NftHistory token={item.token} serial={item.serial} accountId={accountId} />
      <Button asChild variant="ghost" className="justify-start"><a href={sentxPage(item.token, item.serial)} target="_blank" rel="noreferrer"><ArrowUpRight size={15} />Make an offer on SentX</a></Button>
    </div>
  </div>;
}

function PriceField({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return <label className="market-price-field"><span>{label}</span><span className="market-price-input"><input inputMode="numeric" aria-label={label} placeholder="0" value={value} onChange={(event) => onChange(event.target.value.replace(/[^\d,]/g, "").slice(0, 12))} /><b aria-hidden="true">ℏ</b></span></label>;
}

function ListButton({ token, serial, accountId, text, verb }: { token: string; serial: number; accountId: string; text: string; verb: string }) {
  const refresh = useRefreshMarket(accountId);
  const price = parseListPrice(text);
  return <SignButton accountId={accountId} verb={verb} disabled={price === null} run={async (pass) => {
    const detail = `${accountId} lists ${token} #${serial} for ${text} HBAR`;
    try {
      const { listOnSentx } = await import("@/lib/sentx-trade");
      const txId = await listOnSentx(accountId, token, serial, text, pass);
      audit({ action: "NFT listing", detail, ok: true, txId });
      await refresh(token, serial);
      return txId;
    } catch (error) { audit({ action: "NFT listing", detail: `${detail} · ${(error as Error).message}`, ok: false }); throw error; }
  }} done={(txId) => <><p className="font-semibold text-success">Listed on SentX for {hbar(price)}</p><a href={`${HASHSCAN}/transaction/${txId}`} target="_blank" rel="noreferrer" className="mt-2 block break-all text-xs text-foreground">View transaction ↗</a></>} />;
}

function ManageListing({ token, serial, accountId, price, trading }: { token: string; serial: number; accountId: string; price: number | null; trading: boolean }) {
  const refresh = useRefreshMarket(accountId);
  const [text, setText] = useState("");
  if (!trading) return <MarketTrade url={sentxPage(token, serial)} verb="Manage listing" />;
  return <div className="space-y-3">
    <PriceField label="New price in whole HBAR" value={text} onChange={setText} />
    <ListButton token={token} serial={serial} accountId={accountId} text={text} verb="Change price" />
    <SignButton accountId={accountId} verb="Remove from sale" run={async (pass) => {
      const detail = `${accountId} delists ${token} #${serial}`;
      try {
        const { unlistOnSentx } = await import("@/lib/sentx-trade");
        const txId = await unlistOnSentx(accountId, token, serial, pass);
        audit({ action: "NFT delisting", detail, ok: true, txId });
        await refresh(token, serial);
        return txId;
      } catch (error) { audit({ action: "NFT delisting", detail: `${detail} · ${(error as Error).message}`, ok: false }); throw error; }
    }} done={(txId) => <><p className="font-semibold text-success">Removed from sale</p><a href={`${HASHSCAN}/transaction/${txId}`} target="_blank" rel="noreferrer" className="mt-2 block break-all text-xs text-foreground">View transaction ↗</a></>} />
    {price !== null && <p className="vault-subtle">Listed for {hbar(price)}. Changing the price or removing it needs your approval and a small network fee.</p>}
  </div>;
}

/** Beside an NFT the wallet owns: list it on SentX, change its price or take it down, without leaving Orion. */
export function SellOnSentx({ token, serial, accountId, floor }: { token: string; serial: number; accountId: string; floor: ReactNode }) {
  const live = useLiveState(token, serial);
  const [text, setText] = useState("");
  const state = live.data?.state;
  const mine = !!state?.listed && state.seller === accountId;
  return <div className="space-y-3 border-t border-border pt-4">
    <p className="flex items-center gap-2 text-sm font-medium"><ShoppingBag size={16} aria-hidden="true" />{mine ? "For sale on SentX" : "Sell this NFT"}</p>
    {floor}
    {live.isPending && <div className="h-12 animate-pulse rounded-lg bg-secondary" />}
    {live.data?.error && <p role="alert" className="text-sm text-destructive">{live.data.error}</p>}
    {live.data && !live.data.error && (mine
      ? <><div className="market-price" data-listed="true"><small>Your asking price</small><strong className="tnum">{hbar(state?.price ?? null)}</strong></div><ManageListing token={token} serial={serial} accountId={accountId} price={state?.price ?? null} trading={live.data.trading} /></>
      : live.data.trading
        ? <><PriceField label="Price in whole HBAR" value={text} onChange={setText} /><ListButton token={token} serial={serial} accountId={accountId} text={text} verb="List for sale" />
          <p className="vault-subtle">Listing lets SentX move only this NFT, and only when a buyer pays your price. SentX keeps 2% of the sale and creator royalties also come out of it. Network fee is a few cents.</p></>
        : <MarketTrade url={sentxPage(token, serial)} verb="List for sale" />)}
  </div>;
}

