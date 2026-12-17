-- GramSetu Feature Migration: Accounts, Before/After Photos, and Resolution Cost Transparency
-- Do NOT edit prior migrations; extends schema & RLS cleanly.

-- 1. Extend profiles for optional email & home village selection
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS village_jurisdiction_id uuid REFERENCES public.jurisdictions(id) ON DELETE SET NULL;

-- 2. Extend grievances status CHECK to include resolved_payment_pending
ALTER TABLE public.grievances
  DROP CONSTRAINT IF EXISTS grievances_status_check;

ALTER TABLE public.grievances
  ADD CONSTRAINT grievances_status_check
  CHECK (
    status IN (
      'open',
      'in_progress',
      'need_info',
      'resolved',
      'resolved_payment_pending',
      'closed',
      'public_disclosure'
    )
  );

-- Allow citizen owner to confirm/reopen their own resolved grievance
CREATE POLICY grievances_update_citizen_verify
  ON public.grievances
  FOR UPDATE
  TO authenticated
  USING (
    citizen_id = auth.uid()
    AND status IN ('resolved', 'resolved_payment_pending')
  )
  WITH CHECK (
    citizen_id = auth.uid()
    AND status IN ('open', 'closed')
  );

-- 3. Before / After Grievance Photos (stored exclusively in private Storage bucket)
CREATE TABLE IF NOT EXISTS public.grievance_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grievance_id uuid NOT NULL REFERENCES public.grievances(id) ON DELETE CASCADE,
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('before', 'after')),
  storage_path text NOT NULL UNIQUE,
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes int NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_grievance_photos_grievance_kind
  ON public.grievance_photos (grievance_id, kind, created_at);

CREATE OR REPLACE FUNCTION public.enforce_grievance_photo_limit()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_count int;
BEGIN
  SELECT count(*) INTO v_count
  FROM public.grievance_photos
  WHERE grievance_id = NEW.grievance_id
    AND kind = NEW.kind;

  IF v_count >= 4 THEN
    RAISE EXCEPTION 'Maximum of 4 % photos per grievance exceeded', NEW.kind;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_grievance_photos_max_four
BEFORE INSERT ON public.grievance_photos
FOR EACH ROW
EXECUTE FUNCTION public.enforce_grievance_photo_limit();

ALTER TABLE public.grievance_photos ENABLE ROW LEVEL SECURITY;

-- Citizens see photos on their own grievances; officers see photos in their jurisdiction/level;
-- admins see all; public readers see photos only when citizen consent_public_identity = true.
CREATE POLICY grievance_photos_select_scoped
  ON public.grievance_photos
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.grievances g
      LEFT JOIN public.profiles p ON p.id = g.citizen_id
      WHERE g.id = grievance_id
        AND (
          g.citizen_id = auth.uid()
          OR public.officer_can_access_grievance(
            g.category_id,
            g.jurisdiction_id,
            g.current_level,
            g.current_officer_id
          )
          OR public.is_admin()
          OR COALESCE(p.consent_public_identity, false) = true
        )
    )
  );

-- Citizens can insert 'before' photos (or reopen photos) on their own grievances;
-- Scoped officers & admins can insert 'after' photos on accessible grievances.
CREATE POLICY grievance_photos_insert_scoped
  ON public.grievance_photos
  FOR INSERT
  TO authenticated
  WITH CHECK (
    uploaded_by = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.grievances g
      WHERE g.id = grievance_id
        AND (
          (kind = 'before' AND g.citizen_id = auth.uid())
          OR (
            kind = 'after'
            AND (
              public.officer_can_access_grievance(
                g.category_id,
                g.jurisdiction_id,
                g.current_level,
                g.current_officer_id
              )
              OR public.is_admin()
            )
          )
        )
    )
  );

-- 4. Grievance Cost Summary (pending is strictly server-computed via STORED column)
CREATE TABLE IF NOT EXISTS public.grievance_costs (
  grievance_id uuid PRIMARY KEY REFERENCES public.grievances(id) ON DELETE CASCADE,
  estimated numeric(14, 2) NOT NULL DEFAULT 0 CHECK (estimated >= 0),
  sanctioned numeric(14, 2) NOT NULL DEFAULT 0 CHECK (sanctioned >= 0),
  spent numeric(14, 2) NOT NULL DEFAULT 0 CHECK (spent >= 0),
  pending numeric(14, 2) GENERATED ALWAYS AS (sanctioned - spent) STORED,
  explanation text,
  closed_pending_reason text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT grievance_costs_overrun_explanation_check CHECK (
    spent <= sanctioned OR length(btrim(COALESCE(explanation, ''))) >= 3
  )
);

ALTER TABLE public.grievance_costs ENABLE ROW LEVEL SECURITY;

CREATE POLICY grievance_costs_select_authorized
  ON public.grievance_costs
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.grievances g
      WHERE g.id = grievance_id
        AND (
          g.citizen_id = auth.uid()
          OR public.officer_can_access_grievance(
            g.category_id,
            g.jurisdiction_id,
            g.current_level,
            g.current_officer_id
          )
          OR public.is_admin()
        )
    )
  );

CREATE POLICY grievance_costs_write_officer_or_admin
  ON public.grievance_costs
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.grievances g
      WHERE g.id = grievance_id
        AND (
          public.officer_can_access_grievance(
            g.category_id,
            g.jurisdiction_id,
            g.current_level,
            g.current_officer_id
          )
          OR public.is_admin()
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.grievances g
      WHERE g.id = grievance_id
        AND (
          public.officer_can_access_grievance(
            g.category_id,
            g.jurisdiction_id,
            g.current_level,
            g.current_officer_id
          )
          OR public.is_admin()
        )
    )
  );

-- 5. Append-only Cost Entries (part-payments & bills; immutable once written)
CREATE TABLE IF NOT EXISTS public.cost_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grievance_id uuid NOT NULL REFERENCES public.grievances(id) ON DELETE CASCADE,
  officer_id uuid REFERENCES public.officers(id) ON DELETE SET NULL,
  amount numeric(14, 2) NOT NULL CHECK (amount >= 0),
  description text NOT NULL CHECK (length(btrim(description)) >= 2),
  receipt_path text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cost_entries_grievance_created
  ON public.cost_entries (grievance_id, created_at ASC);

CREATE OR REPLACE FUNCTION public.prevent_cost_entry_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'cost_entries is append-only; % operations are forbidden', TG_OP;
END;
$$;

CREATE TRIGGER trg_cost_entries_immutable
BEFORE UPDATE OR DELETE ON public.cost_entries
FOR EACH ROW
EXECUTE FUNCTION public.prevent_cost_entry_mutation();

ALTER TABLE public.cost_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY cost_entries_select_authorized
  ON public.cost_entries
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.grievances g
      WHERE g.id = grievance_id
        AND (
          g.citizen_id = auth.uid()
          OR public.officer_can_access_grievance(
            g.category_id,
            g.jurisdiction_id,
            g.current_level,
            g.current_officer_id
          )
          OR public.is_admin()
        )
    )
  );

CREATE POLICY cost_entries_insert_officer_or_admin
  ON public.cost_entries
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.grievances g
      WHERE g.id = grievance_id
        AND (
          public.officer_can_access_grievance(
            g.category_id,
            g.jurisdiction_id,
            g.current_level,
            g.current_officer_id
          )
          OR public.is_admin()
        )
    )
  );

REVOKE UPDATE, DELETE ON public.cost_entries FROM anon, authenticated;

-- 6. Extend public_grievances sanitised view with consent flag and resolved cost summary
-- Still strictly excludes citizen_id, full_name, phone, lat, and lng.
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
  g.supporter_count,
  g.moderation_status,
  g.level_entered_at,
  g.due_at,
  g.sla_paused_at,
  g.public_disclosed_at,
  g.created_at,
  (
    g.moderation_status IN ('clean', 'cleared')
    AND (
      g.status = 'public_disclosure'
      OR g.public_disclosed_at IS NOT NULL
      OR (
        g.current_level = 6
        AND g.status NOT IN ('resolved', 'resolved_payment_pending', 'closed')
        AND g.sla_paused_at IS NULL
        AND g.due_at < now()
      )
    )
  ) AS is_pending_too_long,
  COALESCE(p.consent_public_identity, false) AS consent_public_identity,
  CASE
    WHEN g.status IN ('resolved', 'resolved_payment_pending', 'closed') THEN gc.estimated
    ELSE NULL
  END AS cost_estimated,
  CASE
    WHEN g.status IN ('resolved', 'resolved_payment_pending', 'closed') THEN gc.sanctioned
    ELSE NULL
  END AS cost_sanctioned,
  CASE
    WHEN g.status IN ('resolved', 'resolved_payment_pending', 'closed') THEN gc.spent
    ELSE NULL
  END AS cost_spent,
  CASE
    WHEN g.status IN ('resolved', 'resolved_payment_pending', 'closed') THEN gc.pending
    ELSE NULL
  END AS cost_pending
FROM public.grievances g
JOIN public.categories c ON c.id = g.category_id
LEFT JOIN public.profiles p ON p.id = g.citizen_id
LEFT JOIN public.grievance_costs gc ON gc.grievance_id = g.id
WHERE g.moderation_status <> 'confirmed_abuse';

REVOKE ALL ON public.grievance_photos FROM anon;
REVOKE ALL ON public.grievance_costs FROM anon;
REVOKE ALL ON public.cost_entries FROM anon;
GRANT SELECT ON public.public_grievances TO anon, authenticated;
