/** Caller IP for rate limits. Cloudflare's connecting IP cannot be spoofed by the visitor. */
export function clientIp(request: Request): string {
  const cf = request.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  // Without Cloudflare's header, forwarded addresses are attacker-controlled.
  // Share one bucket so a missing edge header cannot mint unlimited identities.
  return "shared";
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
