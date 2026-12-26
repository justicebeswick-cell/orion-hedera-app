import { Capacitor } from "@capacitor/core";

export function apiBase() { return Capacitor.isNativePlatform() ? "https://orion-hedera.app" : ""; }
export function apiUrl(path: string) { return `${apiBase()}${path}`; }
/** Preserve TanStack's RPC serialization, bearer headers and request options. */
export function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const base = apiBase();
  if (!base) return fetch(input, init);
  if (input instanceof Request) {
    const original = new URL(input.url);
    return fetch(new Request(`${base}${original.pathname}${original.search}`, input), init);
  }
  const original = String(input);
  if (original.startsWith("/")) return fetch(`${base}${original}`, init);
  return fetch(input, init);
}
