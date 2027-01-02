/** Where an edge swipe has to start, and how far it has to travel, to count as "go back". */
export const SWIPE_EDGE_PX = 28;
export const SWIPE_COMMIT_PX = 72;

export function startsAtEdge(x: number, safeLeft = 0) {
  return x >= 0 && x <= safeLeft + SWIPE_EDGE_PX;
}

/** A rightward drag from the left edge goes back when it is long enough, or short but quick, and mostly horizontal. */
export function isBackSwipe(dx: number, dy: number, ms: number) {
  if (dx <= 0 || Math.abs(dy) > Math.max(48, dx * 0.6)) return false;
  return dx >= SWIPE_COMMIT_PX || (dx >= 36 && ms > 0 && dx / ms > 0.5);
}
