import { corsPreflight, corsResponse } from "@/lib/native-cors";
import { createFileRoute } from "@tanstack/react-router";
import { handleStudio } from "@/lib/ai/studio.server";
import { aiBudgetAllows, aiBudgetBlocked } from "@/lib/ai/budget.server";

export const Route = createFileRoute("/api/studio")({
  server: {
    handlers: {
      OPTIONS: ({ request }) => corsPreflight(request),
      POST: async ({ request }) => corsResponse(request, (await aiBudgetAllows(request, "chat")) ? await handleStudio(request) : aiBudgetBlocked()),
    },
  },
});
