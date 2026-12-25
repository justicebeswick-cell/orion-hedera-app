import { useEffect, useRef, useState } from "react";
import { HederaMark } from "@/components/hbar";
import { OrionName } from "@/components/orion-name";
import logo from "@/assets/orion-logo-v72.png.asset.json";
import animation from "@/assets/orion-splash-v72.mp4.asset.json";
import { runLaunchTimeline } from "@/lib/launch";
import { LAUNCH_PLAYBACK_RATE, LAUNCH_VISIBLE_HOLD_MS } from "@/lib/launch-timing";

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
    // The SSR poster is already visible before React starts: count that time too.
    const firstPaint = generation === 0 ? performance.getEntriesByType?.("paint").find((entry) => entry.name === "first-contentful-paint")?.startTime : undefined;
    const initialElapsed = firstPaint === undefined ? 0 : Math.max(0, now - firstPaint);
    const stopTimeline = runLaunchTimeline(() => setLeaving(true), () => setVisible(false), prefersReduced, Math.max(0, LAUNCH_VISIBLE_HOLD_MS - initialElapsed));
    let started = false;
    let elapsed = initialElapsed;
    let previous = now;
    let wasVisible = document.visibilityState !== "hidden";
    const updateClock = () => {
      const now = performance.now();
      if (wasVisible) elapsed += now - previous;
      previous = now;
      wasVisible = document.visibilityState !== "hidden";
    };
    const syncVisibility = () => {
      updateClock();
      if (!media || prefersReduced) return;
      if (document.visibilityState === "hidden") media.pause();
      else if (started) void media.play().catch(() => {});
    };
    const start = () => {
      if (started || prefersReduced || !media) return;
      updateClock();
      const remaining = LAUNCH_VISIBLE_HOLD_MS - elapsed;
      if (remaining < 600) return;
      started = true;
      // Loading uses the same opening budget, never an extra blank-screen delay.
      media.playbackRate = LAUNCH_PLAYBACK_RATE * LAUNCH_VISIBLE_HOLD_MS / remaining;
      syncVisibility();
    };
    document.addEventListener("visibilitychange", syncVisibility);
    media?.addEventListener("canplay", start, { once: true });
    if (media && media.readyState >= 3) start();
    return () => {
      stopTimeline();
      media?.pause(); media?.removeEventListener("canplay", start);
      document.removeEventListener("visibilitychange", syncVisibility);
    };
  }, [generation]);
  if (!visible) return null;
  return (
    <div className={`launch-screen launch-original launch-ready ${leaving ? "launch-leaving" : ""}`} role="status" aria-label="Opening Orion">
      <div key={generation} className="launch-brand">
        <div className="launch-media-frame">
          {!reduced && <video ref={video} className="launch-original-media" src={animation.url} poster={logo.url} muted playsInline preload="auto" width={448} height={448} aria-label="Orion logo animation" onPlaying={() => setPlaying(true)} />}
          {(reduced || !playing) && <img className="launch-original-media launch-poster" src={logo.url} alt="Orion logo" width={428} height={428} fetchPriority="high" />}
        </div>
        <div className="launch-wordmark">
          <div className="launch-name"><OrionName className="mx-auto w-44" /></div>
          <p className="launch-tag flex items-center justify-center gap-2 text-muted-foreground"><HederaMark size={13} /> Powered by Hedera</p>
        </div>
      </div>
    </div>
  );
}
