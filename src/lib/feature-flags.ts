/** Experimental planner is absent by default, including production/native builds. */
export const CROSS_CHAIN_ENABLED = import.meta.env["VITE_ENABLE_CROSS_CHAIN"] === "true";
