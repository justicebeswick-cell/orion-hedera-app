import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { unwrapNftImage } from "@/lib/nft-media";
import { ImageIcon } from "lucide-react";
import { getCollectionNfts, getNftMetadata, NftMediaBusy, type Nft } from "@/lib/nfts";

const HOUR = 3_600_000;

const ROUNDS = 4;
const STALL = 12_000;
const VIDEO = /\.(mp4|m4v|mov|webm)$/i;
const isVideo = (src: string) => { try { return VIDEO.test(new URL(src).pathname); } catch { return false; } };

/** NFT picture that fades in, shimmers while it loads, moves to the next host when one fails and asks again when all are slow. */
export function NftArtwork({ images, name, pending = false, fit = "cover", className = "", priority = false, onShown }: { images: string[]; name: string; pending?: boolean; fit?: "cover" | "contain"; className?: string; priority?: boolean; onShown?: (src: string | null) => void }) {
  const key = images.join("|");
  const [unwrapped, setUnwrapped] = useState<{ source: string; url: string } | null>(null);
  useEffect(() => () => { if (unwrapped) URL.revokeObjectURL(unwrapped.url); }, [unwrapped]);
  const [step, setStep] = useState({ key, index: 0, loaded: false, waiting: false });
  const current = step.key === key ? step : { key, index: 0, loaded: false, waiting: false };
  const round = Math.floor(current.index / Math.max(images.length, 1));
  const base = images.length && round < ROUNDS ? images[current.index % images.length] : undefined;
  const src = base && round > 0 ? `${base}${base.includes("?") ? "&" : "?"}retry=${round}` : base;
  useEffect(() => {
    if (!current.waiting) return;
    const timer = setTimeout(() => setStep((now) => (now.key === key ? { ...now, waiting: false } : now)), 2500 * round);
    return () => clearTimeout(timer);
  }, [current.waiting, key, round]);
  // Some artwork is a short film: when no host can show it as an image, the next try opens it as a video, then as an image again.
  const film = !!base && (isVideo(base) || round % 2 === 1);
  const failed = () => {
    const next = current.index + 1;
    // A new round starts only after a pause, so slow hosts get time to find the file.
    setStep({ key, index: next, loaded: false, waiting: images.length > 0 && next % images.length === 0 && next / images.length < ROUNDS });
  };
  const recover = async () => {
    if (!src || unwrapped?.source === src || !new URL(src).hostname.endsWith("arweave.net")) { failed(); return; }
    try {
      const response = await fetch(src, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(10000) });
      if (!response.ok || Number(response.headers.get("content-length")) > 20_000_000) { failed(); return; }
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength > 20_000_000) { failed(); return; }
      const image = unwrapNftImage(new Uint8Array(buffer));
      if (!image) { failed(); return; }
      const url = URL.createObjectURL(new Blob([image.bytes.slice().buffer], { type: image.type }));
      setUnwrapped({ source: src, url });
    } catch { failed(); }
  };
  // A host that never answers gives no error, so a picture still loading after a while moves on to the next host.
  // Pictures further down the page start loading only when scrolled near, so the wait counts from when they come into view.
  const frame = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const node = frame.current;
    if (!node || typeof IntersectionObserver === "undefined") { setInView(true); return; }
    const watch = new IntersectionObserver((entries) => setInView(entries.some((entry) => entry.isIntersecting)));
    watch.observe(node);
    return () => watch.disconnect();
  }, []);
  const stalled = inView && !!src && !current.loaded && !current.waiting && unwrapped?.source !== src;
  useEffect(() => {
    if (!stalled) return;
    const timer = setTimeout(() => setStep((now) => (now.key === key && now.index === current.index && !now.loaded ? { key, index: now.index + 1, loaded: false, waiting: false } : now)), STALL);
    return () => clearTimeout(timer);
  }, [stalled, key, current.index]);
  const busy = pending || current.waiting || (!!src && !current.loaded);
  return <div ref={frame} className={`nft-art ${className}`} data-fit={fit} data-busy={busy ? "true" : undefined}>
    {src && !current.waiting && film ? <video key={src} src={`${src}#t=0.1`} aria-label={name} muted playsInline preload="metadata" controls={fit === "contain"} data-loaded={current.loaded ? "true" : undefined}
      onLoadedMetadata={() => setStep({ ...current, loaded: true })} onError={failed} />
      : src && !current.waiting ? <img key={unwrapped?.source === src ? unwrapped.url : src} src={unwrapped?.source === src ? unwrapped.url : src} alt={name} loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"} decoding="async" referrerPolicy="no-referrer" data-loaded={current.loaded ? "true" : undefined}
      onLoad={(event) => { setStep({ ...current, loaded: true }); onShown?.(event.currentTarget.src); }} onError={() => { onShown?.(null); void recover(); }} />
      : !busy && <ImageIcon className="nft-art-empty" aria-hidden="true" />}
  </div>;
}

const busyRetry = { retry: (count: number, error: Error) => error instanceof NftMediaBusy && count < 4, retryDelay: (count: number) => 1500 * 2 ** count };

export const nftMetaQuery = (nft: Nft) => ({ queryKey: ["nft-meta", nft.token_id, nft.serial_number, nft.metadata], queryFn: () => getNftMetadata(nft), staleTime: HOUR, ...busyRetry });

/** A collection's picture: the artwork of its first NFT, read from Hedera itself. */
export function CollectionCover({ token, name, className }: { token: string; name: string; className?: string }) {
  const cover = useQuery({ queryKey: ["nft-collection-cover", token], staleTime: HOUR, ...busyRetry, queryFn: async () => {
    const first = (await getCollectionNfts(token, undefined, 1)).nfts[0];
    return first ? getNftMetadata(first) : null;
  } });
  return <NftArtwork images={cover.data?.images ?? []} name={name} pending={cover.isPending} {...(className ? { className } : {})} />;
}
