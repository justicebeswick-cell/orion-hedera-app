import { Capacitor } from "@capacitor/core";

export function apiBase() { return Capacitor.isNativePlatform() ? "https://orion-hedera.app" : ""; }
export function apiUrl(path: string) { return `${apiBase()}${path}`; }
let proof: { token: string; exp: number } | null = null;
let asking: Promise<string | null> | null = null;
/** The packaged app asks Orion's server for a short-lived proof and shows it with each request. */
function nativeProof(base: string): Promise<string | null> {
  if (proof && proof.exp - Date.now() > 60_000) return Promise.resolve(proof.token);
  asking ??= fetch(`${base}/api/native-proof`, { cache: "no-store" })
    .then(async (response) => {
      const body: unknown = response.ok ? await response.json() : null;
      const token = (body as { token?: unknown } | null)?.token, exp = (body as { exp?: unknown } | null)?.exp;
      proof = typeof token === "string" && typeof exp === "number" ? { token, exp } : null;
      return proof?.token ?? null;
    })
    .catch(() => null)
    .finally(() => { asking = null; });
  return asking;
}

/** Preserve TanStack's RPC serialization, bearer headers and request options. */
export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const base = apiBase();
  if (!base) return fetch(input, init);
  if (input instanceof Request) {
    const original = new URL(input.url);
    const request = new Request(`${base}${original.pathname}${original.search}`, input);
    const token = await nativeProof(base);
    if (token) request.headers.set("X-Orion-Native", token);
    return fetch(request, init);
  }
  const original = String(input);
  if (!original.startsWith("/")) return fetch(input, init);
  const token = await nativeProof(base);
  if (!token) return fetch(`${base}${original}`, init);
  const headers = new Headers(init?.headers);
  headers.set("X-Orion-Native", token);
  return fetch(`${base}${original}`, { ...init, headers });
}
