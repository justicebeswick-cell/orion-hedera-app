import { useEffect, useRef, useState } from "react";
import { HederaMark } from "@/components/hbar";
import { OrionName } from "@/components/orion-name";
import splash from "@/assets/orion-splash-v63.mp4.asset.json";
import poster from "@/assets/orion-splash-poster-v63.png.asset.json";
import stillPoster from "@/assets/orion-splash-still-v63.png.asset.json";
import { runLaunchTimeline } from "@/lib/launch";

export function LaunchScreen() {
  const [visible, setVisible] = useState(true);
  const [generation, setGeneration] = useState(0);
  const [still, setStill] = useState(false);
  const [wordingOpacity, setWordingOpacity] = useState(0);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const restore = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setVisible(true); setWordingOpacity(0); setGeneration((value) => value + 1);
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setStill(reduced);
    const syncVisibility = () => {
      if (document.visibilityState === "hidden") video.current?.pause();
      else if (!reduced) video.current?.play().catch(() => setStill(true));
    };
    document.addEventListener("visibilitychange", syncVisibility);
    syncVisibility();
    // A stalled or unavailable media request must never trap wallet startup.
    const fallback = window.setTimeout(() => setVisible(false), 12000);
    return () => { window.clearTimeout(fallback); document.removeEventListener("visibilitychange", syncVisibility); };
  }, [generation]);
  useEffect(() => {
    if (!still) return;
    video.current?.pause();
    setWordingOpacity(1);
    return runLaunchTimeline(() => {}, () => setVisible(false), true);
  }, [still, generation]);
  if (!visible) return null;
  return (
    <div className="launch-screen launch-ready launch-saturn" role="status" aria-label="Opening Orion">
      <div className="launch-saturn-frame">
        {still ? <img src={stillPoster.url} width={1080} height={1920} alt="" className="launch-saturn-video" /> : <video key={generation} ref={video} className="launch-saturn-video" src={splash.url} poster={poster.url} autoPlay muted playsInline preload="auto" aria-hidden="true"
          onEnded={() => setVisible(false)} onError={() => setStill(true)}
          onTimeUpdate={(event) => setWordingOpacity(Math.min(1, Math.max(0, (event.currentTarget.currentTime - 1.25) / .6)))} />}
        <div className="launch-saturn-wording">
          <div style={{ opacity: wordingOpacity }}>
            <OrionName className="launch-saturn-name" />
            <div className="launch-saturn-rule" />
            <p className="launch-saturn-tag"><HederaMark size={10} /> Powered by Hedera</p>
          </div>
        </div>
      </div>
    </div>
  );
}
