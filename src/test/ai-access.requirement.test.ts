import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ getUser: vi.fn() }));
const paid = vi.hoisted(() => ({ image: vi.fn(), ask: vi.fn(), studio: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth }) }));
vi.mock("@/lib/ai/image-gateway.server", () => ({ generateImage: paid.image, imageSettings: {} }));
vi.mock("@/lib/ai/ask.server", () => ({ handleAsk: paid.ask }));
vi.mock("@/lib/ai/studio-providers.server", () => ({ runStudioModel: paid.studio }));
import { Route as Image } from "@/routes/api/generate-image";
import { Route as Ask } from "@/routes/api/ask";
import { Route as Studio } from "@/routes/api/studio";

async function call(route: typeof Image | typeof Ask | typeof Studio, bearer?: string) {
  const handlers = route.options.server?.handlers;
  if (!handlers || typeof handlers === "function" || typeof handlers.POST !== "function") throw new Error("POST handler missing");
  const headers = new Headers({ "Content-Type": "application/json" });
  if (bearer) headers.set("Authorization", `Bearer ${bearer}`);
  const response = await handlers.POST({ request: new Request("http://localhost/api", { method: "POST", headers, body: JSON.stringify({ prompt: "A landscape", question: "Hello", messages: [{ id: "hello", role: "user", parts: [{ type: "text", text: "Hello" }] }] }) }) } as never);
  if (!(response instanceof Response)) throw new Error("Response missing");
  await response.text();
  return response;
}

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", "https://cloud.example.test");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  vi.stubEnv("LOVABLE_API_KEY", "test-only");
});
afterEach(() => { vi.resetAllMocks(); vi.unstubAllEnvs(); });

describe("Only verified users can use paid Orion AI", () => {
  it("A visitor without sign-in cannot generate an image", async () => {
    expect((await call(Image)).status).toBe(401);
    expect(paid.image).not.toHaveBeenCalled();
  });
  it("A visitor without sign-in cannot use Studio or its image tools", async () => {
    expect((await call(Studio)).status).toBe(401);
    expect(paid.studio).not.toHaveBeenCalled();
  });
  it("A visitor without sign-in cannot use activity AI", async () => {
    expect((await call(Ask)).status).toBe(401);
    expect(paid.ask).not.toHaveBeenCalled();
  });
  it("A caller with a forged token cannot use paid AI", async () => {
    auth.getUser.mockResolvedValue({ data: { user: null }, error: new Error("Invalid token") });
    expect((await call(Image, "forged")).status).toBe(401);
    expect(paid.image).not.toHaveBeenCalled();
  });
  it("An anonymous account cannot use paid AI", async () => {
    auth.getUser.mockResolvedValue({ data: { user: { id: "test-user", is_anonymous: true, email_confirmed_at: "2026-01-01" } }, error: null });
    expect((await call(Image, "anonymous")).status).toBe(401);
    expect(paid.image).not.toHaveBeenCalled();
  });
  it("A confirmed signed-in user can generate an image after token verification", async () => {
    auth.getUser.mockResolvedValue({ data: { user: { id: "test-user", is_anonymous: false, email_confirmed_at: "2026-01-01" } }, error: null });
    paid.image.mockResolvedValue(new Response("image-result", { headers: { "Content-Type": "application/json" } }));
    expect((await call(Image, "verified-test-token")).status).toBe(200);
    expect(auth.getUser).toHaveBeenCalledWith("verified-test-token");
    expect(paid.image).toHaveBeenCalledTimes(1);
  });
});