import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  applySecurityHeaders,
  newScriptNonce,
  strictScripts,
  CONTENT_SECURITY_POLICY,
  SECURITY_HEADERS,
} from "@/lib/security-headers";

describe("HTML responses carry clickjacking and CSP headers", () => {
  it("sets a full CSP with frame-ancestors and DENY framing", () => {
    expect(SECURITY_HEADERS["X-Frame-Options"]).toBe("DENY");
    expect(CONTENT_SECURITY_POLICY).toContain("frame-ancestors");
    expect(CONTENT_SECURITY_POLICY).toContain("default-src 'self'");
    expect(CONTENT_SECURITY_POLICY).toContain("https://mainnet-public.mirrornode.hedera.com");
    expect(CONTENT_SECURITY_POLICY).toContain("https://*.walletconnect.com");
    expect(CONTENT_SECURITY_POLICY).toContain("https://*.supabase.co");
    expect(CONTENT_SECURITY_POLICY).toContain("https://fonts.googleapis.com");
  });

  it("allows WebAssembly so Argon2id can unlock wallets under CSP", () => {
    expect(CONTENT_SECURITY_POLICY).toContain("'wasm-unsafe-eval'");
    const published = readFileSync(resolve("public/_headers"), "utf8");
    expect(published).toContain("'wasm-unsafe-eval'");
    expect(published).toContain("https://clprouter-demo.doyoka-platform.workers.dev");
  });

  it("lets the CLPR planner iframe load", () => {
    expect(CONTENT_SECURITY_POLICY).toContain("https://clprouter-demo.doyoka-platform.workers.dev");
  });

  it("allows public NFT metadata and local image data without allowing insecure HTTP", () => {
    const connect = CONTENT_SECURITY_POLICY.split("; ").find((directive) => directive.startsWith("connect-src "));
    expect(connect?.split(" ")).toEqual(expect.arrayContaining(["https:", "data:", "blob:"]));
    expect(connect).not.toContain("http:");

    const published = readFileSync(resolve("public/_headers"), "utf8");
    const publishedConnect = published.split("; ").find((directive) => directive.includes("connect-src "));
    expect(publishedConnect?.split(" ")).toEqual(expect.arrayContaining(["https:", "data:", "blob:"]));
    expect(publishedConnect).not.toContain("http:");
  });

  it("overwrites a weaker CSP already present on the response", () => {
    const secured = applySecurityHeaders(
      new Response("ok", {
        headers: { "Content-Security-Policy": "object-src 'none'" },
      }),
    );
    expect(secured.headers.get("Content-Security-Policy")).toBe(CONTENT_SECURITY_POLICY);
    expect(secured.headers.get("X-Frame-Options")).toBe("DENY");
  });
});


describe("Production Orion cannot be framed by the editor", () => {
  it("The published wallet excludes Lovable from frame ancestors", () => {
    const response = applySecurityHeaders(new Response("ok"), new Request("https://orion-hedera.app"));
    expect(response.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
  });
  it("A numbered preview still permits the editor frame", () => {
    const response = applySecurityHeaders(new Response("ok"), new Request("https://id-preview-6--synthetic.lovable.app"));
    expect(response.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'self' https://lovable.dev");
  });
});


describe("Published pages only run scripts Orion stamped for that page", () => {
  it("The published wallet never allows unstamped inline scripts", () => {
    const policy = applySecurityHeaders(new Response("ok"), new Request("https://orion-hedera.app")).headers.get("Content-Security-Policy") ?? "";
    expect(policy).toContain("script-src 'self' 'wasm-unsafe-eval'");
    expect(policy).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(CONTENT_SECURITY_POLICY).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  });
  it("A published page allows its own one-time stamp and keeps it when headers are applied twice", () => {
    const nonce = newScriptNonce();
    const once = applySecurityHeaders(new Response("ok"), new Request("https://orion-hedera.app"), nonce);
    const twice = applySecurityHeaders(once, new Request("https://orion-hedera.app"));
    for (const response of [once, twice]) {
      expect(response.headers.get("Content-Security-Policy")).toContain(`script-src 'self' 'nonce-${nonce}' 'wasm-unsafe-eval'`);
      expect(response.headers.get("Content-Security-Policy")).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    }
  });
  it("Two pages never share a stamp", () => { expect(newScriptNonce()).not.toBe(newScriptNonce()); });
  it("A page cannot smuggle extra script sources through a forged stamp", () => {
    const forged = new Response("ok", { headers: { "Content-Security-Policy": "script-src 'nonce-abc' https://evil.example 'unsafe-inline'" } });
    const policy = applySecurityHeaders(forged, new Request("https://orion-hedera.app")).headers.get("Content-Security-Policy") ?? "";
    expect(policy).not.toContain("evil.example"); expect(policy).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  });
  it("An editor preview keeps the inline tooling it needs", () => {
    const policy = applySecurityHeaders(new Response("ok"), new Request("https://id-preview--synthetic.lovable.app"), "unused-stamp-000000").headers.get("Content-Security-Policy") ?? "";
    expect(policy).toContain("script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'");
    expect(strictScripts(new Request("https://id-preview--synthetic.lovable.app"))).toBe(false);
    expect(strictScripts(new Request("https://orion-hedera.app"))).toBe(true);
  });
});
