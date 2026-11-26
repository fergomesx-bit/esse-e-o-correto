CREATE TYPE public.lead_stage AS ENUM ('novo','qualificado','primeiro_contato','aguardando','respondeu','reuniao','proposta','negociacao','convertido','perdido');
CREATE TYPE public.site_status AS ENUM ('nao_verificado','sem_site_identificado','sem_site_confirmado','possui_site','fora_do_ar','desatualizado');

CREATE TABLE public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  segment text,
  cnpj text,
  country text NOT NULL DEFAULT 'Brasil',
  state text,
  city text,
  neighborhood text,
  postal_code text,
  address text,
  phone text,
  whatsapp text,
  email text,
  instagram text,
  facebook text,
  website text,
  has_google_business boolean NOT NULL DEFAULT false,
  reviews_count integer,
  site_status public.site_status NOT NULL DEFAULT 'nao_verificado',
  site_check_notes text,
  site_checked_at timestamptz,
  source text NOT NULL DEFAULT 'Cadastro manual',
  source_detail text,
  stage public.lead_stage NOT NULL DEFAULT 'novo',
  assignee text,
  notes text,
  do_not_contact boolean NOT NULL DEFAULT false,
  do_not_contact_reason text,
  score integer NOT NULL DEFAULT 0,
  contacted_at timestamptz,
  responded_at timestamptz,
  meeting_at timestamptz,
  converted_at timestamptz,
  last_activity_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  cnpj_norm text GENERATED ALWAYS AS (NULLIF(regexp_replace(coalesce(cnpj,''), '\D', '', 'g'), '')) STORED,
  phone_norm text GENERATED ALWAYS AS (NULLIF(regexp_replace(coalesce(phone,''), '\D', '', 'g'), '')) STORED,
  domain_norm text GENERATED ALWAYS AS (NULLIF(lower(regexp_replace(coalesce(website,''), '^\s*(https?://)?(www\.)?([^/:?#\s]+).*$', '\3')), '')) STORED
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.leads TO authenticated;
GRANT ALL ON public.leads TO service_role;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own leads select" ON public.leads FOR SELECT TO authenticated USING (owner_id = auth.uid());
CREATE POLICY "Own leads insert" ON public.leads FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY "Own leads update" ON public.leads FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY "Own leads delete" ON public.leads FOR DELETE TO authenticated USING (owner_id = auth.uid());

CREATE UNIQUE INDEX leads_unique_cnpj ON public.leads (owner_id, cnpj_norm) WHERE cnpj_norm IS NOT NULL;
CREATE UNIQUE INDEX leads_unique_phone ON public.leads (owner_id, phone_norm) WHERE phone_norm IS NOT NULL;
CREATE UNIQUE INDEX leads_unique_domain ON public.leads (owner_id, domain_norm) WHERE domain_norm IS NOT NULL;
CREATE INDEX leads_owner_stage ON public.leads (owner_id, stage);
CREATE INDEX leads_owner_site ON public.leads (owner_id, site_status);
CREATE INDEX leads_owner_city ON public.leads (owner_id, state, city);

CREATE TABLE public.lead_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'nota',
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lead_activities TO authenticated;
GRANT ALL ON public.lead_activities TO service_role;
ALTER TABLE public.lead_activities ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own activities select" ON public.lead_activities FOR SELECT TO authenticated USING (owner_id = auth.uid());
CREATE POLICY "Own activities insert" ON public.lead_activities FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid() AND EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id AND l.owner_id = auth.uid()));
CREATE POLICY "Own activities update" ON public.lead_activities FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY "Own activities delete" ON public.lead_activities FOR DELETE TO authenticated USING (owner_id = auth.uid());
CREATE INDEX lead_activities_lead ON public.lead_activities (lead_id, created_at DESC);

CREATE TABLE public.lead_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  title text NOT NULL,
  due_date date,
  done boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lead_tasks TO authenticated;
GRANT ALL ON public.lead_tasks TO service_role;
ALTER TABLE public.lead_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own tasks select" ON public.lead_tasks FOR SELECT TO authenticated USING (owner_id = auth.uid());
CREATE POLICY "Own tasks insert" ON public.lead_tasks FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid() AND EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id AND l.owner_id = auth.uid()));
CREATE POLICY "Own tasks update" ON public.lead_tasks FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY "Own tasks delete" ON public.lead_tasks FOR DELETE TO authenticated USING (owner_id = auth.uid());
CREATE INDEX lead_tasks_lead ON public.lead_tasks (lead_id);

-- Opportunity score. Keep in sync with src/lib/score.ts
CREATE OR REPLACE FUNCTION public.compute_lead_score(l public.leads)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT
    (CASE l.site_status
      WHEN 'sem_site_confirmado' THEN 30
      WHEN 'fora_do_ar' THEN 25
      WHEN 'sem_site_identificado' THEN 22
      WHEN 'desatualizado' THEN 18
      ELSE 0 END)
    + (CASE WHEN nullif(trim(l.whatsapp),'') IS NOT NULL THEN 20
            WHEN nullif(trim(l.phone),'') IS NOT NULL THEN 8 ELSE 0 END)
    + (CASE WHEN nullif(trim(l.instagram),'') IS NOT NULL THEN 10 ELSE 0 END)
    + (CASE WHEN nullif(trim(l.email),'') IS NOT NULL THEN 5 ELSE 0 END)
    + (CASE WHEN l.has_google_business OR coalesce(l.reviews_count,0) > 0 THEN 10 ELSE 0 END)
    + (CASE WHEN coalesce(l.reviews_count,0) >= 20 THEN 5 ELSE 0 END)
    + (CASE
        WHEN l.segment IN ('Clínicas de estética','Clínicas odontológicas','Consultórios médicos','Escritórios de advocacia','Imobiliárias','Contabilidades') THEN 15
        WHEN l.segment IN ('Salões de beleza','Barbearias','Academias','Restaurantes','Oficinas') THEN 8
        ELSE 0 END)
$$;

CREATE OR REPLACE FUNCTION public.leads_before_write()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  NEW.score := public.compute_lead_score(NEW);
  IF NEW.stage IN ('primeiro_contato','aguardando','respondeu','reuniao','proposta','negociacao','convertido') AND NEW.contacted_at IS NULL THEN
    NEW.contacted_at := now();
  END IF;
  IF NEW.stage IN ('respondeu','reuniao','proposta','negociacao','convertido') AND NEW.responded_at IS NULL THEN
    NEW.responded_at := now();
  END IF;
  IF NEW.stage IN ('reuniao','proposta','negociacao','convertido') AND NEW.meeting_at IS NULL THEN
    NEW.meeting_at := now();
  END IF;
  IF NEW.stage = 'convertido' AND NEW.converted_at IS NULL THEN
    NEW.converted_at := now();
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER leads_before_write BEFORE INSERT OR UPDATE ON public.leads
FOR EACH ROW EXECUTE FUNCTION public.leads_before_write();

CREATE OR REPLACE FUNCTION public.leads_after_stage_change()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.stage IS DISTINCT FROM OLD.stage THEN
    INSERT INTO public.lead_activities (owner_id, lead_id, kind, content)
    VALUES (NEW.owner_id, NEW.id, 'mudanca_etapa', OLD.stage::text || '→' || NEW.stage::text);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER leads_after_stage_change AFTER UPDATE OF stage ON public.leads
FOR EACH ROW EXECUTE FUNCTION public.leads_after_stage_change();

CREATE OR REPLACE FUNCTION public.activities_touch_lead()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  UPDATE public.leads SET last_activity_at = NEW.created_at WHERE id = NEW.lead_id;
  RETURN NEW;
END $$;
CREATE TRIGGER activities_touch_lead AFTER INSERT ON public.lead_activities
FOR EACH ROW EXECUTE FUNCTION public.activities_touch_lead();

-- Bulk import that skips duplicates instead of failing the whole batch
CREATE OR REPLACE FUNCTION public.import_leads(_rows jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  r jsonb;
  ins integer := 0;
  dup integer := 0;
  bad integer := 0;
BEGIN
  IF jsonb_array_length(_rows) > 1000 THEN
    RAISE EXCEPTION 'Máximo de 1000 linhas por envio';
  END IF;
  FOR r IN SELECT * FROM jsonb_array_elements(_rows) LOOP
    IF nullif(trim(r->>'name'),'') IS NULL THEN
      bad := bad + 1;
      CONTINUE;
    END IF;
    BEGIN
      INSERT INTO public.leads (name, segment, cnpj, country, state, city, neighborhood, postal_code, address,
        phone, whatsapp, email, instagram, facebook, website, has_google_business, reviews_count, source, source_detail, notes)
      VALUES (
        trim(r->>'name'), nullif(trim(r->>'segment'),''), nullif(trim(r->>'cnpj'),''),
        coalesce(nullif(trim(r->>'country'),''),'Brasil'), nullif(trim(r->>'state'),''), nullif(trim(r->>'city'),''),
        nullif(trim(r->>'neighborhood'),''), nullif(trim(r->>'postal_code'),''), nullif(trim(r->>'address'),''),
        nullif(trim(r->>'phone'),''), nullif(trim(r->>'whatsapp'),''), nullif(trim(r->>'email'),''),
        nullif(trim(r->>'instagram'),''), nullif(trim(r->>'facebook'),''), nullif(trim(r->>'website'),''),
        coalesce((r->>'has_google_business')::boolean, false),
        CASE WHEN (r->>'reviews_count') ~ '^\d+$' THEN (r->>'reviews_count')::int ELSE NULL END,
        coalesce(nullif(trim(r->>'source'),''),'Importação CSV'), nullif(trim(r->>'source_detail'),''),
        nullif(trim(r->>'notes'),'')
      );
      ins := ins + 1;
    EXCEPTION WHEN unique_violation THEN
      dup := dup + 1;
    END;
  END LOOP;
  RETURN jsonb_build_object('inserted', ins, 'duplicates', dup, 'invalid', bad);
END $$;
GRANT EXECUTE ON FUNCTION public.import_leads(jsonb) TO authenticated;

-- Aggregated numbers for dashboard and reports (RLS applies: invoker)
CREATE OR REPLACE FUNCTION public.lead_stats()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM leads),
    'sem_site', (SELECT count(*) FROM leads WHERE site_status IN ('sem_site_identificado','sem_site_confirmado')),
    'com_site', (SELECT count(*) FROM leads WHERE site_status = 'possui_site'),
    'desatualizado', (SELECT count(*) FROM leads WHERE site_status IN ('desatualizado','fora_do_ar')),
    'nao_verificado', (SELECT count(*) FROM leads WHERE site_status = 'nao_verificado'),
    'com_whatsapp', (SELECT count(*) FROM leads WHERE nullif(trim(whatsapp),'') IS NOT NULL),
    'com_telefone', (SELECT count(*) FROM leads WHERE nullif(trim(phone),'') IS NOT NULL),
    'nao_contatados', (SELECT count(*) FROM leads WHERE contacted_at IS NULL AND stage <> 'perdido' AND NOT do_not_contact),
    'contatados', (SELECT count(*) FROM leads WHERE contacted_at IS NOT NULL),
    'responderam', (SELECT count(*) FROM leads WHERE responded_at IS NOT NULL),
    'reunioes', (SELECT count(*) FROM leads WHERE meeting_at IS NOT NULL),
    'convertidos', (SELECT count(*) FROM leads WHERE stage = 'convertido'),
    'oportunidade_alta', (SELECT count(*) FROM leads WHERE score >= 60),
    'by_stage', (SELECT coalesce(jsonb_object_agg(stage, c), '{}'::jsonb) FROM (SELECT stage, count(*) c FROM leads GROUP BY stage) s),
    'by_site', (SELECT coalesce(jsonb_object_agg(site_status, c), '{}'::jsonb) FROM (SELECT site_status, count(*) c FROM leads GROUP BY site_status) s),
    'by_segment', (SELECT coalesce(jsonb_agg(jsonb_build_object('label', seg, 'total', c, 'sem_site', ss) ORDER BY c DESC), '[]'::jsonb)
       FROM (SELECT coalesce(segment,'Sem segmento') seg, count(*) c,
             count(*) FILTER (WHERE site_status IN ('sem_site_identificado','sem_site_confirmado')) ss
             FROM leads GROUP BY 1 ORDER BY 2 DESC LIMIT 12) s),
    'by_city', (SELECT coalesce(jsonb_agg(jsonb_build_object('label', cty, 'total', c) ORDER BY c DESC), '[]'::jsonb)
       FROM (SELECT coalesce(city || coalesce('/' || state, ''), 'Sem cidade') cty, count(*) c FROM leads GROUP BY 1 ORDER BY 2 DESC LIMIT 10) s),
    'weekly', (SELECT coalesce(jsonb_agg(jsonb_build_object('week', w, 'novos', n, 'contatos', ct, 'convertidos', cv) ORDER BY w), '[]'::jsonb)
       FROM (
         SELECT to_char(wk, 'YYYY-MM-DD') w,
           (SELECT count(*) FROM leads WHERE date_trunc('week', created_at) = wk) n,
           (SELECT count(*) FROM leads WHERE date_trunc('week', contacted_at) = wk) ct,
           (SELECT count(*) FROM leads WHERE date_trunc('week', converted_at) = wk) cv
         FROM generate_series(date_trunc('week', now()) - interval '7 weeks', date_trunc('week', now()), interval '1 week') wk
       ) s)
  )
$$;
GRANT EXECUTE ON FUNCTION public.lead_stats() TO authenticated;