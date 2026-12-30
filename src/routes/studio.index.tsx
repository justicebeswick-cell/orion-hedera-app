import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useContext, useEffect, useRef, useState } from "react";
import type { FileUIPart } from "ai";
import { Trash2, ArrowUp, Wallet, Send, FileText, Compass, Plus, Camera, ImagePlus, Sparkles, X } from "lucide-react";
import { Shell, ShellEmbed, AurionLogo } from "@/components/aurion";
import { Button } from "@/components/ui/button";
import { clearStudio, deleteThread, readThreads, readImages, type SavedImage, type Thread } from "@/lib/studio-threads";
import { containsWalletSecret, partsContainWalletSecret, SECRET_WARNING } from "@/lib/studio-secrets";
import { MAX_FILE_BYTES, STUDIO_FILE_ACCEPT, prepareFilesAsync, kindOf } from "@/lib/studio-files";
import { setPendingAttachments } from "@/lib/studio-pending";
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

const StudioNfts = lazy(() => import("@/components/studio-nfts").then((m) => ({ default: m.StudioNfts })));

export const Route = createFileRoute("/studio/")({
  head: () => ({
    meta: [
      { title: "Studio — Orion" },
      { name: "description", content: "Chat with Orion's assistant, hold and mint NFTs, follow the Hedera NFT market and connect apps." },
      { property: "og:title", content: "Orion Studio" },
      { property: "og:description", content: "Your Hedera assistant, NFT collection, minter and app connections in one place." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Studio,
});

const starters = [
  { text: "What's in my wallet right now?", title: "Wallet snapshot", icon: Wallet },
  { text: "Create a sleek twilight mountain landscape reflected in calm glass water", title: "Create an image", icon: Sparkles },
  { text: "Explain how quantum computing works in simple terms", title: "Explain anything", icon: Compass },
  { text: "Send 5 HBAR to one of my contacts", title: "Draft HBAR send", icon: Send },
];

function Studio() {
  const nav = useNavigate();
  const [tab, setTab] = useState<"chat" | "agents" | "nfts" | "discover">("chat");
  const [nftsOpened, setNftsOpened] = useState(false);
  const [threads, setThreads] = useState<Thread[]>(() => readThreads());
  const [images, setImages] = useState<SavedImage[]>(() => readImages());
  const [prompt, setPrompt] = useState("");
  const [attached, setAttached] = useState<FileUIPart[]>([]);
  const [attachErr, setAttachErr] = useState("");
  const fileInput = useRef<HTMLInputElement | null>(null);
  const cameraInput = useRef<HTMLInputElement | null>(null);
  const [modelId, setModelId] = useState<StudioModelId>(() => getSavedStudioModel());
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
  const start = async (q?: string, files?: FileUIPart[]) => {
    const { parts } = await prepareFilesAsync(files ?? []);
    if (containsWalletSecret(q ?? "") || partsContainWalletSecret(parts)) { setAttachErr(SECRET_WARNING); return; }
    const threadId = crypto.randomUUID();
    if (files?.length) setPendingAttachments(threadId, files);
    nav({
      to: "/studio/$threadId",
      params: { threadId },
      search: { q: q || (files?.length ? "Analyze this image." : undefined), agent: undefined, model: modelId },
    });
  };

  const onPickFiles = (list: FileList | null) => {
    if (!list?.length) return;
    setAttachErr("");
    Array.from(list).forEach((file) => {
      if (!kindOf({ mediaType: file.type, filename: file.name })) { setAttachErr("PDFs and unsupported files cannot be attached. Choose an image or text file."); return; }
      if (file.size > MAX_FILE_BYTES) {
        setAttachErr(`${file.name} is over 20 MB.`);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== "string") return;
        setAttached((prev) => [
          ...prev,
          { type: "file", mediaType: file.type || "application/octet-stream", filename: file.name, url: reader.result as string },
        ]);
      };
      reader.readAsDataURL(file);
    });
    if (fileInput.current) fileInput.current.value = "";
    if (cameraInput.current) cameraInput.current.value = "";
  };

  const embedded = useContext(ShellEmbed);
  return (
    <Shell title="Studio" className="studio-screen">
      {embedded ? (
        <div className="mb-4 flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-muted-foreground">Studio</span>
          <StudioModelPicker value={modelId} onChange={chooseModel} compact />
        </div>
      ) : (
        <div className="studio-heading mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 pt-1">
          <h1 className="text-2xl font-light tracking-tight">Studio</h1>
          <StudioModelPicker value={modelId} onChange={chooseModel} />
        </div>
      )}
      <div className={`studio-segment grid grid-cols-4 ${embedded ? "mb-5" : "mb-7"}`} role="tablist" aria-label="Studio views">
        <Button variant="ghost" type="button" role="tab" aria-selected={tab === "chat"} className="studio-segment-btn h-9 text-xs font-medium" onClick={() => setTab("chat")}>
          Chat
        </Button>
        <Button variant="ghost" type="button" role="tab" aria-selected={tab === "agents"} className="studio-segment-btn h-9 text-xs font-medium" onClick={() => setTab("agents")}>
          Agents
        </Button>
        <Button variant="ghost" type="button" role="tab" aria-selected={tab === "nfts"} className="studio-segment-btn h-9 text-xs font-medium" onClick={() => { setNftsOpened(true); setTab("nfts"); }}>
          NFTs
        </Button>
        <Button variant="ghost" type="button" role="tab" aria-selected={tab === "discover"} className="studio-segment-btn h-9 text-xs font-medium" onClick={() => setTab("discover")}>
          Discover
        </Button>
      </div>

      <div hidden={tab !== "chat"} role="tabpanel" aria-label="Chat" className="studio-view">
        
        <div className="studio-greeting mb-6 flex flex-col items-center pt-2 text-center">
          <AurionLogo className="mb-3 size-12" sizes="48px" />
          <h2 className="text-2xl font-light tracking-tight text-foreground">What can I help with?</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {activeModel.name} · {activeModel.tagline}
          </p>
        </div>

        <form
          className="studio-composer-shell mb-5 px-4 pb-3 pt-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (prompt.trim() || attached.length) start(prompt.trim(), attached);
          }}
        >
          <input
            ref={cameraInput}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => onPickFiles(e.target.files)}
          />
          <input
            ref={fileInput}
            type="file"
            accept={STUDIO_FILE_ACCEPT}
            multiple
            className="hidden"
            onChange={(e) => onPickFiles(e.target.files)}
          />
          {attached.length > 0 && (
            <div className="mb-2.5 flex flex-wrap gap-2">
              {attached.map((f, idx) => (
                <span key={`${f.filename}-${idx}`} className="relative inline-flex items-center gap-1.5 rounded-xl bg-foreground/8 p-1 pr-2 text-xs">
                  {f.mediaType?.startsWith("image/") ? (
                    <img src={f.url} alt={f.filename ?? "Attachment"} className="size-10 rounded-lg object-cover" />
                  ) : (
                    <FileText className="ml-1 size-4 shrink-0" />
                  )}
                  <span className="max-w-[7rem] truncate">{f.filename}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${f.filename}`}
                    onClick={() => setAttached((prev) => prev.filter((_, i) => i !== idx))}
                    className="ml-0.5 rounded-full p-0.5 text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
          <textarea
            aria-label="Message to Orion"
            rows={3}
            className="min-h-[88px] max-h-48 w-full resize-none border-0 bg-transparent text-base leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/75"
            placeholder={`Ask ${activeModel.shortName} anything, or snap a photo to edit…`}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && (prompt.trim() || attached.length)) {
                e.preventDefault();
                start(prompt.trim(), attached);
              }
            }}
          />
          {attachErr && <p role="alert" className="mb-1 text-xs text-destructive">{attachErr}</p>}
          <div className="studio-composer-toolbar mt-1.5 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1">
              <Button variant="ghost" size="icon"
                type="button"
                aria-label="Take a photo"
                title="Take a photo"
                onClick={() => cameraInput.current?.click()}
                className="rounded-full text-muted-foreground"
              >
                <Camera className="size-5" />
              </Button>
              <Button variant="ghost" size="icon"
                type="button"
                aria-label="Attach photo or file"
                title="Attach photo or file"
                onClick={() => fileInput.current?.click()}
                className="rounded-full text-muted-foreground"
              >
                <ImagePlus className="size-5" />
              </Button>
              <Button variant="ghost" size="icon"
                type="button"
                aria-label="New chat"
                title="New chat"
                onClick={() => start()}
                className="rounded-full text-muted-foreground"
              >
                <Plus className="size-5" />
              </Button>
            </div>
            <Button size="icon"
              type="submit"
              aria-label="Start conversation"
              title="Start conversation"
              disabled={!prompt.trim() && !attached.length}
              className="rounded-full"
            >
              <ArrowUp className="size-5" />
            </Button>
          </div>
        </form>

        <div className="studio-starters mb-8 grid grid-cols-2 gap-2.5">
          {starters.map((s) => {
            const Icon = s.icon;
            return (
              <Button variant="ghost"
                key={s.text}
                type="button"
                onClick={() => start(s.text)}
                className="studio-chip flex h-auto min-w-0 items-center justify-start gap-2.5 px-3.5 py-3 text-left"
              >
                <Icon className="size-4 shrink-0 text-primary" />
                <span className="min-w-0 whitespace-normal text-xs font-medium text-foreground">{s.title}</span>
              </Button>
            );
          })}
        </div>

        {threads.length > 0 && (
          <section className="mb-6">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground">Recent</span>
              <span className="text-[11px] text-muted-foreground">{threads.length}</span>
            </div>
            <ul className="divide-y divide-border/40">
              {threads.map((t) => {
                const m = getStudioModel(t.modelId);
                return (
                  <li key={t.id} className="flex items-center gap-3 py-3 transition-colors">
                    <ProviderMark provider={m.provider} className="size-3.5 shrink-0 text-muted-foreground" />
                    <Link
                      to="/studio/$threadId"
                      params={{ threadId: t.id }}
                      search={{ q: undefined, agent: t.agentId, model: t.modelId }}
                      className="min-w-0 flex-1"
                    >
                      <p className="truncate text-sm text-foreground">{t.title}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {m.shortName} · {new Date(t.updatedAt).toLocaleDateString()}
                      </p>
                    </Link>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7 shrink-0 rounded-full text-muted-foreground hover:text-destructive"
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
          </section>
        )}

        {images.length > 0 && (
          <section className="mt-4">
            <div className="mb-2.5 px-1">
              <span className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground">Created images</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {images.map((image) => (
                <button
                  key={image.id}
                  type="button"
                  className="overflow-hidden rounded-2xl border border-border/50 transition hover:opacity-90"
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
      <div hidden={tab !== "nfts"} role="tabpanel" aria-label="NFTs" className="studio-view">
        {nftsOpened && <Suspense fallback={<div className="h-40 animate-pulse rounded-2xl bg-secondary" />}><StudioNfts /></Suspense>}
      </div>
      <div hidden={tab !== "discover"} role="tabpanel" aria-label="Discover" className="studio-view"><DappBrowser /></div>

      {(threads.length > 0 || images.length > 0) && (
        <Button
          variant="ghost"
          size="sm"
          className="mx-auto mt-6 flex text-xs text-muted-foreground hover:text-destructive"
          onClick={() => {
            if (confirm("Delete all Studio chats and images on this device?")) {
              clearStudio();
              setThreads([]);
              location.reload();
            }
          }}
        >
          <Trash2 className="size-3.5" /> Clear Studio history
        </Button>
      )}
      <p className="mt-4 text-center text-[11px] text-muted-foreground/75">
        Chats and images stay on this device only. Not financial advice.
      </p>
    </Shell>
  );
}
