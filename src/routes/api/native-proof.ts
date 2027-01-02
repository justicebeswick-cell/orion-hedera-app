import { createFileRoute } from "@tanstack/react-router";
import { corsPreflight, corsResponse, nativeOrigin } from "@/lib/native-cors";
import { issueNativeProof } from "@/lib/native-proof";

// Hands Orion's packaged app a short-lived proof. Browsers only let the app's own pages read it, and it unlocks nothing by itself.
export const Route = createFileRoute("/api/native-proof")({
  server: {
    handlers: {
      OPTIONS: ({ request }) => corsPreflight(request),
      GET: async ({ request }) => {
        if (!nativeOrigin(request)) return new Response("Forbidden", { status: 403, headers: { "Cache-Control": "no-store" } });
        const proof = await issueNativeProof();
        if (!proof) return corsResponse(request, new Response("Unavailable", { status: 503, headers: { "Cache-Control": "no-store" } }));
        return corsResponse(request, Response.json(proof, { headers: { "Cache-Control": "no-store" } }));
      },
    },
  },
});
