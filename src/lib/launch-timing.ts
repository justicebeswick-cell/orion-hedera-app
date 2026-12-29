/** Ignition splash length: the reference render is 3.2 seconds at 60fps. */
export const LAUNCH_SOURCE_MS = 3200;

/** Exit begins after the hold, matching the reference hand-off. */
export const LAUNCH_FADE_MS = 600;

/** The whole opening the visitor sees, from the first paint to the app appearing. */
export const LAUNCH_TARGET_MS = 3200;

/** Loading, animation and fade share one budget; the first frame is pure black. */
export const LAUNCH_PLAY_MS = LAUNCH_TARGET_MS;

/** Visible hold before the scale-and-fade hand-off. */
export const LAUNCH_VISIBLE_HOLD_MS = LAUNCH_PLAY_MS - LAUNCH_FADE_MS;

/** The baked file already runs at native 60fps, so playback stays at normal speed. */
export const LAUNCH_PLAYBACK_RATE = 1;

export const LAUNCH_VIDEO_SRC = "/orion-launch/orion-splash-ignition.mp4";
export const LAUNCH_VIDEO_WEBM_SRC = "/orion-launch/orion-splash-ignition.webm";
export const LAUNCH_POSTER_SRC = "/orion-launch/orion-splash-ignition-poster.png";
export const LAUNCH_STILL_SRC = "/orion-launch/orion-splash-ignition-still.png";
