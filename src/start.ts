import { apiFetch } from "./lib/api-base";
import { nativeVerified, corsPreflight, corsResponse } from "./lib/native-cors";
import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { applySecurityHeaders, newScriptNonce, strictScripts } from "./lib/security-headers";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";

const nativeCorsMiddleware = createMiddleware().server(async ({ request, next }) => {
  const path = new URL(request.url).pathname;
  if (!path.startsWith("/api/") && !path.startsWith("/_serverFn/")) return next();
  if (request.method === "OPTIONS") return corsPreflight(request);
  const result = await next();
  if (result?.response instanceof Response) return { ...result, response: corsResponse(request, result.response) };
  return result;
});

// Each page gets a one-time stamp; only scripts carrying it may run, so injected scripts are refused.
const securityHeadersMiddleware = createMiddleware().server(async ({ next, request }) => {
  if (new URL(request.url).pathname.startsWith("/lovable/")) return next();
  const cspNonce = strictScripts(request) ? newScriptNonce() : null;
  const result = await next({ context: { cspNonce } });
  if (result?.response instanceof Response) {
    return { ...result, response: applySecurityHeaders(result.response, request, cspNonce ?? undefined) };
  }
  return result;
});

const errorMiddleware = createMiddleware().server(async ({ next, request }) => {
  if (new URL(request.url).pathname.startsWith("/lovable/")) return next();
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const csrfMiddleware = createCsrfMiddleware({
  filter: async (ctx) => !new URL(ctx.request.url).pathname.startsWith("/lovable/") && ctx.handlerType === "serverFn" && !(await nativeVerified(ctx.request)),
});

export const startInstance = createStart(() => ({
  serverFns: { fetch: apiFetch },
  functionMiddleware: [attachSupabaseAuth],
  requestMiddleware: [nativeCorsMiddleware, securityHeadersMiddleware, errorMiddleware, csrfMiddleware],
}));
