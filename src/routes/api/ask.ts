import { createFileRoute } from "@tanstack/react-router";
import { handleAsk } from "@/lib/ai/ask.server";
import { requireAiUser } from "@/lib/ai/access.server";

export const Route = createFileRoute("/api/ask")({
  server: { handlers: { POST: async ({ request }) => (await requireAiUser(request)) ?? handleAsk(request) } },
});
