import { useEffect, useRef } from "react";
import { useRouter } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { tapHaptic } from "@/lib/haptics";
import { isBackSwipe, startsAtEdge, SWIPE_COMMIT_PX } from "@/lib/swipe-back";

/**
 * Swipe in from the left edge to go back, as on iOS. It presses the screen's own Back control when
 * one is showing (marked data-back), otherwise returns to the previous page. Home has nowhere to go.
 */
export function SwipeBack({ pathname }: { pathname: string }) {
  const router = useRouter();
  const hint = useRef<HTMLDivElement>(null);
  const path = useRef(pathname);
  path.current = pathname;
  useEffect(() => {
    let start: { x: number; y: number; at: number; id: number } | null = null;
    const paint = (dx: number) => {
      const el = hint.current;
      if (!el) return;
      const p = Math.max(0, Math.min(1, dx / SWIPE_COMMIT_PX));
      el.style.opacity = String(p);
      el.style.transform = `translate3d(${-44 + p * 56}px, -50%, 0) scale(${0.8 + p * 0.2})`;
      el.dataset["ready"] = p >= 1 ? "true" : "false";
    };
    const backControl = () => [...document.querySelectorAll<HTMLElement>("[data-back]")].reverse().find((el) => el.offsetParent !== null) ?? null;
    const canGoBack = () => !!backControl() || (path.current !== "/" && window.history.length > 1);
    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (e.touches.length !== 1 || !t || !startsAtEdge(t.clientX) || !canGoBack()) { start = null; return; }
      if (document.querySelector('[role="dialog"][data-state="open"]')) { start = null; return; }
      start = { x: t.clientX, y: t.clientY, at: e.timeStamp, id: t.identifier };
      e.stopPropagation(); // an edge swipe belongs to Back, not to a swipeable section underneath
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const t = [...e.touches].find((touch) => touch.identifier === start!.id);
      if (!t) return;
      const dx = t.clientX - start.x, dy = t.clientY - start.y;
      if (Math.abs(dy) > 48 && Math.abs(dy) > dx) { start = null; paint(0); return; }
      if (dx > 8 && e.cancelable) e.preventDefault(); // keep the carousel and the page from sliding with the finger
      paint(dx);
    };
    const onEnd = (e: TouchEvent) => {
      if (!start) return;
      const t = [...e.changedTouches].find((touch) => touch.identifier === start!.id);
      const s = start; start = null; paint(0);
      if (!t || !isBackSwipe(t.clientX - s.x, t.clientY - s.y, e.timeStamp - s.at)) return;
      tapHaptic();
      const control = backControl();
      if (control) control.click(); else router.history.back();
    };
    const onCancel = () => { start = null; paint(0); };
    document.addEventListener("touchstart", onStart, { passive: true, capture: true });
    document.addEventListener("touchmove", onMove, { passive: false, capture: true });
    document.addEventListener("touchend", onEnd, { capture: true });
    document.addEventListener("touchcancel", onCancel, { capture: true });
    return () => {
      document.removeEventListener("touchstart", onStart, { capture: true });
      document.removeEventListener("touchmove", onMove, { capture: true });
      document.removeEventListener("touchend", onEnd, { capture: true });
      document.removeEventListener("touchcancel", onCancel, { capture: true });
    };
  }, [router]);
  return <div ref={hint} className="swipe-back-hint" aria-hidden="true"><ChevronLeft size={20} strokeWidth={1.8} /></div>;
}
