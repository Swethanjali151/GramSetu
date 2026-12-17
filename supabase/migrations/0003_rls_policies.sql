-- GramSetu Row-Level Security (RLS) Policies Migration
-- Enforces strict tenant/citizen privacy, level+jurisdiction officer scoping,
-- admin visibility, append-only audit logs, and sanitised public view access.

-- ---------------------------------------------------------------------------
-- Helper Functions (SECURITY DEFINER to avoid recursive RLS lookups)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.role
  FROM public.profiles p
  WHERE p.id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() IN ('dept_admin', 'super_admin'), false);
$$;

CREATE OR REPLACE FUNCTION public.is_jurisdiction_descendant(
  ancestor_id uuid,
  descendant_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH RECURSIVE tree AS (
    SELECT j.id, j.parent_id
    FROM public.jurisdictions j
    WHERE j.id = descendant_id
    UNION ALL
    SELECT parent.id, parent.parent_id
    FROM public.jurisdictions parent
    JOIN tree t ON t.parent_id = parent.id
  )
  SELECT EXISTS (
    SELECT 1
    FROM tree
    WHERE id = ancestor_id
  );
$$;

CREATE OR REPLACE FUNCTION public.officer_can_access_grievance(
  g_category_id uuid,
  g_jurisdiction_id uuid,
  g_current_level int,
  g_current_officer_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.officers o
    WHERE o.profile_id = auth.uid()
      AND o.level = g_current_level
      AND (
        o.id = g_current_officer_id
        OR (
          public.is_jurisdiction_descendant(o.jurisdiction_id, g_jurisdiction_id)
          AND (
            o.department_id IS NULL
            OR EXISTS (
              SELECT 1
              FROM public.categories c
              WHERE c.id = g_category_id
                AND c.department_id = o.department_id
            )
          )
        )
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- Enable RLS on all domain tables
-- ---------------------------------------------------------------------------

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jurisdictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.officers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.escalation_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grievances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grievance_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_alerts ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 1. profiles
-- ---------------------------------------------------------------------------

CREATE POLICY profiles_select_own_or_admin
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_admin());

CREATE POLICY profiles_insert_self_citizen
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (id = auth.uid() AND role = 'citizen')
    OR public.current_user_role() = 'super_admin'
  );

CREATE POLICY profiles_update_own_or_super_admin
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (id = auth.uid() OR public.current_user_role() = 'super_admin')
  WITH CHECK (
    (id = auth.uid() AND role = public.current_user_role())
    OR public.current_user_role() = 'super_admin'
  );

-- ---------------------------------------------------------------------------
-- 2. Reference tables: departments, categories, jurisdictions, escalation_policies
-- ---------------------------------------------------------------------------

CREATE POLICY departments_select_public
  ON public.departments
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY departments_admin_write
  ON public.departments
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY categories_select_public
  ON public.categories
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY categories_admin_write
  ON public.categories
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY jurisdictions_select_public
  ON public.jurisdictions
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY jurisdictions_admin_write
  ON public.jurisdictions
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY escalation_policies_select_public
  ON public.escalation_policies
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY escalation_policies_admin_write
  ON public.escalation_policies
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ---------------------------------------------------------------------------
-- 3. officers
-- ---------------------------------------------------------------------------

CREATE POLICY officers_select_own_or_admin
  ON public.officers
  FOR SELECT
  TO authenticated
  USING (profile_id = auth.uid() OR public.is_admin());

CREATE POLICY officers_admin_write
  ON public.officers
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ---------------------------------------------------------------------------
-- 4. grievances
-- ---------------------------------------------------------------------------

-- Citizens see only their own grievances in full
CREATE POLICY grievances_select_citizen_own
  ON public.grievances
  FOR SELECT
  TO authenticated
  USING (citizen_id = auth.uid());

-- Officers see grievances at their level and jurisdiction
CREATE POLICY grievances_select_officer_assigned
  ON public.grievances
  FOR SELECT
  TO authenticated
  USING (
    public.officer_can_access_grievance(
      category_id,
      jurisdiction_id,
      current_level,
      current_officer_id
    )
  );

-- Admins see all grievances
CREATE POLICY grievances_select_admin_all
  ON public.grievances
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- Authenticated citizens can create grievances only for themselves
CREATE POLICY grievances_insert_citizen_own
  ON public.grievances
  FOR INSERT
  TO authenticated
  WITH CHECK (citizen_id = auth.uid());

-- Officers at matching level/jurisdiction and admins can update grievance state
CREATE POLICY grievances_update_officer_or_admin
  ON public.grievances
  FOR UPDATE
  TO authenticated
  USING (
    public.officer_can_access_grievance(
      category_id,
      jurisdiction_id,
      current_level,
      current_officer_id
    )
    OR public.is_admin()
  )
  WITH CHECK (public.is_admin() OR public.current_user_role() = 'officer');

-- ---------------------------------------------------------------------------
-- 5. grievance_events (append-only: SELECT + INSERT only, no UPDATE/DELETE)
-- ---------------------------------------------------------------------------

CREATE POLICY grievance_events_select_via_grievance
  ON public.grievance_events
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.grievances g
      WHERE g.id = grievance_id
    )
  );

CREATE POLICY grievance_events_insert_authorized
  ON public.grievance_events
  FOR INSERT
  TO authenticated
  WITH CHECK (
    actor_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.grievances g
      WHERE g.id = grievance_id
    )
  );

REVOKE UPDATE, DELETE ON public.grievance_events FROM anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. media_contacts & media_alerts
-- ---------------------------------------------------------------------------

CREATE POLICY media_contacts_admin_only
  ON public.media_contacts
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY media_alerts_admin_read
  ON public.media_alerts
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY media_alerts_admin_insert
  ON public.media_alerts
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

-- ---------------------------------------------------------------------------
-- 7. Sanitised Public View Grants
-- ---------------------------------------------------------------------------
-- public.public_grievances runs with view-owner privileges (security_invoker = false)
-- so anonymous and authenticated callers can query public tracking info while
-- direct SELECT on public.grievances remains blocked for anon and other citizens.

REVOKE ALL ON public.grievances FROM anon;
GRANT SELECT ON public.public_grievances TO anon, authenticated;
