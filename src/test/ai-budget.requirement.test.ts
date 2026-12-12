import { afterEach, describe, expect, it, vi } from "vitest";

// The database counter and the paid image service are external boundaries; the
// handlers and the budget rule are real.
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc } }));
const paid = vi.hoisted(() => ({ image: vi.fn(), ask: vi.fn() }));
vi.mock("@/lib/ai/image-gateway.server", () => ({ generateImage: paid.image, imageSettings: {} }));
vi.mock("@/lib/ai/ask.server", () => ({ handleAsk: paid.ask }));
vi.mock("@/lib/ai/studio-providers.server", () => ({ runStudioModel: vi.fn() }));

import { Route as Image } from "@/routes/api/generate-image";
import { Route as Ask } from "@/routes/api/ask";

async function post(route: typeof Image | typeof Ask, body: unknown) {
  const handlers = route.options.server?.handlers;
  if (!handlers || typeof handlers === "function" || typeof handlers.POST !== "function") throw new Error("Missing handler");
  const response = await handlers.POST({
    request: new Request("http://localhost/api", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.7" },
      body: JSON.stringify(body),
    }),
  } as never);
  if (!(response instanceof Response)) throw new Error("Missing response");
  await response.text();
  return response;
}

afterEach(() => { vi.clearAllMocks(); vi.unstubAllEnvs(); });

describe("AI use stays inside a daily spending limit", () => {
  it("A visitor's image request is refused once today's image limit is reached", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const response = await post(Image, { prompt: "Landscape" });
    expect(response.status).toBe(429);
    expect(paid.image).not.toHaveBeenCalled();
  });

  it("A visitor inside the limit still gets an image without an account", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-only");
    rpc.mockResolvedValue({ data: true, error: null });
    paid.image.mockResolvedValue(new Response("result"));
    const response = await post(Image, { prompt: "Landscape" });
    expect(response.status).toBe(200);
    expect(paid.image).toHaveBeenCalledTimes(1);
  });

  it("A visitor's activity question is refused once today's chat limit is reached", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const response = await post(Ask, { question: "Hello", account: "0.0.1234" });
    expect(response.status).toBe(429);
    expect(paid.ask).not.toHaveBeenCalled();
  });

  it("The app's AI stays available when the counter cannot be reached", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-only");
    rpc.mockResolvedValue({ data: null, error: { message: "database unavailable" } });
    paid.image.mockResolvedValue(new Response("result"));
    const response = await post(Image, { prompt: "Landscape" });
    expect(response.status).toBe(200);
    expect(paid.image).toHaveBeenCalledTimes(1);
  });
});
