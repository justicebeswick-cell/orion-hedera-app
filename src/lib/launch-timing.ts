/** Original animation length in milliseconds, measured from the supplied video. */
export const LAUNCH_SOURCE_MS = 6042;

/** The soft fade-out that follows the animation, matching the exit animation in styles.css. */
export const LAUNCH_FADE_MS = 600;

/** The whole opening the visitor sees, from the first paint to the app appearing. */
export const LAUNCH_TARGET_MS = 3800;

/** Loading, animation and fade share one budget; the poster is visible during loading. */
export const LAUNCH_PLAY_MS = LAUNCH_TARGET_MS;

/** Visible hold for the animation, so the fade begins the moment that time is spent. */
export const LAUNCH_VISIBLE_HOLD_MS = LAUNCH_PLAY_MS - LAUNCH_FADE_MS;

/** Playback speed that fits the whole animation into the visible hold. */
export const LAUNCH_PLAYBACK_RATE = LAUNCH_SOURCE_MS / LAUNCH_VISIBLE_HOLD_MS;
