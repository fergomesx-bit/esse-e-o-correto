CREATE TABLE public.user_settings (
  owner_id uuid PRIMARY KEY DEFAULT auth.uid(),
  sender_name text,
  company_name text,
  offer_description text,
  signature text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_settings TO authenticated;
GRANT ALL ON public.user_settings TO service_role;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own settings select" ON public.user_settings FOR SELECT TO authenticated USING (owner_id = auth.uid());
CREATE POLICY "Own settings insert" ON public.user_settings FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY "Own settings update" ON public.user_settings FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY "Own settings delete" ON public.user_settings FOR DELETE TO authenticated USING (owner_id = auth.uid());