import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Eye, RotateCcw, Smartphone, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NftArtwork } from "@/components/nft-artwork";

const REST = { x: -5, y: 7 };
const MAX_X = 14, MAX_Y = 18;
const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
const DUST = Array.from({ length: 16 }, (_, index) => ({ "--dust-x": `${(index * 37 + 9) % 100}%`, "--dust-delay": `${-(index * 1.3) % 11}s`, "--dust-time": `${9 + (index % 5) * 2}s`, "--dust-size": `${1.5 + (index % 3)}px` }) as CSSProperties);
type MotionAccess = { requestPermission?: () => Promise<"granted" | "denied"> };

/** An immersive showcase around the genuine artwork: it lights and tilts the picture, never replaces it. */
export function NftHologram({ images, name, pending, children, onArtwork }: { images: string[]; name: string; pending: boolean; children?: ReactNode; onArtwork?: (src: string | null) => void }) {
  const [holographic, setHolographic] = useState(true);
  const [shown, setShown] = useState<string | null>(null);
  const [canFollow, setCanFollow] = useState(false);
  const [following, setFollowing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const root = useRef<HTMLElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const angle = useRef(REST);
  const target = useRef(REST);
  const frame = useRef<number | null>(null);
  const lastFrame = useRef(0);
  const held = useRef(false);
  const release = () => { held.current = false; setDragging(false); };
  const paint = (x: number, y: number) => {
    // The exact angle is kept for the next frame; only the painted value is rounded, so easing never stalls short of its destination.
    angle.current = { x, y };
    x = Math.round(x * 100) / 100;
    y = Math.round(y * 100) / 100;
    for (const node of [surface.current, root.current]) {
      node?.style.setProperty("--holo-x", `${x}deg`);
      node?.style.setProperty("--holo-y", `${y}deg`);
      node?.style.setProperty("--holo-light", `${50 + y * 2}%`);
      node?.style.setProperty("--holo-glare-x", `${50 + (y / MAX_Y) * 42}%`);
      node?.style.setProperty("--holo-glare-y", `${50 - (x / MAX_X) * 42}%`);
    }
  };
  useEffect(() => () => { if (frame.current !== null) cancelAnimationFrame(frame.current); }, []);
  // Sensor events only choose a destination. One animation frame loop eases toward it, so 20 Hz sensor noise never becomes a 20 Hz picture.
  const aim = (x: number, y: number) => {
    target.current = { x, y };
    if (frame.current !== null) return;
    lastFrame.current = 0;
    const step = (time: number) => {
      const elapsed = lastFrame.current ? Math.min((time - lastFrame.current) / 1000, 0.05) : 1 / 60;
      lastFrame.current = time;
      const ease = 1 - Math.exp(-22 * elapsed);
      const current = angle.current, destination = target.current;
      paint(current.x + (destination.x - current.x) * ease, current.y + (destination.y - current.y) * ease);
      const remaining = Math.abs(destination.x - angle.current.x) + Math.abs(destination.y - angle.current.y);
      if (remaining > 0.004) frame.current = requestAnimationFrame(step);
      else { paint(destination.x, destination.y); frame.current = null; lastFrame.current = 0; }
    };
    frame.current = requestAnimationFrame(step);
  };
  const reset = () => aim(REST.x, REST.y);
  const artwork = (src: string | null) => { setShown(src); onArtwork?.(src); };
  useEffect(() => { setCanFollow(typeof DeviceOrientationEvent !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches === true); }, []);
  // Tilting the phone moves the artwork, measured from how the phone was held when this was switched on.
  useEffect(() => {
    if (!following || !holographic) return;
    let start: { beta: number; gamma: number } | null = null;
    const turn = (event: DeviceOrientationEvent) => {
      if (event.beta == null || event.gamma == null) return;
      start ??= { beta: event.beta, gamma: event.gamma };
      aim(clamp(-(event.beta - start.beta) * 0.6, MAX_X), clamp((event.gamma - start.gamma) * 0.7, MAX_Y));
    };
    window.addEventListener("deviceorientation", turn);
    return () => { window.removeEventListener("deviceorientation", turn); reset(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [following, holographic]);
  const follow = async () => {
    if (following) { setFollowing(false); return; }
    const access = DeviceOrientationEvent as unknown as MotionAccess;
    try { if (access.requestPermission && await access.requestPermission() !== "granted") return; } catch { return; }
    setFollowing(true);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!holographic || (event.pointerType !== "mouse" && event.buttons === 0)) return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = clamp((event.clientX - box.left) / box.width * 2 - 1, 1);
    const y = clamp((event.clientY - box.top) / box.height * 2 - 1, 1);
    aim(-y * MAX_X, x * MAX_Y);
  };
  const key = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!holographic) return;
    const { x, y } = target.current;
    if (event.key === "ArrowLeft") aim(x, Math.max(-MAX_Y, y - 4));
    else if (event.key === "ArrowRight") aim(x, Math.min(MAX_Y, y + 4));
    else if (event.key === "ArrowUp") aim(Math.max(-MAX_X, x - 4), y);
    else if (event.key === "ArrowDown") aim(Math.min(MAX_X, x + 4), y);
    else if (event.key === "Home") reset();
    else return;
    event.preventDefault();
  };
  const rest = { "--holo-x": `${REST.x}deg`, "--holo-y": `${REST.y}deg`, "--holo-light": "64%", "--holo-glare-x": "66%", "--holo-glare-y": "65%" } as CSSProperties;
  return <section ref={root} className="nft-hologram" aria-label="NFT artwork viewer" data-mode={holographic ? "holographic" : "original"} data-dragging={dragging ? "true" : undefined} style={rest}>
    <div className="nft-hologram-toolbar">
      <div className="nft-hologram-modes">
        <Button variant="ghost" size="sm" aria-pressed={!holographic} onClick={() => { setHolographic(!holographic); reset(); }}>{holographic ? <Eye size={14} /> : <Sparkles size={14} />}{holographic ? "View original" : "View hologram"}</Button>
        {holographic && canFollow && <Button variant="ghost" size="sm" aria-pressed={following} onClick={() => { void follow(); }}><Smartphone size={14} />Move with phone</Button>}
      </div>
    </div>
    <div className="nft-hologram-stage" tabIndex={holographic ? 0 : -1} role="group" aria-label="Rotate NFT artwork" aria-describedby="nft-hologram-hint"
      onKeyDown={key} onPointerMove={move} onDragStart={(event) => event.preventDefault()}
      onPointerDown={(event) => { if (holographic && !(event.target instanceof Element && event.target.closest("video"))) { event.currentTarget.setPointerCapture(event.pointerId); held.current = true; setDragging(true); move(event); } }}
      onPointerUp={release} onPointerCancel={release}
      onPointerLeave={(event) => { if (event.pointerType === "mouse" && !held.current) { setDragging(false); if (!following) reset(); } }}>
      <div className="nft-hologram-dust" aria-hidden="true">{DUST.map((style, index) => <i key={index} style={style} />)}</div>
      <div className="nft-hologram-enter"><div className="nft-hologram-beam" aria-hidden="true" /><div className="nft-hologram-plinth" aria-hidden="true" /><div className="nft-hologram-float">
        <div ref={surface} className="nft-hologram-card" style={rest}>
          <NftArtwork images={images} name={name} pending={pending} fit="contain" priority onShown={artwork} />
          <div className="nft-hologram-foil" aria-hidden="true" />
          <div className="nft-hologram-glare" aria-hidden="true" />
          <div className="nft-hologram-sweep" aria-hidden="true" />
          <div className="nft-hologram-rim" aria-hidden="true" />
        </div>
        <div className="nft-hologram-reflection" aria-hidden="true">{shown && <img src={shown} alt="" referrerPolicy="no-referrer" decoding="async" />}</div>
      </div></div>
    </div>
    <div className="nft-hologram-caption">{children}</div>
    <div className="nft-hologram-footer"><p id="nft-hologram-hint">{holographic ? (following ? "Tilt your phone · Drag anytime" : "Drag to tilt · Arrow keys to explore") : "The artwork, without lighting effects"}</p>
      {holographic && <Button variant="ghost" size="icon" aria-label="Reset viewing angle" onClick={() => { setFollowing(false); reset(); }}><RotateCcw size={14} /></Button>}
    </div>
  </section>;
}
