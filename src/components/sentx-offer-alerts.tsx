import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useAccount } from "@/lib/account";
import { hbar } from "@/lib/nft-market";
import { MyOffers, useMyOffers } from "@/components/sentx-market";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/** Account-scoped alerts while the unlocked app is open; no background push or signing. */
export function SentxOfferAlerts() {
  const { id, ready } = useAccount();
  return ready && id ? <AccountOfferAlerts key={id} accountId={id} /> : null;
}

export function AccountOfferAlerts({ accountId }: { accountId: string }) {
  const q = useMyOffers(accountId);
  const seen = useRef(new Set<string>());
  const notifications = useRef(new Set<string | number>());
  const [open, setOpen] = useState(false);
  useEffect(() => () => { for (const id of notifications.current) toast.dismiss(id); }, []);
  useEffect(() => {
    if (!q.data || q.isError) return;
    for (const offer of q.data.offers) {
      if (seen.current.has(offer.id)) continue;
      seen.current.add(offer.id);
      if (offer.seller !== accountId || offer.buyer === accountId || /accepted|cancel|expired|reject|declin|completed|closed/i.test(offer.status)) continue;
      const id = toast("New offer on your NFT", {
        description: `${hbar(offer.price)} · ${offer.token}${offer.serial ? ` #${offer.serial}` : ""} · from ${offer.buyer}`,
        duration: 10000,
        action: { label: "View offers", onClick: () => setOpen(true) },
      });
      notifications.current.add(id);
    }
  }, [q.data, q.isError, accountId]);
  return <Dialog open={open} onOpenChange={setOpen}><DialogContent className="nft-sheet max-h-[85dvh] overflow-y-auto"><DialogTitle>My offers</DialogTitle><DialogDescription>Offers made and received by this wallet. Review before answering on SentX.</DialogDescription><MyOffers accountId={accountId} /></DialogContent></Dialog>;
}
