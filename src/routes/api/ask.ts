import { createFileRoute } from "@tanstack/react-router";
import { handleAsk } from "@/lib/ai/ask.server";
import { aiBudgetAllows, aiBudgetBlocked } from "@/lib/ai/budget.server";

export const Route = createFileRoute("/api/ask")({
  server: {
    handlers: {
      POST: async ({ request }) => (await aiBudgetAllows(request, "chat")) ? handleAsk(request) : aiBudgetBlocked(),
    },
  },
});
