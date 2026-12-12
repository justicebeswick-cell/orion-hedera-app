import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { Button } from "@/components/ui/button";

const Identity = createContext<{ ready: boolean; signedIn: boolean }>({ ready: false, signedIn: false });

export function AiAccessProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState({ ready: false, signedIn: false });
  useEffect(() => {
    let active = true;
    const verify = async () => {
      const { data, error } = await supabase.auth.getUser();
      if (active) setState({ ready: true, signedIn: !error && !!data.user && !data.user.is_anonymous && !!data.user.email_confirmed_at });
    };
    void verify();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") setState({ ready: true, signedIn: false });
      else if (event === "SIGNED_IN" || event === "USER_UPDATED") void verify();
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);
  return <Identity.Provider value={state}>{children}</Identity.Provider>;
}

export function AiAccess({ children }: { children: ReactNode }) {
  const { ready, signedIn } = useContext(Identity);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const signIn = async (provider: "google" | "lovable") => {
    setBusy(true); setError("");
    try {
      const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: `${window.location.origin}/studio` });
      if (result.error) setError("Sign-in could not finish. Please try again.");
    } catch { setError("Sign-in could not finish. Please try again."); }
    finally { setBusy(false); }
  };
  if (!ready) return <p role="status" className="py-5 text-sm text-muted-foreground">Checking AI access…</p>;
  if (signedIn) return <><div className="mb-4 flex items-center justify-between gap-3 text-xs text-muted-foreground"><span>AI access verified</span><Button variant="ghost" size="sm" onClick={() => supabase.auth.signOut()}>Sign out of AI</Button></div>{children}</>;
  return <section className="panel my-5 space-y-4 p-5" aria-label="AI sign-in">
    <h2 className="text-xl font-medium">Sign in to use Orion AI</h2>
    <p className="text-sm leading-relaxed text-muted-foreground">Verified access protects paid AI features. This is separate from your wallet: no keys, device codes or recovery words are needed. Your wallet and saved chats stay on this device.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <Button variant="outline" disabled={busy} onClick={() => signIn("google")} style={{ background: "#131314", borderColor: "#8E918F", color: "#E3E3E3", gap: 10, fontSize: 14, fontWeight: 500 }}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
        Continue with Google
      </Button>
      <Button variant="outline" disabled={busy} onClick={() => signIn("lovable")}><LovableMark className="size-[18px]" />Continue with Lovable</Button>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </section>;
}