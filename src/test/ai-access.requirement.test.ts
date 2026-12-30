import { afterEach, describe, expect, it, vi } from "vitest";
// The daily usage counter lives in the database; it is an external boundary here, so these checks never spend the app's real daily allowance.
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: async () => ({ data: true, error: null }) } }));
const paid = vi.hoisted(() => ({ image: vi.fn(), ask: vi.fn(), studio: vi.fn() }));
vi.mock("@/lib/ai/image-gateway.server", () => ({ generateImage: paid.image, imageSettings: {} }));
vi.mock("@/lib/ai/ask.server", () => ({ handleAsk: paid.ask }));
vi.mock("@/lib/ai/studio-providers.server", () => ({ runStudioModel: paid.studio }));
import { Route as Image } from "@/routes/api/generate-image";
import { Route as Ask } from "@/routes/api/ask";
import { Route as Studio } from "@/routes/api/studio";
async function call(route: typeof Image | typeof Ask | typeof Studio) {
  const h = route.options.server?.handlers;
  if (!h || typeof h === "function" || typeof h.POST !== "function") throw new Error("Missing handler");
  const r = await h.POST({ request: new Request("http://localhost/api", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: "Landscape", question: "Hello", messages: [{ id: "a", role: "user", parts: [{ type: "text", text: "Hello" }] }] }) }) } as never);
  if (!(r instanceof Response)) throw new Error("Missing response");
  await r.text(); return r;
}
afterEach(() => { vi.clearAllMocks(); vi.unstubAllEnvs(); });
describe("Orion AI stays available without sign-in", () => {
  it("A visitor can ask Studio without an account", async () => { expect((await call(Studio)).status).toBe(200); expect(paid.studio).toHaveBeenCalledTimes(1); });
  it("A visitor can generate an image without an account", async () => { vi.stubEnv("LOVABLE_API_KEY", "test-only"); paid.image.mockResolvedValue(new Response("result")); expect((await call(Image)).status).toBe(200); expect(paid.image).toHaveBeenCalledTimes(1); });
  it("A visitor can ask about activity without an account", async () => { paid.ask.mockResolvedValue(new Response("answer")); expect((await call(Ask)).status).toBe(200); expect(paid.ask).toHaveBeenCalledTimes(1); });
});
