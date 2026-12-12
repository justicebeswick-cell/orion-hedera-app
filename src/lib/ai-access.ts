import { supabase } from "@/integrations/supabase/client";

/** Attach only a Cloud Auth session; never wallet keys, codes or recovery. */
export async function aiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("Sign in to use Orion AI. Your wallet stays unchanged.");
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${data.session.access_token}`);
  return fetch(input, { ...init, headers });
}