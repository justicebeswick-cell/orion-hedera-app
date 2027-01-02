import { NATIVE_PROOF_HEADER, nativeProofValid } from "./native-proof";
export const NATIVE_ORIGINS = ["capacitor://localhost", "https://localhost"] as const;
const ALLOWED = [...NATIVE_ORIGINS, "https://orion-hedera.app"];
export function nativeOrigin(request: Request) { return NATIVE_ORIGINS.some((origin) => request.headers.get("Origin") === origin); }
export function corsHeaders(request: Request): Headers {
  const headers = new Headers({ Vary: "Origin" });
  const origin = request.headers.get("Origin");
  if (origin && ALLOWED.includes(origin as typeof ALLOWED[number])) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-TSR-ServerFn, X-TSR-Router, X-TSS-Serialized, X-Orion-Native");
    headers.set("Access-Control-Expose-Headers", "Content-Type, X-TSS-Serialized, X-TSS-Raw-Response, X-TSR-Redirect");
    headers.set("Access-Control-Max-Age", "600");
  }
  return headers;
}
export function corsPreflight(request: Request): Response {
  const headers = corsHeaders(request);
  return new Response(null, { status: headers.has("Access-Control-Allow-Origin") ? 204 : 403, headers });
}
export function corsResponse(request: Request, response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of corsHeaders(request)) {
    headers.set(key, key.toLowerCase() === "vary" ? [...new Set([...(headers.get(key)?.split(/,\s*/) ?? []), value])].join(", ") : value);
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

/**
 * A claimed app address is not proof: anyone can type it. A cookie-free request counts as Orion's packaged app
 * only when it also carries a proof Orion's server issued moments ago. Cookies always keep the cross-site check.
 */
export async function nativeVerified(request: Request): Promise<boolean> {
  if (!nativeOrigin(request) || request.headers.get("Cookie")) return false;
  return nativeProofValid(request.headers.get(NATIVE_PROOF_HEADER));
}
