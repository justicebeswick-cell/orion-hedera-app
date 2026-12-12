import { createFileRoute } from "@tanstack/react-router";
import { handleStudio } from "@/lib/ai/studio.server";
import { aiBudgetAllows, aiBudgetBlocked } from "@/lib/ai/budget.server";

export const Route = createFileRoute("/api/studio")({
  server: {
    handlers: {
      POST: async ({ request }) => (await aiBudgetAllows(request, "chat")) ? handleStudio(request) : aiBudgetBlocked(),
    },
  },
});
