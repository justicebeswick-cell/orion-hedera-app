import { useEffect, useRef, useState } from "react";
import { HederaMark } from "@/components/hbar";
import { LaunchWordmark } from "@/components/launch-wordmark";
import { hideNativeSplash, runLaunchTimeline } from "@/lib/launch";
import { LAUNCH_POSTER_SRC, LAUNCH_STILL_SRC, LAUNCH_VIDEO_SRC, LAUNCH_VIDEO_WEBM_SRC, LAUNCH_VISIBLE_HOLD_MS } from "@/lib/launch-timing";

export function LaunchScreen() {
  const video = useRef<HTMLVideoElement>(null);
  const [visible, setVisible] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    const restore = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      document.documentElement.classList.remove("launch-complete");
      setVisible(true); setLeaving(false); setPlaying(false); setGeneration((value) => value + 1);
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);
  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setReduced(prefersReduced);
    const media = video.current;
    const now = performance.now();
    // The first web frame is already black: count that time inside the 3.2s opening.
    const firstPaint = generation === 0 ? performance.getEntriesByType?.("paint").find((entry) => entry.name === "first-contentful-paint")?.startTime : undefined;
    const initialElapsed = firstPaint === undefined ? 0 : Math.max(0, now - firstPaint);
    const stopTimeline = runLaunchTimeline(() => setLeaving(true), () => setVisible(false), prefersReduced, Math.max(0, LAUNCH_VISIBLE_HOLD_MS - initialElapsed));
    // Keep the installed splash through one painted web frame, then crossfade to the matching poster.
    let nativeFrame = 0;
    const frame = requestAnimationFrame(() => {
      nativeFrame = requestAnimationFrame(() => { void hideNativeSplash(); });
    });
    let started = false;
    let pending = false;
    let disposed = false;
    const start = () => {
      if (disposed || pending || prefersReduced || !media || document.visibilityState === "hidden") return;
      if (started && !media.paused) { setPlaying(true); return; }
      media.muted = true;
      media.defaultMuted = true;
      media.playsInline = true;
      media.playbackRate = 1;
      pending = true;
      void media.play().then(() => {
        if (!disposed) { started = true; setPlaying(true); }
      }).catch(() => {
        // A later readiness, visibility or user-interaction event can retry.
      }).finally(() => { pending = false; });
    };
    const syncVisibility = () => {
      if (!media || prefersReduced) return;
      if (document.visibilityState === "hidden") media.pause();
      else start();
    };
    document.addEventListener("visibilitychange", syncVisibility);
    document.addEventListener("pointerdown", start);
    media?.addEventListener("loadeddata", start);
    media?.addEventListener("canplay", start);
    start();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(nativeFrame);
      stopTimeline();
      media?.pause();
      media?.removeEventListener("loadeddata", start);
      media?.removeEventListener("canplay", start);
      document.removeEventListener("visibilitychange", syncVisibility);
      document.removeEventListener("pointerdown", start);
    };
  }, [generation]);
  if (!visible) return null;
  return (
    <div className={`launch-screen launch-ignition launch-ready ${leaving ? "launch-leaving" : ""} ${reduced ? "launch-reduced" : ""}`} role="status" aria-label="Opening Orion">
      <div key={generation} className="launch-brand">
        <div className="launch-logo-stage">
          <div className="launch-media-frame" data-playing={playing && !reduced} data-reduced={reduced}>
            {!reduced && (
              <video ref={video} className="launch-original-media" poster={LAUNCH_POSTER_SRC} autoPlay muted playsInline preload="auto" width={1280} height={1280} aria-label="Orion logo animation" onPlaying={() => setPlaying(true)}>
                <source src={LAUNCH_VIDEO_SRC} type="video/mp4" />
                <source src={LAUNCH_VIDEO_WEBM_SRC} type="video/webm" />
              </video>
            )}
            <img className="launch-original-media launch-poster" src={reduced ? LAUNCH_STILL_SRC : LAUNCH_POSTER_SRC} alt="Orion logo" aria-hidden={!reduced && playing} width={1280} height={1280} fetchPriority="high" />
          </div>
        </div>
        <div className="launch-wordmark">
          <div className="launch-name"><LaunchWordmark /></div>
          <p className="launch-tag"><span className="launch-tag-rule" aria-hidden="true" /><span className="launch-tag-row"><span className="launch-tag-mark"><HederaMark size={18} /></span><span className="launch-tag-text">Powered by <strong>Hedera</strong></span></span></p>
        </div>
      </div>
    </div>
  );
}
