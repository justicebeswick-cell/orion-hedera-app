import { corsPreflight, corsResponse } from "@/lib/native-cors";
import { createFileRoute } from "@tanstack/react-router";
import { handleAsk } from "@/lib/ai/ask.server";
import { aiBudgetAllows, aiBudgetBlocked } from "@/lib/ai/budget.server";

export const Route = createFileRoute("/api/ask")({
  server: {
    handlers: {
      OPTIONS: ({ request }) => corsPreflight(request),
      POST: async ({ request }) => corsResponse(request, (await aiBudgetAllows(request, "chat")) ? await handleAsk(request) : aiBudgetBlocked()),
    },
  },
});
