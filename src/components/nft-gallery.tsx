import { useState } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, ExternalLink, ImageIcon, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Panel, Label, SignButton } from "@/components/aurion";
import { RecipientField } from "@/components/contacts";
import { HASHSCAN } from "@/lib/hedera";
import { parseTypedAccountId } from "@/lib/recipient";
import { getTokenInfo, royaltyPercent } from "@/lib/airdrops";
import { getNfts, type Nft } from "@/lib/nfts";
import { audit } from "@/lib/guard";
import { REFRESH_MS } from "@/lib/refresh";
import { NftReceive } from "@/components/nft-receive";
import { ListForSale } from "@/components/nft-market-links";
import { NftArtwork, nftMetaQuery } from "@/components/nft-artwork";
import { NftHologram } from "@/components/nft-hologram";
import { NftRarityBadge, useNftRarityMap } from "@/components/nft-rarity";
import { rarityKey, type NftRarity } from "@/lib/nft-rarity";
import { NftHistory, useMyListings } from "@/components/sentx-market";
import { hbar } from "@/lib/nft-market";

function NftTile({ nft, rarity, listed, onOpen }: { nft: Nft; rarity: NftRarity | null; listed: number | null; onOpen: () => void }) {
  const meta = useQuery(nftMetaQuery(nft));
  return <Button variant="ghost" onClick={onOpen} aria-label={`View NFT ${nft.token_id} #${nft.serial_number}`} className="vault-nft-tile h-auto min-w-0 flex-col items-stretch gap-2 p-0 text-left hover:bg-transparent">
    <div className="vault-nft-art"><NftArtwork images={meta.data?.images ?? []} name={meta.data?.name ?? "NFT"} pending={meta.isPending} /><NftRarityBadge rarity={rarity} /></div>
    <span className="truncate text-sm font-semibold">{meta.data?.name ?? nft.token_id}</span>
    <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground"><span>#{nft.serial_number}</span>{listed !== null && <span className="market-listed-tag tnum">Listed {hbar(listed)}</span>}</span>
  </Button>;
}

export function NftGallery({ accountId }: { accountId: string }) {
  const [selected, setSelected] = useState<Nft | null>(null);
  const rarityQuery = useNftRarityMap(accountId);
  const { rarities } = rarityQuery;
  const mine = useMyListings(accountId);
  const asking = new Map((mine.data?.listings ?? []).map((row) => [rarityKey(row.token, row.serial), row.price]));
  const nfts = useInfiniteQuery({ queryKey: ["nfts", accountId], initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => getNfts(accountId, pageParam), getNextPageParam: (last) => last.links.next ?? undefined,
    refetchInterval: REFRESH_MS, retry: 1 });
  const rows = nfts.data?.pages.flatMap((page) => page.nfts) ?? [];
  return <Panel className="vault-nft-gallery">
    <div className="vault-section-title"><h2>Collectibles</h2><div className="flex items-center gap-2"><span className="vault-subtle tnum">{rows.length}{nfts.hasNextPage ? "+" : ""} NFTs</span><Button variant="ghost" size="icon" aria-label="Refresh NFTs" disabled={nfts.isFetching || rarityQuery.isFetching} onClick={() => { void nfts.refetch(); void rarityQuery.refetch(); }}><RefreshCw size={17} className={nfts.isFetching || rarityQuery.isFetching ? "animate-spin" : ""} /></Button></div></div>
    {nfts.isPending && <div className="grid grid-cols-2 gap-4">{[0, 1].map((key) => <div key={key} className="aspect-square animate-pulse rounded-lg bg-secondary" />)}</div>}
    {nfts.isError && <p role="alert" className="mb-4 text-sm text-destructive">{nfts.error.message}</p>}
    {!nfts.isPending && !nfts.isError && rows.length === 0 && <div className="vault-empty"><ImageIcon size={30} /><p>No collectibles yet</p><span className="vault-subtle tnum">{accountId}</span></div>}
    {rows.length > 0 && rarityQuery.isError && <div role="status" className="mb-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span>SentX rarity couldn’t load. Your NFTs are still here.</span><Button variant="ghost" size="sm" disabled={rarityQuery.isFetching} onClick={() => { void rarityQuery.refetch(); }}>Retry rarity</Button></div>}
    <div className="vault-nft-grid">{rows.map((nft) => <NftTile key={`${nft.token_id}/${nft.serial_number}`} nft={nft} rarity={rarities.get(rarityKey(nft.token_id, nft.serial_number)) ?? null} listed={asking.get(rarityKey(nft.token_id, nft.serial_number)) ?? null} onOpen={() => setSelected(nft)} />)}</div>
    {nfts.hasNextPage && <Button variant="outline" className="mt-5 w-full" disabled={nfts.isFetchingNextPage} onClick={() => nfts.fetchNextPage()}>{nfts.isFetchingNextPage ? "Loading…" : "Load more"}</Button>}
    <NftReceive key={accountId} accountId={accountId} />
    <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}><DialogContent className="nft-immersive">{selected && <NftDetails key={`${selected.token_id}/${selected.serial_number}`} nft={selected} accountId={accountId} rarity={rarities.get(rarityKey(selected.token_id, selected.serial_number)) ?? null} />}</DialogContent></Dialog>
  </Panel>;
}

function NftDetails({ nft, accountId, rarity }: { nft: Nft; accountId: string; rarity: NftRarity | null }) {
  const meta = useQuery(nftMetaQuery(nft));
  const cache = useQueryClient();
  const [sending, setSending] = useState(false);
  const [to, setTo] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [ambient, setAmbient] = useState<string | null>(null);
  const name = meta.data?.name ?? `${nft.token_id} #${nft.serial_number}`;
  const recipient = parseTypedAccountId(to) ?? to.trim();
  const valid = !!parseTypedAccountId(to) && parseTypedAccountId(to) !== accountId;
  return <>
    <div className="nft-immersive-ambient" aria-hidden="true">{ambient && <img key={ambient} src={ambient} alt="" referrerPolicy="no-referrer" decoding="async" />}</div>
    <div className="nft-immersive-scroll">
    <NftHologram images={meta.data?.images ?? []} name={name} pending={meta.isPending} onArtwork={setAmbient}>
      <DialogDescription className="nft-immersive-kicker">{nft.token_id} · Serial #{nft.serial_number}</DialogDescription>
      <DialogTitle className="nft-immersive-title">{name}</DialogTitle>
      <NftRarityBadge rarity={rarity} showLabel />
    </NftHologram>
    <div className="nft-immersive-sheet">
    <div className="nft-immersive-grabber" aria-hidden="true" />
    {meta.data?.description && <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{meta.data.description}</p>}
    <TokenFacts tokenId={nft.token_id} serial={nft.serial_number} />
    <Button asChild variant="ghost" className="justify-start"><a href={`${HASHSCAN}/token/${nft.token_id}/${nft.serial_number}`} target="_blank" rel="noreferrer"><ExternalLink size={15} />View on HashScan</a></Button>
    <ListForSale tokenId={nft.token_id} serial={nft.serial_number} accountId={accountId} />
    <NftHistory token={nft.token_id} serial={nft.serial_number} accountId={accountId} />
    {!sending ? <Button variant="outline" onClick={() => setSending(true)}><ArrowUpRight size={17} />Send NFT</Button> : <div className="space-y-4 border-t border-border pt-4">
      {!reviewed ? <><RecipientField value={to} self={accountId} onChange={setTo} /><Button className="w-full" disabled={!valid} onClick={() => setReviewed(true)}>Review transfer</Button></> : <>
        <p className="text-sm">Send <strong>{name}</strong></p><p className="break-all font-mono text-sm">To {recipient}</p>
        <p className="text-xs text-muted-foreground">Permanent transfer. Hedera fees and any collection royalties or custom fees apply. Network fee cap: 2 HBAR; collection fees are additional.</p>
        <SignButton accountId={accountId} verb="Approve NFT transfer" run={async (pass) => {
          const detail = `${accountId} → ${recipient} ${nft.token_id} #${nft.serial_number}`;
          try {
            const { sendNft } = await import("@/lib/signer");
            const txId = await sendNft(accountId, recipient, nft.token_id, nft.serial_number, pass);
            audit({ action: "NFT send", detail, ok: true, txId });
            await cache.invalidateQueries({ queryKey: ["nfts", accountId] });
            await cache.invalidateQueries({ queryKey: ["acct", accountId] });
            return txId;
          } catch (error) { audit({ action: "NFT send", detail: `${detail} · ${(error as Error).message}`, ok: false }); throw error; }
        }} done={(txId) => <><p className="font-semibold text-success">NFT sent on Hedera</p><a href={`${HASHSCAN}/transaction/${txId}`} target="_blank" rel="noreferrer" className="mt-2 block break-all text-xs text-foreground">View transaction ↗</a></>} />
        <Button variant="ghost" onClick={() => setReviewed(false)}>Change recipient</Button>
      </>}
    </div>}
    </div>
    </div>
  </>;
}
function TokenFacts({ tokenId, serial }: { tokenId: string; serial: number }) {
  const q = useQuery({ queryKey: ["token-info", tokenId], queryFn: () => getTokenInfo(tokenId), staleTime: 3600000 });
  if (q.isPending) return <div className="h-28 animate-pulse rounded-lg bg-secondary" />;
  if (q.isError) return <p className="text-xs text-destructive">{q.error.message}</p>;
  const t = q.data, royalties = t.custom_fees?.royalty_fees ?? [];
  const row = (k: string, v: string) => <div className="flex justify-between gap-3 py-1.5"><dt className="text-muted-foreground">{k}</dt><dd className="break-all text-right font-mono">{v}</dd></div>;
  const flag = (k: unknown) => (k ? "Yes" : "No");
  return <dl className="divide-y divide-border rounded-lg border border-border px-3 text-xs">
    {row("Collection", `${t.name} (${t.symbol})`)}
    {row("Serial", `#${serial}`)}
    {row("Creator / treasury", t.treasury_account_id ?? "—")}
    {royalties.length === 0 ? row("Royalty", "None") : royalties.map((r, i) => <div key={i}>{row(`Royalty ${royalties.length > 1 ? i + 1 : ""}`.trim(), `${royaltyPercent(r.amount).toFixed(2)}% → ${r.collector_account_id}`)}</div>)}
    {(t.custom_fees?.fixed_fees ?? []).map((f, i) => <div key={`f${i}`}>{row("Fixed fee", `${f.denominating_token_id ? f.amount + " units " + f.denominating_token_id : f.amount / 1e8 + " HBAR"} → ${f.collector_account_id}`)}</div>)}
    {row("Pausable", t.pause_key ? `Yes · ${t.pause_status === "PAUSED" ? "Paused" : "Active"}` : "No")}
    {row("KYC required", flag(t.kyc_key))}
    {row("Freezable", flag(t.freeze_key))}
    {row("Admin can wipe", flag(t.wipe_key))}
  </dl>;
}
