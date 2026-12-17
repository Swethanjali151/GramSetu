-- GramSetu Hardening Migration:
-- 1. Phone OTP challenges & verified phone tracking
-- 2. Supporter counts & deduplicated supporter table for duplicate handling
-- 3. Abuse/false-complaint moderation status & audit fields

CREATE TABLE IF NOT EXISTS public.phone_otp_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL,
  otp_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts int NOT NULL DEFAULT 0,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_phone_otp_challenges_phone
  ON public.phone_otp_challenges (phone, created_at DESC);

ALTER TABLE public.phone_otp_challenges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.phone_otp_challenges FROM anon, authenticated;

ALTER TABLE public.grievances
  ADD COLUMN IF NOT EXISTS supporter_count int NOT NULL DEFAULT 1 CHECK (supporter_count >= 1),
  ADD COLUMN IF NOT EXISTS moderation_status text NOT NULL DEFAULT 'clean'
    CHECK (moderation_status IN ('clean', 'flagged', 'confirmed_abuse', 'cleared')),
  ADD COLUMN IF NOT EXISTS flagged_reason text,
  ADD COLUMN IF NOT EXISTS flagged_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS flagged_at timestamptz,
  ADD COLUMN IF NOT EXISTS moderated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS moderated_at timestamptz;

CREATE TABLE IF NOT EXISTS public.grievance_supporters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grievance_id uuid NOT NULL REFERENCES public.grievances(id) ON DELETE CASCADE,
  supporter_phone_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (grievance_id, supporter_phone_hash)
);

ALTER TABLE public.grievance_supporters ENABLE ROW LEVEL SECURITY;

CREATE POLICY grievance_supporters_admin_read
  ON public.grievance_supporters
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- Update public_grievances to expose supporter_count and hide confirmed_abuse items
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
        AND g.status NOT IN ('resolved', 'closed')
        AND g.sla_paused_at IS NULL
        AND g.due_at < now()
      )
    )
  ) AS is_pending_too_long
FROM public.grievances g
JOIN public.categories c ON c.id = g.category_id
WHERE g.moderation_status <> 'confirmed_abuse';

-- Prioritize widely-supported complaints first when claiming escalation batches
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
    AND g.moderation_status <> 'confirmed_abuse'
    AND (
      g.due_at < p_now
      OR p_now >= g.level_entered_at + ((g.due_at - g.level_entered_at) * 0.5)
    )
  ORDER BY g.supporter_count DESC, g.due_at ASC
  LIMIT GREATEST(1, LEAST(p_batch_size, 500))
  FOR UPDATE SKIP LOCKED;
END;
$$;
