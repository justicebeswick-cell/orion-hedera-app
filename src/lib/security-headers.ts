/**
 * HTTP security headers for every Orion response, including HTML documents.
 * Lovable preview hosts stay allowed as frame ancestors so the editor can
 * iframe the app; every other origin is blocked from embedding the wallet.
 */
const FRAME_ANCESTORS = [
  "'self'",
  "https://lovable.dev",
  "https://*.lovable.dev",
  "https://*.lovable.app",
  "https://*.lovableproject.com",
].join(" ");

// NFT metadata may be hosted on any public HTTPS origin; nftUrl() still
// rejects credentials, local/private destinations and non-HTTPS URLs.
// data:/blob: keep local Studio image exports and attachments working.
const CONNECT_SRC = [
  "'self'",
  "https:",
  "data:",
  "blob:",
  "https://orion-hedera.app",
  "https://mainnet-public.mirrornode.hedera.com",
  "https://testnet.mirrornode.hedera.com",
  "https://*.mirrornode.hedera.com",
  "https://data-api.binance.vision",
  "https://api.binance.us",
  "https://api.coinbase.com",
  "https://api.kraken.com",
  "https://api.crypto.com",
  "https://api.uphold.com",
  "https://api.coinpaprika.com",
  "https://api.frankfurter.app",
  "https://api.saucerswap.finance",
  "https://test-api.saucerswap.finance",
  "https://*.supabase.co",
  "https://*.lovable.cloud",
  "https://ai.gateway.lovable.dev",
  "https://*.walletconnect.com",
  "https://*.walletconnect.org",
  "https://*.reown.com",
  "https://*.web3modal.org",
  "https://*.walletconnect.network",
  "wss://*.walletconnect.com",
  "wss://*.walletconnect.org",
  "wss://*.reown.com",
  "wss://*.walletconnect.network",
  "https://ipfs.io",
  "https://cloudflare-ipfs.com",
].join(" ");

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  // No inline scripts: each page's own scripts are allowed by a one-time stamp added per request.
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: data: https:",
  `connect-src ${CONNECT_SRC}`,
  "frame-src 'self' https://*.walletconnect.com https://*.walletconnect.org https://*.reown.com https://*.web3modal.org https://verify.walletconnect.com https://verify.walletconnect.org https://clprouter-demo.doyoka-platform.workers.dev",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
].join("; ");

export const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(self), geolocation=(), microphone=(), payment=(), usb=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Content-Security-Policy": CONTENT_SECURITY_POLICY,
};

const STRICT_SCRIPTS = "script-src 'self' 'wasm-unsafe-eval'";
const NONCE = /'nonce-([A-Za-z0-9+/=_-]{16,64})'/;

function relaxedHost(request: Request): boolean {
  const host = new URL(request.url).hostname.toLowerCase();
  const local = host === "localhost" || host === "127.0.0.1";
  const preview = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+\.(?:lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(host) || host.endsWith(".lovableproject.com") || host.endsWith(".lovableproject-dev.com");
  return local || preview;
}

/** Editor previews and local development inject their own inline tooling; everywhere else scripts need the per-request stamp. */
export function strictScripts(request: Request): boolean { return !relaxedHost(request); }

export function newScriptNonce(): string {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));
}

/** Returns a response with Orion's security headers applied. */
export function applySecurityHeaders(response: Response, request?: Request, nonce?: string): Response {
  const headers = new Headers(response.headers);
  // A page already stamped earlier in the same request keeps its stamp when the headers are applied again.
  const stamp = nonce ?? NONCE.exec(headers.get("Content-Security-Policy") ?? "")?.[1];
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    headers.set(name, value);
  }
  if (request && relaxedHost(request)) {
    headers.set("Content-Security-Policy", CONTENT_SECURITY_POLICY.replace("frame-ancestors 'none'", `frame-ancestors ${FRAME_ANCESTORS}`).replace(STRICT_SCRIPTS, "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'"));
  } else if (stamp && NONCE.test(`'nonce-${stamp}'`)) {
    headers.set("Content-Security-Policy", CONTENT_SECURITY_POLICY.replace(STRICT_SCRIPTS, `script-src 'self' 'nonce-${stamp}' 'wasm-unsafe-eval'`));
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
