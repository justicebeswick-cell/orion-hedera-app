import { KeyRound, ShieldCheck, Smartphone, Send, LifeBuoy } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

const POINTS = [
  {
    icon: Smartphone,
    title: "Your keys stay on this device",
    body: "Your private key and 24 recovery words are created on your device and locked with your device code. Orion's servers never receive them.",
  },
  {
    icon: ShieldCheck,
    title: "Orion never holds your HBAR",
    body: "Your HBAR and tokens sit in your own Hedera account on the public network. Orion has no account that holds customer funds and cannot move, freeze or reverse them.",
  },
  {
    icon: Send,
    title: "Only you can approve",
    body: "Every send, swap, stake or NFT trade is shown for review, signed on your device with your code or biometrics, and sent straight to Hedera.",
  },
  {
    icon: LifeBuoy,
    title: "Recovery is in your hands",
    body: "Orion cannot reset your code or restore a wallet for you. The optional email backup stores only a locked file; its passphrase never leaves your device.",
  },
] as const;

/** Plain-language explanation of Orion's self-custody model, opened from Settings. */
export function HowKeysWork({ label = "How your keys work" }: { label?: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm" className="mt-3">
          <KeyRound size={14} /> {label}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>How your keys work</DialogTitle>
          <DialogDescription>Orion is a self-custody wallet. You hold the keys; Orion is only the app you use them with.</DialogDescription>
        </DialogHeader>
        <ul className="space-y-4">
          {POINTS.map(({ icon: Icon, title, body }) => (
            <li key={title} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-primary">
                <Icon size={15} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">{title}</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">{body}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="text-xs leading-5 text-muted-foreground">
          Buying HBAR with a card is handled by the payment provider you choose, and swaps run on-chain through SaucerSwap. Orion never takes possession of your funds in either.{" "}
          <Link to="/security" className="text-primary underline underline-offset-2">Read the full security page</Link>
        </p>
      </DialogContent>
    </Dialog>
  );
}
