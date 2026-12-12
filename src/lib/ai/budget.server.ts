// Server-only AI spend guard. The app's AI is open to visitors by the owner's choice,
// so every request is counted against a per-visitor and app-wide daily budget. Counting
// happens in the database (not memory) so it survives across worker restarts, and each
// attempt counts, so a runaway visitor cannot keep spending after the cap is reached.

const DAILY = {
  image: { perCaller: 20, global: 200 },
  chat: { perCaller: 100, global: 1000 },
} as const;

export type AiBudgetKind = keyof typeof DAILY;

/** A stable, non-reversible label for the caller so raw addresses are never stored. */
async function callerBucket(request: Request): Promise<string> {
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim()
    || request.headers.get("x-real-ip")?.trim()
    || "unknown";
  try {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
  } catch {
    return "unknown";
  }
}

/**
 * True while this request is still inside today's AI budget.
 * If the counter cannot be reached the request is allowed, so the app's AI stays
 * available to visitors instead of going dark when the database hiccups.
 */
export async function aiBudgetAllows(request: Request, kind: AiBudgetKind): Promise<boolean> {
  const limits = DAILY[kind];
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.rpc("ai_allow", {
      p_kind: kind,
      p_caller: await callerBucket(request),
      p_per_caller_limit: limits.perCaller,
      p_daily_limit: limits.global,
    });
    if (error) {
      console.error("[ai-budget] counter unavailable:", error.message);
      return true;
    }
    return data !== false;
  } catch (e) {
    console.error("[ai-budget] counter unavailable:", (e as Error).message);
    return true;
  }
}

export function aiBudgetBlocked(): Response {
  return new Response("Today's AI limit has been reached. Please try again tomorrow.", {
    status: 429,
    headers: { "Content-Type": "text/plain", "Cache-Control": "no-store", "Retry-After": "3600" },
  });
}
