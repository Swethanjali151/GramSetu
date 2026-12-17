-- GramSetu Core Schema Migration
-- Defines tables, constraints, safe public_code generation, configurable
-- per-category escalation policies, append-only audit triggers, indexes,
-- and the sanitised public_grievances view.

-- 1. Profiles (1:1 with auth.users)
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'citizen' CHECK (role IN ('citizen', 'officer', 'dept_admin', 'super_admin')),
  full_name text NOT NULL,
  phone text,
  preferred_language text NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi', 'te')),
  consent_public_identity boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Departments (multilingual names)
CREATE TABLE public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name_en text NOT NULL,
  name_te text NOT NULL,
  name_hi text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Categories (multilingual names + routing keywords)
CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  name_en text NOT NULL,
  name_te text NOT NULL,
  name_hi text NOT NULL,
  keywords text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Jurisdictions (tree: state -> district -> mandal -> village)
CREATE TABLE public.jurisdictions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid REFERENCES public.jurisdictions(id) ON DELETE RESTRICT,
  type text NOT NULL CHECK (type IN ('village', 'mandal', 'district', 'state')),
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT jurisdictions_no_self_parent CHECK (parent_id IS DISTINCT FROM id)
);

CREATE INDEX idx_jurisdictions_parent_id ON public.jurisdictions (parent_id);
CREATE INDEX idx_jurisdictions_type_parent ON public.jurisdictions (type, parent_id);

-- 5. Officers (level 1..4 department hierarchy + separate minister_office / cm_office rows)
CREATE TABLE public.officers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  department_id uuid REFERENCES public.departments(id) ON DELETE RESTRICT,
  jurisdiction_id uuid NOT NULL REFERENCES public.jurisdictions(id) ON DELETE RESTRICT,
  level int NOT NULL CHECK (level BETWEEN 1 AND 6),
  designation text NOT NULL,
  email text NOT NULL,
  office_type text NOT NULL DEFAULT 'officer' CHECK (office_type IN ('officer', 'minister_office', 'cm_office')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT officers_level_office_type_check CHECK (
    (office_type = 'officer' AND level BETWEEN 1 AND 4 AND department_id IS NOT NULL)
    OR (office_type = 'minister_office' AND level = 5)
    OR (office_type = 'cm_office' AND level = 6)
  )
);

CREATE INDEX idx_officers_profile_id ON public.officers (profile_id);
CREATE INDEX idx_officers_routing ON public.officers (department_id, jurisdiction_id, level);

-- 6. Escalation Policies (configurable per category & level, defaults 7/7/7/45/60/30)
CREATE TABLE public.escalation_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  level int NOT NULL CHECK (level BETWEEN 1 AND 6),
  sla_days int NOT NULL CHECK (sla_days > 0),
  notes text,
  UNIQUE (category_id, level)
);

CREATE OR REPLACE FUNCTION public.seed_default_escalation_policies()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.escalation_policies (category_id, level, sla_days, notes)
  VALUES
    (NEW.id, 1, 7, 'Default Level 1 field officer SLA'),
    (NEW.id, 2, 7, 'Default Level 2 officer SLA'),
    (NEW.id, 3, 7, 'Default Level 3 officer SLA'),
    (NEW.id, 4, 45, 'Default Head of Department SLA'),
    (NEW.id, 5, 60, 'Default Minister office SLA'),
    (NEW.id, 6, 30, 'Default Chief Minister office SLA')
  ON CONFLICT (category_id, level) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_categories_seed_escalation_policies
AFTER INSERT ON public.categories
FOR EACH ROW
EXECUTE FUNCTION public.seed_default_escalation_policies();

-- 7. Grievances
CREATE SEQUENCE IF NOT EXISTS public.grievance_public_code_seq
  START WITH 1
  INCREMENT BY 1
  NO MINVALUE
  NO MAXVALUE
  CACHE 1;

CREATE TABLE public.grievances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_code text NOT NULL,
  citizen_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  jurisdiction_id uuid NOT NULL REFERENCES public.jurisdictions(id) ON DELETE RESTRICT,
  title text NOT NULL,
  description text NOT NULL,
  language text NOT NULL CHECK (language IN ('en', 'hi', 'te')),
  photo_urls text[] NOT NULL DEFAULT '{}',
  lat double precision,
  lng double precision,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'need_info', 'resolved', 'closed')),
  current_level int NOT NULL DEFAULT 1 CHECK (current_level BETWEEN 1 AND 6),
  current_officer_id uuid REFERENCES public.officers(id) ON DELETE SET NULL,
  level_entered_at timestamptz NOT NULL DEFAULT now(),
  due_at timestamptz NOT NULL,
  sla_paused_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Required indexes (including unique index backing public_code)
CREATE UNIQUE INDEX idx_grievances_public_code ON public.grievances (public_code);
ALTER TABLE public.grievances
  ADD CONSTRAINT grievances_public_code_key UNIQUE USING INDEX idx_grievances_public_code;

CREATE INDEX idx_grievances_status_due_at ON public.grievances (status, due_at);
CREATE INDEX idx_grievances_current_officer_id ON public.grievances (current_officer_id);
CREATE INDEX idx_grievances_citizen_id ON public.grievances (citizen_id);

-- Safely generate GS-YYYY-NNNNNN public_code and default due_at from DB escalation_policies
CREATE OR REPLACE FUNCTION public.prepare_grievance_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seq bigint;
  v_year text;
  v_sla_days int;
BEGIN
  IF NEW.created_at IS NULL THEN
    NEW.created_at := now();
  END IF;

  IF NEW.level_entered_at IS NULL THEN
    NEW.level_entered_at := NEW.created_at;
  END IF;

  IF NEW.public_code IS NULL OR btrim(NEW.public_code) = '' THEN
    v_seq := nextval('public.grievance_public_code_seq');
    v_year := to_char(NEW.created_at AT TIME ZONE 'UTC', 'YYYY');
    NEW.public_code := 'GS-' || v_year || '-' || lpad(v_seq::text, 6, '0');
  END IF;

  IF NEW.due_at IS NULL THEN
    SELECT ep.sla_days
      INTO v_sla_days
      FROM public.escalation_policies ep
     WHERE ep.category_id = NEW.category_id
       AND ep.level = NEW.current_level;

    IF v_sla_days IS NULL THEN
      RAISE EXCEPTION 'Missing escalation_policies row for category % and level %',
        NEW.category_id, NEW.current_level;
    END IF;

    NEW.due_at := NEW.level_entered_at + make_interval(days => v_sla_days);
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_grievances_prepare_insert
BEFORE INSERT ON public.grievances
FOR EACH ROW
EXECUTE FUNCTION public.prepare_grievance_insert();

-- 8. Grievance Events (append-only audit log)
CREATE TABLE public.grievance_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grievance_id uuid NOT NULL REFERENCES public.grievances(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (
    type IN (
      'created',
      'routed',
      'assigned',
      'status_change',
      'comment',
      'escalated',
      'reminder',
      'media_alert',
      'resolved',
      'reopened'
    )
  ),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  from_level int CHECK (from_level IS NULL OR from_level BETWEEN 1 AND 6),
  to_level int CHECK (to_level IS NULL OR to_level BETWEEN 1 AND 6),
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_grievance_events_grievance_id ON public.grievance_events (grievance_id, created_at);

CREATE OR REPLACE FUNCTION public.prevent_grievance_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'grievance_events is append-only; % operations are forbidden', TG_OP;
END;
$$;

CREATE TRIGGER trg_grievance_events_immutable
BEFORE UPDATE OR DELETE ON public.grievance_events
FOR EACH ROW
EXECUTE FUNCTION public.prevent_grievance_event_mutation();

-- 9. Media Contacts (opted-in media recipients)
CREATE TABLE public.media_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  opted_in boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 10. Media Alerts (factual disclosure log)
CREATE TABLE public.media_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grievance_id uuid NOT NULL REFERENCES public.grievances(id) ON DELETE CASCADE,
  sent_at timestamptz NOT NULL DEFAULT now(),
  payload jsonb NOT NULL
);

CREATE INDEX idx_media_alerts_grievance_id ON public.media_alerts (grievance_id, sent_at);

-- 11. Sanitised Public View (excludes citizen_id, phone, full_name, lat, lng)
CREATE OR REPLACE VIEW public.public_grievances AS
WITH RECURSIVE jurisdiction_ancestors AS (
  SELECT
    j.id AS origin_id,
    j.id AS ancestor_id,
    j.parent_id,
    j.type,
    j.name
  FROM public.jurisdictions j
  UNION ALL
  SELECT
    ja.origin_id,
    parent.id AS ancestor_id,
    parent.parent_id,
    parent.type,
    parent.name
  FROM jurisdiction_ancestors ja
  JOIN public.jurisdictions parent ON parent.id = ja.parent_id
)
SELECT
  g.id,
  g.public_code,
  g.category_id,
  c.name_en AS category_name_en,
  c.name_te AS category_name_te,
  c.name_hi AS category_name_hi,
  g.jurisdiction_id,
  (
    SELECT ja.name
    FROM jurisdiction_ancestors ja
    WHERE ja.origin_id = g.jurisdiction_id AND ja.type = 'mandal'
    LIMIT 1
  ) AS mandal_name,
  (
    SELECT ja.name
    FROM jurisdiction_ancestors ja
    WHERE ja.origin_id = g.jurisdiction_id AND ja.type = 'district'
    LIMIT 1
  ) AS district_name,
  g.title,
  g.language,
  g.status,
  g.current_level,
  g.level_entered_at,
  g.due_at,
  g.sla_paused_at,
  g.created_at,
  (
    g.current_level = 6
    AND g.status NOT IN ('resolved', 'closed')
    AND g.sla_paused_at IS NULL
    AND g.due_at < now()
  ) AS is_pending_too_long
FROM public.grievances g
JOIN public.categories c ON c.id = g.category_id;
