import { apiFetch } from "./lib/api-base";
import { nativeWithoutCookies, corsPreflight, corsResponse } from "./lib/native-cors";
import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { applySecurityHeaders } from "./lib/security-headers";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";

const nativeCorsMiddleware = createMiddleware().server(async ({ request, next }) => {
  const path = new URL(request.url).pathname;
  if (!path.startsWith("/api/") && !path.startsWith("/_serverFn/")) return next();
  if (request.method === "OPTIONS") return corsPreflight(request);
  const result = await next();
  if (result?.response instanceof Response) return { ...result, response: corsResponse(request, result.response) };
  return result;
});

const securityHeadersMiddleware = createMiddleware().server(async ({ next, request }) => {
  const result = await next();
  if (result?.response instanceof Response) {
    return { ...result, response: applySecurityHeaders(result.response, request) };
  }
  return result;
});

const errorMiddleware = createMiddleware().server(async ({ next }) => {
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
  filter: (ctx) => ctx.handlerType === "serverFn" && !nativeWithoutCookies(ctx.request),
});

export const startInstance = createStart(() => ({
  serverFns: { fetch: apiFetch },
  functionMiddleware: [attachSupabaseAuth],
  requestMiddleware: [nativeCorsMiddleware, securityHeadersMiddleware, errorMiddleware, csrfMiddleware],
}));
