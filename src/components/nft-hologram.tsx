import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { Layers3, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NftArtwork } from "@/components/nft-artwork";

/** A dimensional display case, not a generated replacement for the NFT. */
export function NftHologram({ images, name, pending }: { images: string[]; name: string; pending: boolean }) {
  const [holographic, setHolographic] = useState(true);
  const surface = useRef<HTMLDivElement>(null);
  const angle = useRef({ x: -5, y: 7 });
  const paint = (x: number, y: number) => {
    x = Math.round(x * 100) / 100;
    y = Math.round(y * 100) / 100;
    angle.current = { x, y };
    surface.current?.style.setProperty("--holo-x", `${x}deg`);
    surface.current?.style.setProperty("--holo-y", `${y}deg`);
    surface.current?.style.setProperty("--holo-light", `${50 + y * 2}%`);
  };
  const reset = () => paint(-5, 7);
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!holographic || (event.pointerType !== "mouse" && event.buttons === 0)) return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = Math.max(-1, Math.min(1, (event.clientX - box.left) / box.width * 2 - 1));
    const y = Math.max(-1, Math.min(1, (event.clientY - box.top) / box.height * 2 - 1));
    paint(-y * 12, x * 16);
  };
  const key = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!holographic) return;
    const { x, y } = angle.current;
    if (event.key === "ArrowLeft") paint(x, Math.max(-16, y - 4));
    else if (event.key === "ArrowRight") paint(x, Math.min(16, y + 4));
    else if (event.key === "ArrowUp") paint(Math.max(-12, x - 4), y);
    else if (event.key === "ArrowDown") paint(Math.min(12, x + 4), y);
    else if (event.key === "Home") reset();
    else return;
    event.preventDefault();
  };
  return <section className="nft-hologram" aria-label="NFT artwork viewer" data-mode={holographic ? "holographic" : "original"}>
    <div className="nft-hologram-toolbar">
      <span><Layers3 size={14} />{holographic ? "Holographic view" : "Original artwork"}</span>
      <Button variant="ghost" size="sm" aria-pressed={!holographic} onClick={() => { setHolographic(!holographic); reset(); }}>{holographic ? "View original" : "View hologram"}</Button>
    </div>
    <div className="nft-hologram-stage" tabIndex={holographic ? 0 : -1} role="group" aria-label="Rotate NFT artwork" aria-describedby="nft-hologram-hint"
      onKeyDown={key} onPointerMove={move} onPointerDown={(event) => { if (holographic && !(event.target instanceof Element && event.target.closest("video"))) { event.currentTarget.setPointerCapture(event.pointerId); move(event); } }}
      onPointerLeave={(event) => { if (event.pointerType === "mouse") reset(); }}>
      <div ref={surface} className="nft-hologram-card" style={{ "--holo-x": "-5deg", "--holo-y": "7deg", "--holo-light": "64%" } as CSSProperties}>
        <NftArtwork images={images} name={name} pending={pending} fit="contain" priority />
        <div className="nft-hologram-foil" aria-hidden="true" />
        <div className="nft-hologram-rim" aria-hidden="true" />
      </div>
      <div className="nft-hologram-plinth" aria-hidden="true" />
    </div>
    <div className="nft-hologram-footer"><p id="nft-hologram-hint">{holographic ? "Drag to tilt · Arrow keys to explore" : "The artwork, without lighting effects"}</p>
      {holographic && <Button variant="ghost" size="icon" aria-label="Reset viewing angle" onClick={reset}><RotateCcw size={14} /></Button>}
    </div>
  </section>;
}