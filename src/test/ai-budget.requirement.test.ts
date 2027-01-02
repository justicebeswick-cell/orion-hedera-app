import { afterEach, describe, expect, it, vi } from "vitest";

// The database counter and the paid image service are external boundaries; the
// handlers and the budget rule are real.
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc } }));
const paid = vi.hoisted(() => ({ image: vi.fn(), ask: vi.fn() }));
vi.mock("@/lib/ai/image-gateway.server", () => ({ generateImage: paid.image, imageSettings: {} }));
vi.mock("@/lib/ai/ask.server", () => ({ handleAsk: paid.ask }));
const model = vi.hoisted(() => ({ run: vi.fn() }));
const imageTools = vi.hoisted(() => ({ generate: vi.fn(), edit: vi.fn() }));
vi.mock("@lovable.dev/ai-gateway", () => ({ generateImage: imageTools.generate, editImage: imageTools.edit }));
vi.mock("@/lib/ai/studio-providers.server", () => ({ runStudioModel: model.run }));

import { Route as Image } from "@/routes/api/generate-image";
import { Route as Studio } from "@/routes/api/studio";
import { Route as Ask } from "@/routes/api/ask";

async function post(route: typeof Image | typeof Ask | typeof Studio, body: unknown) {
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

  it("A visitor cannot spend on images when the counter cannot be reached", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-only");
    rpc.mockResolvedValue({ data: null, error: { message: "database unavailable" } });
    paid.image.mockResolvedValue(new Response("result"));
    const response = await post(Image, { prompt: "Landscape" });
    expect(response.status).toBe(429);
    expect(paid.image).not.toHaveBeenCalled();
  });
  for (const mode of ["create", "edit"] as const) {
    it(`A visitor cannot ${mode} an image through chat after the image budget is exhausted`, async () => {
      rpc.mockResolvedValueOnce({ data: true, error: null }).mockResolvedValueOnce({ data: false, error: null });
      model.run.mockImplementation(async (p: import("@/lib/ai/studio-providers.server").RunParams) => {
        const result = await p.runTool("generate_image", { prompt: "Synthetic landscape", mode });
        expect(result).toMatchObject({ ok: false });
      });
      const response = await post(Studio, { messages: [{ id: "synthetic", role: "user", parts: [{ type: "text", text: "Draw a landscape" }] }] });
      expect(response.status).toBe(200);
      await Promise.all(model.run.mock.results.map((r) => r.value));
      expect(model.run).toHaveBeenCalledOnce();
      expect(imageTools.generate).not.toHaveBeenCalled(); expect(imageTools.edit).not.toHaveBeenCalled();
      expect(rpc).toHaveBeenLastCalledWith("ai_allow", expect.objectContaining({ p_kind: "image" }));
    });
  }
  it("A visitor cannot gain a new caller budget by changing wallet addresses", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    await post(Image, { prompt: "Landscape", accountId: "0.0.1001" });
    await post(Image, { prompt: "Landscape", accountId: "0.0.2002" });
    expect(rpc.mock.calls[0]?.[1].p_caller).toBe(rpc.mock.calls[1]?.[1].p_caller);
    expect(paid.image).not.toHaveBeenCalled();
  });

});
