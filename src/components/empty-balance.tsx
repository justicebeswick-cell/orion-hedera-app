import { Link } from "@tanstack/react-router";
import { ArrowDownLeft, CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";

export function EmptyBalancePrompt({
  title = "Add HBAR to get started",
  description,
  showReceive = true,
  compact = false,
}: {
  title?: string;
  description: string;
  showReceive?: boolean;
  compact?: boolean;
}) {
  return (
    <section
      aria-label={title}
      className={`rounded-xl border border-primary/35 bg-primary/5 ${compact ? "p-3.5" : "p-4"}`}
    >
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button asChild size={compact ? "sm" : "default"} className="flex-1 min-w-[8rem]">
          <Link to="/vault" search={{ section: "buy" }}>
            <CreditCard size={15} />
            Buy HBAR
          </Link>
        </Button>
        {showReceive && (
          <Button asChild variant="outline" size={compact ? "sm" : "default"} className="flex-1 min-w-[8rem]">
            <Link to="/vault" search={{ section: "receive" }}>
              <ArrowDownLeft size={15} />
              Receive HBAR
            </Link>
          </Button>
        )}
      </div>
    </section>
  );
}