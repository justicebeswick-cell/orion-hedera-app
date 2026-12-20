/**
 * Baseline HTTP security headers applied to responses from Orion's server.
 * Frame-ancestors and strict script nonces are intentionally deferred so the
 * editor preview and TanStack Start hydration scripts continue to work.
 */
export const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(self), geolocation=(), microphone=(), payment=(), usb=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Content-Security-Policy": "object-src 'none'; base-uri 'self'; form-action 'self'",
};

/** Returns a response with missing baseline security headers applied. */
export function applySecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(name)) headers.set(name, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}