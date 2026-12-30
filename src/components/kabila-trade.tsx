import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SignButton } from "@/components/aurion";
import { HASHSCAN } from "@/lib/hedera";
import { audit } from "@/lib/guard";
import { getKabilaListing, getKabilaListings, parseListingPrice, priceLabel, type KabilaListing } from "@/lib/kabila";

const receipt = (title: string) => (txId: string) => <><p className="font-semibold text-success">{title}</p><a href={`${HASHSCAN}/transaction/${txId}`} target="_blank" rel="noreferrer" className="mt-2 block break-all text-xs text-foreground">View transaction ↗</a></>;

/** NFTs for sale in one collection, bought without leaving Orion. */
export function KabilaListings({ tokenId, accountId }: { tokenId: string; accountId: string }) {
  const cache = useQueryClient();
  const [chosen, setChosen] = useState<KabilaListing | null>(null);
  const listings = useQuery({ queryKey: ["kabila-listings", tokenId], queryFn: () => getKabilaListings(tokenId), staleTime: 30_000, retry: 1 });
  const rows = listings.data ?? [];
  return <section className="kabila-trade" aria-label="For sale on Kabila">
    <div className="vault-section-title"><h2>For sale</h2><span className="vault-subtle">Buy inside Orion · Kabila</span></div>
    {listings.isPending && <div className="h-14 animate-pulse rounded-2xl bg-secondary" />}
    {listings.isError && <p role="alert" className="text-sm text-destructive">{listings.error.message}</p>}
    {listings.isSuccess && rows.length === 0 && <p className="vault-subtle">Nothing from this collection is listed on Kabila right now.</p>}
    {!chosen && <ul className="kabila-list">{rows.map((row) => <li key={row.serial}>
      <span className="min-w-0"><span className="block truncate text-sm font-semibold">{row.name}</span><span className="block text-xs text-muted-foreground tnum">Serial #{row.serial}{row.seller === accountId ? " · Your listing" : ""}</span></span>
      <span className="text-sm font-semibold tnum">{priceLabel(row.price)}</span>
      <Button size="sm" disabled={row.seller === accountId} aria-label={`Buy ${row.name} serial ${row.serial} for ${priceLabel(row.price)}`} onClick={() => setChosen(row)}>Buy</Button>
    </li>)}</ul>}
    {chosen && <div className="kabila-review">
      <p className="text-sm">Buy <strong>{chosen.name}</strong> <span className="text-muted-foreground tnum">· Serial #{chosen.serial}</span></p>
      <p className="kabila-price tnum">{priceLabel(chosen.price)}</p>
      <p className="vault-subtle"><ShieldCheck size={13} className="mr-1 inline align-[-2px]" aria-hidden="true" />Before signing, Orion checks the purchase takes no more than this price and delivers this NFT to {accountId}. A small network fee may apply.</p>
      <SignButton accountId={accountId} verb={`Approve purchase for ${priceLabel(chosen.price)}`} run={async (pass) => {
        const detail = `${accountId} buys ${chosen.tokenId} #${chosen.serial} for ${chosen.price} HBAR on Kabila`;
        try {
          const { buyOnKabila } = await import("@/lib/kabila-trade");
          const txId = await buyOnKabila(accountId, chosen, pass);
          audit({ action: "NFT purchase", detail, ok: true, txId });
          await Promise.all([cache.invalidateQueries({ queryKey: ["nfts", accountId] }), cache.invalidateQueries({ queryKey: ["acct", accountId] }), cache.invalidateQueries({ queryKey: ["kabila-listings", tokenId] })]);
          return txId;
        } catch (error) { audit({ action: "NFT purchase", detail: `${detail} · ${(error as Error).message}`, ok: false }); throw error; }
      }} done={receipt("NFT bought. It is in My NFTs.")} />
      <Button variant="ghost" className="w-full" onClick={() => setChosen(null)}>Back to listings</Button>
    </div>}
  </section>;
}

/** Shown beside an NFT the wallet owns: set a price and list it, or take it off sale. */
export function KabilaSell({ accountId, tokenId, serial }: { accountId: string; tokenId: string; serial: number }) {
  const cache = useQueryClient();
  const [price, setPrice] = useState("");
  const key = ["kabila-listing", tokenId, serial];
  const listing = useQuery({ queryKey: key, queryFn: () => getKabilaListing(tokenId, serial), staleTime: 30_000, retry: false });
  const mine = listing.data && listing.data.seller === accountId ? listing.data : null;
  const amount = parseListingPrice(price);
  const refresh = () => Promise.all([cache.invalidateQueries({ queryKey: key }), cache.invalidateQueries({ queryKey: ["kabila-listings", tokenId] })]);
  if (mine) return <div className="kabila-review">
    <p className="text-sm font-medium"><Tag size={14} className="mr-1.5 inline align-[-2px]" aria-hidden="true" />Listed on Kabila</p>
    <p className="kabila-price tnum">{priceLabel(mine.price)}</p>
    <SignButton accountId={accountId} verb="Remove from sale" run={async (pass) => {
      const detail = `${accountId} delists ${tokenId} #${serial} on Kabila`;
      try {
        const { delistOnKabila } = await import("@/lib/kabila-trade");
        const txId = await delistOnKabila(accountId, tokenId, serial, pass);
        audit({ action: "NFT delisting", detail, ok: true, txId }); await refresh();
        return txId;
      } catch (error) { audit({ action: "NFT delisting", detail: `${detail} · ${(error as Error).message}`, ok: false }); throw error; }
    }} done={receipt("Removed from sale")} />
  </div>;
  return <div className="kabila-review">
    <label className="block text-sm font-medium" htmlFor={`kabila-price-${tokenId}-${serial}`}>Your price in HBAR</label>
    <input id={`kabila-price-${tokenId}-${serial}`} className="field tnum" inputMode="decimal" placeholder="0.00" value={price} onChange={(event) => setPrice(event.target.value)} />
    {price.trim() !== "" && amount === null && <p role="alert" className="text-xs text-destructive">Enter at least 1 HBAR, with up to two decimals.</p>}
    <p className="vault-subtle">Listing lets Kabila’s marketplace move this one NFT when it sells. Removing it from sale takes that permission back. Kabila and creator fees come out of the sale.</p>
    <SignButton accountId={accountId} disabled={amount === null} verb={amount === null ? "List on Kabila" : `List for ${priceLabel(amount)}`} run={async (pass) => {
      const detail = `${accountId} lists ${tokenId} #${serial} for ${price.trim()} HBAR on Kabila`;
      try {
        const { listOnKabila } = await import("@/lib/kabila-trade");
        const txId = await listOnKabila(accountId, tokenId, serial, price, pass);
        audit({ action: "NFT listing", detail, ok: true, txId }); await refresh();
        return txId;
      } catch (error) { audit({ action: "NFT listing", detail: `${detail} · ${(error as Error).message}`, ok: false }); throw error; }
    }} done={receipt("Listed for sale on Kabila")} />
  </div>;
}
