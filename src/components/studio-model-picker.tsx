import { useState } from "react";
import { Check, ChevronDown, KeyRound } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  STUDIO_MODELS,
  STUDIO_PROVIDERS,
  getStudioModel,
  type StudioModelId,
  type StudioProvider,
} from "@/lib/studio-models";

export function ProviderMark({ provider, className = "size-4" }: { provider: StudioProvider; className?: string }) {
  if (provider === "openai") {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.7" />
        <path d="M12 3.5v17M4.6 7.8l14.8 8.4M19.4 7.8L4.6 16.2" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" opacity="0.85" />
        <circle cx="12" cy="12" r="2.6" fill="var(--background)" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    );
  }
  if (provider === "anthropic") {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path d="M12 3.5v17M3.5 12h17M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (provider === "google") {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path d="M12 3c.6 5.2 3.8 8.4 9 9-5.2.6-8.4 3.8-9 9-.6-5.2-3.8-8.4-9-9 5.2-.6 8.4-3.8 9-9Z" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.7" />
      <path d="M6.5 17.5L17.5 6.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function StudioModelPicker({
  value,
  onChange,
  compact = false,
}: {
  value: StudioModelId;
  onChange: (id: StudioModelId) => void;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const active = getStudioModel(value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Choose AI model: ${active.name}`}
          className={`studio-pill inline-flex items-center gap-2 rounded-full text-foreground transition hover:border-primary/50 ${
            compact ? "h-9 px-3 text-xs" : "h-10 px-3.5 text-xs"
          }`}
        >
          <ProviderMark provider={active.provider} className="size-3.5 shrink-0 text-primary" />
          <span className="max-w-[9.5rem] truncate font-medium">{compact ? active.shortName : active.name}</span>
          <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[18.5rem] rounded-2xl border border-border bg-card p-2 text-card-foreground shadow-2xl"
      >
        <div className="px-2.5 pb-1.5 pt-1">
          <p className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground">AI Model</p>
        </div>
        <div className="max-h-[65dvh] space-y-2 overflow-y-auto pr-0.5">
          {STUDIO_PROVIDERS.map((group) => {
            const models = STUDIO_MODELS.filter((m) => m.provider === group.id);
            return (
              <div key={group.id}>
                <div className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                  <ProviderMark provider={group.id} className="size-3" />
                  <span>{group.label}</span>
                </div>
                <div className="space-y-0.5">
                  {models.map((m) => {
                    const selected = m.id === active.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          onChange(m.id);
                          setOpen(false);
                        }}
                        className={`flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                          selected ? "bg-primary/15 text-foreground" : "hover:bg-foreground/5"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-medium">{m.name}</span>
                            {!m.builtIn && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-foreground/10 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                <KeyRound className="size-2.5" /> Key
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{m.tagline}</p>
                        </div>
                        {selected && <Check className="mt-0.5 size-4 shrink-0 text-primary" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}