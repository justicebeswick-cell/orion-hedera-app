import { afterEach, describe, expect, it, vi } from "vitest";
const native = vi.hoisted(() => ({ enabled: false }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => native.enabled } }));
vi.mock("@/lib/ai/ask.server", () => ({ handleAsk: async () => new Response("answer") }));
vi.mock("@/lib/ai/budget.server", () => ({ aiBudgetAllows: async () => true, aiBudgetBlocked: () => new Response("blocked", { status: 429 }) }));
import { Route } from "@/routes/api/ask";
import { apiUrl, apiFetch } from "@/lib/api-base";
afterEach(() => { native.enabled = false; vi.unstubAllGlobals(); });
async function call(method: "OPTIONS" | "POST", origin: string) {
  const handlers = Route.options.server?.handlers;
  if (!handlers || typeof handlers === "function" || typeof handlers[method] !== "function") throw new Error("Missing API handler");
  return handlers[method]({ request: new Request("https://orion-hedera.app/api/ask", { method, headers: { Origin: origin } }) } as never) as Promise<Response>;
}
describe("The locally bundled native app can use Orion’s hosted services", () => {
  it("An iPhone app receives an allowed preflight and can read the AI response", async () => {
    expect((await call("OPTIONS", "capacitor://localhost")).status).toBe(204);
    expect((await call("POST", "capacitor://localhost")).headers.get("Access-Control-Allow-Origin")).toBe("capacitor://localhost");
  });
  it("An Android app receives an allowed preflight", async () => {
    expect((await call("OPTIONS", "https://localhost")).headers.get("Access-Control-Allow-Origin")).toBe("https://localhost");
  });
  it("An unrelated website cannot obtain an allowed native preflight", async () => {
    expect((await call("OPTIONS", "https://unrelated.example")).status).toBe(403);
  });
  it("A native owner sends serialized server-function requests to the hosted origin", async () => {
    native.enabled = true;
    const fetcher = vi.fn(async () => new Response("result")); vi.stubGlobal("fetch", fetcher);
    await apiFetch("/_serverFn/synthetic", { method: "POST", body: "serialized", headers: { Authorization: "Bearer synthetic-test" } });
    expect(fetcher).toHaveBeenCalledWith("https://orion-hedera.app/_serverFn/synthetic", expect.objectContaining({ body: "serialized" }));
    expect(apiUrl("/api/studio")).toBe("https://orion-hedera.app/api/studio");
  });
  it("A web visitor keeps same-origin API requests", () => { expect(apiUrl("/api/studio")).toBe("/api/studio"); });
});
