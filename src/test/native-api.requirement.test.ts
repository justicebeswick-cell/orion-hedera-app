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


import { nativeVerified } from "@/lib/native-cors";
import { issueNativeProof, NATIVE_PROOF_HEADER } from "@/lib/native-proof";
import { Route as Proof } from "@/routes/api/native-proof";
const serverFn = (headers: Record<string, string>) => new Request("https://orion-hedera.app/_serverFn/synthetic", { method: "POST", headers });
async function askProof(origin: string) {
  const handlers = Proof.options.server?.handlers;
  if (!handlers || typeof handlers === "function" || typeof handlers.GET !== "function") throw new Error("Missing proof handler");
  return handlers.GET({ request: new Request("https://orion-hedera.app/api/native-proof", { headers: { Origin: origin } }) } as never) as Promise<Response>;
}
describe("Claiming to be the Orion app is not enough to skip the cross-site check", () => {
  it("A caller that only claims the iPhone app's address is not treated as the app", async () => {
    expect(await nativeVerified(serverFn({ Origin: "capacitor://localhost" }))).toBe(false);
    expect(await nativeVerified(serverFn({ Origin: "https://localhost" }))).toBe(false);
  });
  it("The app is recognised when it shows a proof Orion issued moments ago", async () => {
    const proof = await issueNativeProof();
    expect(await nativeVerified(serverFn({ Origin: "capacitor://localhost", [NATIVE_PROOF_HEADER]: proof!.token }))).toBe(true);
  });
  it("A proof sent with cookies still gets the cross-site check", async () => {
    const proof = await issueNativeProof();
    expect(await nativeVerified(serverFn({ Origin: "capacitor://localhost", Cookie: "session=synthetic", [NATIVE_PROOF_HEADER]: proof!.token }))).toBe(false);
  });
  it("An expired or altered proof is refused", async () => {
    const old = await issueNativeProof(Date.now() - 11 * 60_000);
    expect(await nativeVerified(serverFn({ Origin: "capacitor://localhost", [NATIVE_PROOF_HEADER]: old!.token }))).toBe(false);
    const fresh = (await issueNativeProof())!.token;
    const altered = fresh.slice(0, -1) + (fresh.endsWith("0") ? "1" : "0");
    expect(await nativeVerified(serverFn({ Origin: "capacitor://localhost", [NATIVE_PROOF_HEADER]: altered }))).toBe(false);
  });
  it("A proof does not help a request from an unrelated website", async () => {
    const proof = await issueNativeProof();
    expect(await nativeVerified(serverFn({ Origin: "https://unrelated.example", [NATIVE_PROOF_HEADER]: proof!.token }))).toBe(false);
  });
  it("An unrelated website cannot obtain a proof", async () => {
    expect((await askProof("https://unrelated.example")).status).toBe(403);
    const granted = await askProof("capacitor://localhost");
    expect(granted.status).toBe(200);
    expect(granted.headers.get("Access-Control-Allow-Origin")).toBe("capacitor://localhost");
  });
  it("The packaged app fetches a proof and sends it with its requests", async () => {
    native.enabled = true;
    const fetcher = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => String(input).endsWith("/api/native-proof") ? Response.json({ token: "synthetic-proof", exp: Date.now() + 600_000 }) : new Response("result"));
    vi.stubGlobal("fetch", fetcher);
    await apiFetch("/_serverFn/synthetic", { method: "POST", body: "serialized" });
    const sent = fetcher.mock.calls.find(([input]) => String(input).endsWith("/_serverFn/synthetic"));
    expect(new Headers(sent?.[1]?.headers).get("X-Orion-Native")).toBe("synthetic-proof");
  });
});
