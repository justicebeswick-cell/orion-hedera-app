import { useEffect, useRef, useState } from "react";
import { HederaMark } from "@/components/hbar";
import { OrionName } from "@/components/orion-name";
import logo from "@/assets/orion-logo-v72.png.asset.json";
import animation from "@/assets/orion-splash-v72.mp4.asset.json";
import { prepareLaunchAssets, runLaunchTimeline } from "@/lib/launch";
import { LAUNCH_PLAYBACK_RATE, LAUNCH_VISIBLE_HOLD_MS } from "@/lib/launch-timing";

export function LaunchScreen() {
  const video = useRef<HTMLVideoElement>(null);
  const [visible, setVisible] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const [ready, setReady] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    const restore = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setVisible(true); setLeaving(false); setReady(false); setGeneration((value) => value + 1);
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setReduced(prefersReduced);
    const media = video.current;
    let stopTimeline: (() => void) | undefined;
    let started = false;
    let fallback = 0;
    const syncVisibility = () => {
      if (!media || prefersReduced) return;
      if (document.visibilityState === "hidden") media.pause();
      else if (started) void media.play().catch(() => {});
    };
    const start = () => {
      if (started || controller.signal.aborted) return;
      started = true;
      window.clearTimeout(fallback);
      setReady(true);
      if (media) media.playbackRate = LAUNCH_PLAYBACK_RATE;
      syncVisibility();
      stopTimeline = runLaunchTimeline(() => setLeaving(true), () => setVisible(false), prefersReduced, LAUNCH_VISIBLE_HOLD_MS);
    };
    document.addEventListener("visibilitychange", syncVisibility);
    prepareLaunchAssets([logo.url], controller.signal).then(() => {
      if (controller.signal.aborted) return;
      if (prefersReduced || !media || media.readyState >= 3) start();
      else {
        media.addEventListener("canplay", start, { once: true });
        media.addEventListener("error", start, { once: true });
        fallback = window.setTimeout(start, 4000);
      }
    });
    return () => {
      controller.abort(); stopTimeline?.(); window.clearTimeout(fallback);
      media?.pause(); media?.removeEventListener("canplay", start); media?.removeEventListener("error", start);
      document.removeEventListener("visibilitychange", syncVisibility);
    };
  }, [generation]);
  if (!visible) return null;
  return (
    <div className={`launch-screen launch-original ${ready ? "launch-ready" : ""} ${leaving ? "launch-leaving" : ""}`} role="status" aria-label="Opening Orion">
      <div key={generation} className="launch-brand">
        {reduced ? <img className="launch-original-media" src={logo.url} alt="Orion logo" width={428} height={428} fetchPriority="high" /> :
          <video ref={video} className="launch-original-media" src={animation.url} poster={logo.url} muted playsInline preload="auto" width={448} height={448} aria-label="Orion logo animation" />}
        <div className="launch-wordmark">
          <div className="launch-name"><OrionName className="mx-auto w-44" /></div>
          <p className="launch-tag flex items-center justify-center gap-2 text-muted-foreground"><HederaMark size={13} /> Powered by Hedera</p>
        </div>
      </div>
    </div>
  );
}
