-- GramSetu Escalation Engine State, Idempotency & Locking Migration
-- Adds public_disclosure status, resolution timestamps, idempotency keys,
-- unique media alert constraint (no auto-spam), and SELECT ... FOR UPDATE SKIP LOCKED
-- batch claiming RPC for pg_cron / Vercel cron workers.

-- 1. Extend grievances for public_disclosure, resolution window, and admin fallback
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
      'closed',
      'public_disclosure'
    )
  );

ALTER TABLE public.grievances
  ADD COLUMN IF NOT EXISTS resolved_at timestamptz,
  ADD COLUMN IF NOT EXISTS public_disclosed_at timestamptz,
  ADD COLUMN IF NOT EXISTS fallback_admin_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

-- 2. Add idempotency_key on grievance_events (unique when non-null)
ALTER TABLE public.grievance_events
  ADD COLUMN IF NOT EXISTS idempotency_key text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_grievance_events_idempotency_key
  ON public.grievance_events (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- 3. Prevent duplicate media alert drafts for the same grievance (never auto-spam)
CREATE UNIQUE INDEX IF NOT EXISTS idx_media_alerts_unique_grievance
  ON public.media_alerts (grievance_id);

-- 4. Update public_grievances view to reflect public_disclosure status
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
  g.public_disclosed_at,
  g.created_at,
  (
    g.status = 'public_disclosure'
    OR g.public_disclosed_at IS NOT NULL
    OR (
      g.current_level = 6
      AND g.status NOT IN ('resolved', 'closed')
      AND g.sla_paused_at IS NULL
      AND g.due_at < now()
    )
  ) AS is_pending_too_long
FROM public.grievances g
JOIN public.categories c ON c.id = g.category_id;

-- 5. Batch claim helper using SELECT ... FOR UPDATE SKIP LOCKED
-- Returns active non-paused grievances due for reminders or escalation,
-- ordered oldest due_at first so concurrent cron runners never double-claim rows.
CREATE OR REPLACE FUNCTION public.claim_escalation_batch(
  p_batch_size int DEFAULT 50,
  p_now timestamptz DEFAULT now()
)
RETURNS SETOF public.grievances
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT g.*
  FROM public.grievances g
  WHERE g.status IN ('open', 'in_progress')
    AND g.sla_paused_at IS NULL
    AND (
      g.due_at < p_now
      OR p_now >= g.level_entered_at + ((g.due_at - g.level_entered_at) * 0.5)
    )
  ORDER BY g.due_at ASC
  LIMIT GREATEST(1, LEAST(p_batch_size, 500))
  FOR UPDATE SKIP LOCKED;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_escalation_batch(int, timestamptz) FROM PUBLIC, anon, authenticated;
