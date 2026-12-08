import { useEffect, useRef } from "react";

/** Device-local decorative stars; no images, tracking or network requests. */
export function StudioNightSky() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let seed = 73;
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const stars = Array.from({ length: 230 }, () => ({
      x: random(), y: random(), radius: 0.35 + random() * 0.85,
      opacity: 0.15 + random() * 0.5, phase: random() * Math.PI * 2,
      speed: 0.3 + random() * 0.4,
    }));
    const constellations: { points: [number, number][]; edges: [number, number][] }[] = [
      // Orion: shoulders, three-star belt, feet and the raised arm.
      { points: [[.12,.13],[.23,.16],[.16,.24],[.19,.25],[.22,.26],[.13,.37],[.27,.38],[.09,.07]],
        edges: [[0,1],[0,2],[1,4],[2,3],[3,4],[2,5],[4,6],[5,6],[0,7]] },
      // A quiet seven-star dipper on the opposite side of the sky.
      { points: [[.63,.09],[.7,.14],[.77,.12],[.83,.19],[.94,.2],[.91,.29],[.82,.27]],
        edges: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,3]] },
      { points: [[.55,.72],[.62,.79],[.69,.73],[.76,.82],[.83,.75]],
        edges: [[0,1],[1,2],[2,3],[3,4]] },
    ];
    let width = 0;
    let height = 0;
    let frame = 0;
    let last = 0;
    let ink = "";
    const draw = (time: number) => {
      context.clearRect(0, 0, width, height);
      context.fillStyle = ink;
      for (const star of stars) {
        const twinkle = motion.matches ? 0.8 : 0.72 + Math.sin(time * 0.001 * star.speed + star.phase) * 0.22;
        context.globalAlpha = star.opacity * twinkle;
        context.beginPath();
        context.arc(star.x * width, star.y * height, star.radius, 0, Math.PI * 2);
        context.fill();
      }
      context.strokeStyle = ink;
      context.lineWidth = 0.6;
      for (const [index, constellation] of constellations.entries()) {
        const glow = motion.matches ? 0.8 : 0.8 + Math.sin(time * 0.0004 + index * 2) * 0.14;
        context.globalAlpha = 0.12 * glow;
        for (const [from, to] of constellation.edges) {
          const a = constellation.points[from];
          const b = constellation.points[to];
          if (!a || !b) continue;
          context.beginPath();
          context.moveTo(a[0] * width, a[1] * height);
          context.lineTo(b[0] * width, b[1] * height);
          context.stroke();
        }
        for (const point of constellation.points) {
          const x = point[0] * width;
          const y = point[1] * height;
          context.globalAlpha = 0.08 * glow;
          context.beginPath(); context.arc(x, y, 3.5, 0, Math.PI * 2); context.fill();
          context.globalAlpha = 0.7 * glow;
          context.beginPath(); context.arc(x, y, 1.1, 0, Math.PI * 2); context.fill();
        }
      }
      context.globalAlpha = 1;
    };
    const resize = () => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      ink = getComputedStyle(canvas).getPropertyValue("--star-core").trim();
      draw(performance.now());
    };
    const tick = (time: number) => {
      if (!document.hidden && time - last > 50) { draw(time); last = time; }
      frame = requestAnimationFrame(tick);
    };
    const updateMotion = () => {
      cancelAnimationFrame(frame);
      draw(performance.now());
      if (!motion.matches) frame = requestAnimationFrame(tick);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    updateMotion();
    motion.addEventListener("change", updateMotion);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); motion.removeEventListener("change", updateMotion); };
  }, []);
  return <canvas ref={ref} className="studio-night-sky" aria-hidden="true" />;
}