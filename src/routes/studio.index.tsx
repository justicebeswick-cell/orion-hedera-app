import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { FileUIPart } from "ai";
import { Trash2, ArrowUp, Wallet, Send, FileText, Compass, Plus, Camera, ImagePlus, Palette, X, Gem, LayoutGrid, MessageCircle, ChevronRight } from "lucide-react";
import { Shell, AurionLogo } from "@/components/aurion";
import { Button } from "@/components/ui/button";
import { clearStudio, deleteThread, readThreads, readImages, type SavedImage, type Thread } from "@/lib/studio-threads";
import { containsWalletSecret, partsContainWalletSecret, SECRET_WARNING } from "@/lib/studio-secrets";
import { MAX_FILE_BYTES, STUDIO_FILE_ACCEPT, prepareFilesAsync, kindOf } from "@/lib/studio-files";
import { setPendingAttachments } from "@/lib/studio-pending";
import { getSavedStudioModel, getStudioModel, saveStudioModel, type StudioModelId } from "@/lib/studio-models";
import { ProviderMark, StudioModelPicker } from "@/components/studio-model-picker";
import { saveToPhone } from "@/components/generation-canvas";
import { DappBrowser } from "@/components/dapp-browser";

const StudioNfts = lazy(() => import("@/components/studio-nfts").then((m) => ({ default: m.StudioNfts })));

export const Route = createFileRoute("/studio/")({
  head: () => ({
    meta: [
      { title: "Studio — Orion" },
      { name: "description", content: "Collect, trade and mint Hedera NFTs, connect apps, and ask Orion's assistant." },
      { property: "og:title", content: "Orion Studio" },
      { property: "og:description", content: "Your Hedera NFT collection, market, minter, app connections and assistant in one place." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Studio,
});

type Tab = "nfts" | "apps" | "chat";
const TABS: { key: Tab; label: string; icon: typeof Gem }[] = [
  { key: "nfts", label: "NFTs", icon: Gem },
  { key: "apps", label: "DAPPS", icon: LayoutGrid },
  { key: "chat", label: "Assistant", icon: MessageCircle },
];

const starters = [
  { text: "What's in my wallet right now?", title: "Wallet snapshot", icon: Wallet },
  { text: "Create a sleek twilight mountain landscape reflected in calm glass water", title: "Create an image", icon: Palette },
  { text: "Explain how quantum computing works in simple terms", title: "Explain anything", icon: Compass },
  { text: "Send 5 HBAR to one of my contacts", title: "Draft HBAR send", icon: Send },
];

function Studio() {
  const nav = useNavigate();
  const [tab, setTab] = useState<Tab>("nfts");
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
    if (partsContainWalletSecret([...parts, { type: "text", text: q ?? "" }])) { setAttachErr(SECRET_WARNING); return; }
    const threadId = crypto.randomUUID();
    if (files?.length) setPendingAttachments(threadId, files);
    nav({
      to: "/studio/$threadId",
      params: { threadId },
      search: { q: q || (files?.length ? "Analyze this image." : undefined), model: modelId },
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

  return (
    <Shell title="Studio" className="studio-screen">
      <div className="studio-nav" role="tablist" aria-label="Studio views">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} className="studio-nav-tab" onClick={() => setTab(key)}>
            <Icon size={17} aria-hidden="true" />{label}
          </button>
        ))}
      </div>

      <div hidden={tab !== "nfts"} role="tabpanel" aria-label="NFTs" className="studio-view">
        <Suspense fallback={<div className="h-40 animate-pulse rounded-2xl bg-secondary" />}><StudioNfts /></Suspense>
      </div>

      <div hidden={tab !== "apps"} role="tabpanel" aria-label="DAPPS" className="studio-view"><DappBrowser /></div>

      <div hidden={tab !== "chat"} role="tabpanel" aria-label="Assistant" className="studio-view studio-assistant-view">
        <div className="studio-assistant">
          <div className="studio-assistant-head">
            <AurionLogo className="size-10 shrink-0" sizes="40px" />
            <div className="min-w-0">
              <h2>Ask Orion</h2>
              <p>{activeModel.tagline}</p>
            </div>
            <StudioModelPicker value={modelId} onChange={chooseModel} compact />
          </div>

          <form
            className="studio-composer-shell px-4 pb-3 pt-3.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (prompt.trim() || attached.length) start(prompt.trim(), attached);
            }}
          >
            <input ref={cameraInput} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onPickFiles(e.target.files)} />
            <input ref={fileInput} type="file" accept={STUDIO_FILE_ACCEPT} multiple className="hidden" onChange={(e) => onPickFiles(e.target.files)} />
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
              rows={2}
              className="min-h-[64px] max-h-48 w-full resize-none border-0 bg-transparent text-base leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/75"
              placeholder="Ask anything, or add a photo to edit…"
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
                <Button variant="ghost" size="icon" type="button" aria-label="Take a photo" title="Take a photo" onClick={() => cameraInput.current?.click()} className="rounded-full text-muted-foreground">
                  <Camera className="size-5" />
                </Button>
                <Button variant="ghost" size="icon" type="button" aria-label="Attach photo or file" title="Attach photo or file" onClick={() => fileInput.current?.click()} className="rounded-full text-muted-foreground">
                  <ImagePlus className="size-5" />
                </Button>
                <Button variant="ghost" size="icon" type="button" aria-label="New chat" title="New chat" onClick={() => start()} className="rounded-full text-muted-foreground">
                  <Plus className="size-5" />
                </Button>
              </div>
              <Button size="icon" type="submit" aria-label="Start conversation" title="Start conversation" disabled={!prompt.trim() && !attached.length} className="rounded-full">
                <ArrowUp className="size-5" />
              </Button>
            </div>
          </form>

          <div className="studio-starters grid grid-cols-2 gap-2.5">
            {starters.map((s) => {
              const Icon = s.icon;
              return (
                <Button variant="ghost" key={s.text} type="button" onClick={() => start(s.text)} className="studio-chip flex h-auto min-w-0 items-center justify-start gap-2.5 px-3.5 py-3 text-left">
                  <Icon className="size-4 shrink-0 text-primary" />
                  <span className="min-w-0 whitespace-normal text-xs font-medium text-foreground">{s.title}</span>
                </Button>
              );
            })}
          </div>

          <div className="studio-saved-grid">
          {threads.length > 0 && (
            <section>
              <div className="studio-section-title"><h3>Recent chats</h3><span className="tnum">{threads.length}</span></div>
              <ul className="studio-threads">
                {threads.map((t) => {
                  const m = getStudioModel(t.modelId);
                  return (
                    <li key={t.id}>
                      <Link to="/studio/$threadId" params={{ threadId: t.id }} search={{ q: undefined, model: t.modelId }} className="studio-thread">
                        <span className="studio-thread-mark"><ProviderMark provider={m.provider} className="size-4" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-foreground">{t.title}</span>
                          <span className="block text-[11px] text-muted-foreground">{m.shortName} · {new Date(t.updatedAt).toLocaleDateString()}</span>
                        </span>
                        <ChevronRight size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                      </Link>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-9 shrink-0 rounded-full text-muted-foreground hover:text-destructive"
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
            <section>
              <div className="studio-section-title"><h3>Created images</h3><span className="tnum">{images.length}</span></div>
              <div className="studio-saved-images">
                {images.map((image) => (
                  <button
                    key={image.id}
                    type="button"
                    className="overflow-hidden rounded-2xl border border-border/50 transition hover:opacity-90"
                    aria-label={`Save image: ${image.prompt}`}
                    onClick={() => saveToPhone(image.url, image.prompt)}
                  >
                    <img src={image.url} alt={image.prompt} loading="lazy" className="aspect-square w-full object-cover" />
                  </button>
                ))}
              </div>
            </section>
          )}

          </div>
          {(threads.length > 0 || images.length > 0) && (
            <Button
              variant="ghost"
              size="sm"
              className="mx-auto flex text-xs text-muted-foreground hover:text-destructive"
              onClick={() => {
                if (confirm("Delete all Studio chats and images on this device?")) {
                  clearStudio();
                  setThreads([]);
                  location.reload();
                }
              }}
            >
              <Trash2 className="size-3.5" /> Clear chat history
            </Button>
          )}
          <p className="text-center text-[11px] text-muted-foreground/75">Chats and images stay on this device only. Not financial advice.</p>
        </div>
      </div>
    </Shell>
  );
}
