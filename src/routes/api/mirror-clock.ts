import { createFileRoute } from "@tanstack/react-router";

/** Hosted HTTP time for native freshness checks. The phone clock is never used. */
export const Route = createFileRoute("/api/mirror-clock")({
  server: {
    handlers: {
      GET: async () =>
        Response.json({ now: Date.now() }, { headers: { "cache-control": "no-store" } }),
    },
  },
});
