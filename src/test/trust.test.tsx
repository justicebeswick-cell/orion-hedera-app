import { describe, expect, it } from "vitest";
import { applySecurityHeaders, SECURITY_HEADERS } from "@/lib/security-headers";

describe("Phase 5 security headers", () => {
  it("adds baseline HTTP security headers without overwriting existing ones", () => {
    const res = new Response("ok", {
      status: 200,
      headers: { "Content-Type": "text/plain", "X-Content-Type-Options": "nosniff" },
    });
    const secured = applySecurityHeaders(res);
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      expect(secured.headers.get(name)).toBe(value);
    }
    expect(secured.headers.get("Content-Type")).toBe("text/plain");
  });

  it("preserves a route-specific Content-Security-Policy header if already set", () => {
    const custom = "default-src 'none'";
    const res = new Response("ok", { headers: { "Content-Security-Policy": custom } });
    const secured = applySecurityHeaders(res);
    expect(secured.headers.get("Content-Security-Policy")).toBe(custom);
  });
});