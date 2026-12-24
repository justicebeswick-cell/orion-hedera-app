/** The supplied splash animation plays a little faster than its original six seconds. */
export const LAUNCH_PLAYBACK_RATE = 1.15;

/** Original animation length in milliseconds, measured from the supplied video. */
export const LAUNCH_SOURCE_MS = 6042;

/** Visible hold matching the sped-up playback, so the animation finishes as the fade begins. */
export const LAUNCH_VISIBLE_HOLD_MS = Math.round(LAUNCH_SOURCE_MS / LAUNCH_PLAYBACK_RATE);
