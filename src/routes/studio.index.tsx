import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useContext, useEffect, useState } from "react";
import {
  MessageSquarePlus,
  MessagesSquare,
  Trash2,
  Bot,
  Compass,
  ArrowUp,
  Wallet,
  Send,
  FileText,
  Coins,
} from "lucide-react";
import { Shell, ShellEmbed, Label, AurionLogo } from "@/components/aurion";
import { Button } from "@/components/ui/button";
import { clearStudio, deleteThread, readThreads, readImages, type SavedImage, type Thread } from "@/lib/studio-threads";
import {
  DEFAULT_STUDIO_MODEL,
  getSavedStudioModel,
  getStudioModel,
  saveStudioModel,
  type StudioModelId,
} from "@/lib/studio-models";
import { ProviderMark, StudioModelPicker } from "@/components/studio-model-picker";
import { saveToPhone } from "@/components/generation-canvas";
import { AgentsStudio } from "@/components/studio-agents";
import { DappBrowser } from "@/components/dapp-browser";

export const Route = createFileRoute("/studio/")({
  head: () => ({
    meta: [
      { title: "AI Studio — Orion" },
      { name: "description", content: "Ask about your wallet, draft sends, write memos and create images with Orion's built-in AI." },
      { property: "og:title", content: "Orion AI Studio" },
      { property: "og:description", content: "Your Hedera wallet assistant, writer and image creator." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Studio,
});

const starters = [
  { text: "What's in my wallet right now?", label: "Wallet snapshot", icon: Wallet },
  { text: "Send 5 HBAR to one of my contacts", label: "Draft a send", icon: Send },
  { text: "Write Pact terms for a logo design job", label: "Draft Pact", icon: FileText },
  { text: "Explain my staking rewards simply", label: "Staking insight", icon: Coins },
];

function Studio() {
  const nav = useNavigate();
  const [tab, setTab] = useState<"chat" | "agents" | "discover">("chat");
  const [threads, setThreads] = useState<Thread[]>([]);
  const [images, setImages] = useState<SavedImage[]>([]);
  const [prompt, setPrompt] = useState("");
  const [modelId, setModelId] = useState<StudioModelId>(DEFAULT_STUDIO_MODEL);
  useEffect(() => {
    setThreads(readThreads());
    setImages(readImages());
    setModelId(getSavedStudioModel());
  }, []);

  const chooseModel = (id: StudioModelId) => {
    setModelId(id);
    saveStudioModel(id);
  };
  const activeModel = getStudioModel(modelId);
  const start = (q?: string) =>
    nav({
      to: "/studio/$threadId",
      params: { threadId: crypto.randomUUID() },
      search: { q, agent: undefined, model: modelId },
    });

  const embedded = useContext(ShellEmbed);
  return (
    <Shell title="Studio">
      {embedded ? (
        <div className="mb-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <AurionLogo className="size-5" sizes="20px" />
            <span>Ask Orion, run agents or explore apps.</span>
          </div>
          <StudioModelPicker value={modelId} onChange={chooseModel} compact />
        </div>
      ) : (
        <div className="studio-heading mb-5 flex items-center justify-between gap-3 py-2">
          <h1 className="text-3xl font-light tracking-tight">AI Studio</h1>
          <StudioModelPicker value={modelId} onChange={chooseModel} />
        </div>
      )}
      <div
        className={`studio-tabs studio-pill grid grid-cols-3 gap-1 rounded-full p-1 ${
          embedded ? "mb-5 [&_button]:h-9 [&_button]:text-xs" : "mb-6"
        }`}
        role="tablist"
        aria-label="Studio views"
      >
        <Button role="tab" aria-selected={tab === "chat"} variant={tab === "chat" ? "default" : "ghost"} className="rounded-full" onClick={() => setTab("chat")}>
          <MessagesSquare className="size-4" /> Chat
        </Button>
        <Button role="tab" aria-selected={tab === "agents"} variant={tab === "agents" ? "default" : "ghost"} className="rounded-full" onClick={() => setTab("agents")}>
          <Bot className="size-4" /> Agents
        </Button>
        <Button role="tab" aria-selected={tab === "discover"} variant={tab === "discover" ? "default" : "ghost"} className="rounded-full" onClick={() => setTab("discover")}>
          <Compass className="size-4" /> Discover
        </Button>
      </div>

      <div hidden={tab !== "chat"} role="tabpanel" aria-label="Chat" className="studio-view">
        <form
          className="studio-composer-shell mb-5 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (prompt.trim()) start(prompt.trim());
          }}
        >
          <div className="mb-2.5 flex items-center gap-2 text-xs text-muted-foreground">
            <ProviderMark provider={activeModel.provider} className="size-3.5 text-primary" />
            <span className="font-medium text-foreground">{activeModel.name}</span>
            <span className="opacity-60">·</span>
            <span className="truncate">{activeModel.tagline}</span>
          </div>
          <textarea
            aria-label="Message to Orion"
            className="min-h-20 w-full resize-none bg-transparent text-base leading-relaxed outline-none placeholder:text-muted-foreground"
            placeholder={`Ask ${activeModel.shortName} anything about Hedera, your wallet, or ideas…`}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && prompt.trim()) {
                e.preventDefault();
                start(prompt.trim());
              }
            }}
          />
          <div className="mt-2 flex items-center justify-between border-t border-border/60 pt-3">
            <Button type="button" variant="ghost" size="sm" className="rounded-full text-xs" onClick={() => start()}>
              <MessageSquarePlus className="size-4" /> New chat
            </Button>
            <Button type="submit" size="icon" aria-label="Start conversation" disabled={!prompt.trim()} className="size-9 rounded-full">
              <ArrowUp className="size-4" />
            </Button>
          </div>
        </form>

        <div className="mb-7 grid grid-cols-2 gap-3">
          {starters.map((s) => {
            const Icon = s.icon;
            return (
              <button
                key={s.text}
                type="button"
                onClick={() => start(s.text)}
                className="studio-starter panel flex min-h-24 flex-col items-start justify-between gap-2.5 p-4 text-left transition"
              >
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                  <Icon className="size-3.5 text-primary" />
                  {s.label}
                </span>
                <span className="text-xs leading-snug text-foreground">{s.text}</span>
              </button>
            );
          })}
        </div>

        <section>
          <div className="mb-3 flex items-center justify-between px-1">
            <Label>Recent conversations</Label>
            <span className="text-xs text-muted-foreground">{threads.length}</span>
          </div>
          {threads.length === 0 ? (
            <p className="panel px-4 py-5 text-sm text-muted-foreground">No conversations yet. Start one above with any model.</p>
          ) : (
            <ul className="panel divide-y divide-border/50 overflow-hidden">
              {threads.map((t) => {
                const m = getStudioModel(t.modelId);
                return (
                  <li key={t.id} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-foreground/5">
                    <ProviderMark provider={m.provider} className="size-4 shrink-0 text-primary" />
                    <Link
                      to="/studio/$threadId"
                      params={{ threadId: t.id }}
                      search={{ q: undefined, agent: t.agentId, model: t.modelId }}
                      className="min-w-0 flex-1 py-0.5"
                    >
                      <p className="truncate text-sm">{t.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {m.shortName} · {new Date(t.updatedAt).toLocaleDateString()}
                      </p>
                    </Link>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-8 shrink-0 rounded-full text-muted-foreground hover:text-destructive"
                      aria-label="Delete chat"
                      onClick={() => {
                        deleteThread(t.id);
                        setThreads(readThreads());
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {images.length > 0 && (
          <section className="mt-6">
            <div className="mb-3 px-1"><Label>Created images</Label></div>
            <div className="grid grid-cols-3 gap-2.5">
              {images.map((image) => (
                <button
                  key={image.id}
                  type="button"
                  className="overflow-hidden rounded-2xl border border-border/60 transition hover:opacity-90"
                  aria-label={`Save image: ${image.prompt}`}
                  onClick={() => saveToPhone(image.url, image.prompt)}
                >
                  <img src={image.url} alt={image.prompt} className="aspect-square w-full object-cover" />
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
      <div hidden={tab !== "agents"} role="tabpanel" aria-label="Agents" className="studio-view"><AgentsStudio /></div>
      <div hidden={tab !== "discover"} role="tabpanel" aria-label="Discover" className="studio-view"><DappBrowser /></div>

      <Button variant="ghost" size="sm" className="mx-auto mt-8 flex text-muted-foreground hover:text-destructive" onClick={() => {
        if (confirm("Delete all Studio chats and images on this device?")) { clearStudio(); setThreads([]); location.reload(); }
      }}><Trash2 /> Clear all Studio data</Button>
      <p className="mt-3 text-center text-xs text-muted-foreground">AI-powered. Chats and images are saved on this device only. Not financial advice.</p>
    </Shell>
  );
}
