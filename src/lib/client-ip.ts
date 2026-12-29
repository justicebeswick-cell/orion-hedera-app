/** Caller IP for rate limits. Cloudflare's connecting IP cannot be spoofed by the visitor. */
export function clientIp(request: Request): string {
  const cf = request.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const forwarded = (request.headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  // Use the nearest hop when a trusted edge header is absent.
  return forwarded.at(-1) || "unknown";
}

export async function callerBucket(request: Request): Promise<string> {
  const ip = clientIp(request);
  try {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .slice(0, 40);
  } catch {
    return "unknown";
  }
}
