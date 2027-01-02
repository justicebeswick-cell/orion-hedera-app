import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { getGlobalStartContext } from "@tanstack/react-start";
import { routeTree } from "./routeTree.gen";
import { WALLET_STALE_MS } from "./lib/wallet-prefetch";

/** The one-time script stamp chosen for this page request; the browser reads it back from the page itself. */
function scriptNonce(): string | undefined {
  if (typeof window !== "undefined") return undefined;
  try {
    const context = getGlobalStartContext() as { cspNonce?: unknown } | undefined;
    return typeof context?.cspNonce === "string" ? context.cspNonce : undefined;
  } catch { return undefined; }
}

export const getRouter = () => {
  const isPrerendering = typeof process !== "undefined" && process.env["TSS_PRERENDERING"] === "true";
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: WALLET_STALE_MS,
        gcTime: isPrerendering ? Infinity : 30 * 60_000,
        retry: 3,
        retryDelay: (attempt) => Math.min(500 * 2 ** attempt, 8_000),
        refetchOnWindowFocus: false,
      },
    },
  });

  const nonce = scriptNonce();
  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPreloadStaleTime: 30_000,
    ...(nonce ? { ssr: { nonce } } : {}),
  });

  return router;
};
