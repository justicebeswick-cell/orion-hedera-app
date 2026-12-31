CREATE TABLE public.wallet_email_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  public_key text NOT NULL CHECK (public_key ~ '^[0-9a-f]{64,66}$'),
  account_id text CHECK (account_id IS NULL OR account_id ~ '^[0-9]+\.[0-9]+\.[0-9]+$'),
  backup text CHECK (backup IS NULL OR octet_length(backup) <= 8192),
  backup_saved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, public_key)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.wallet_email_links TO authenticated;
GRANT ALL ON public.wallet_email_links TO service_role;

ALTER TABLE public.wallet_email_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners read their wallet links" ON public.wallet_email_links
  FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Owners add their wallet links" ON public.wallet_email_links
  FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners change their wallet links" ON public.wallet_email_links
  FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners delete their wallet links" ON public.wallet_email_links
  FOR DELETE TO authenticated USING (user_id = (select auth.uid()));