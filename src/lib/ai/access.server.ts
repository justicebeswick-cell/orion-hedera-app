import { createClient } from "@supabase/supabase-js";

/** Verify identity with Cloud Auth before any paid model or mirror work. */
export async function requireAiUser(request: Request): Promise<Response | null> {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ") || header.length <= 7) return denied();
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return Response.json({ error: "AI sign-in is temporarily unavailable." }, { status: 503 });
  try {
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const { data, error } = await client.auth.getUser(header.slice(7));
    if (error || !data.user || data.user.is_anonymous || !data.user.email_confirmed_at) return denied();
    return null;
  } catch { return denied(); }
}

function denied() {
  return Response.json({ error: "Sign in to use Orion AI. Your wallet stays unchanged." }, { status: 401, headers: { "Cache-Control": "no-store" } });
}