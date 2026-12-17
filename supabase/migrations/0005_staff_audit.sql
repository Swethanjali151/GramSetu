-- GramSetu Staff Audit & Photo Proof Migration
-- Adds attachment_urls for officer comment/resolution photo proof on grievance_events
-- and an append-only sla_policy_audit_logs table for audited SLA changes.

ALTER TABLE public.grievance_events
  ADD COLUMN IF NOT EXISTS attachment_urls text[] NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS public.sla_policy_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  level int NOT NULL CHECK (level BETWEEN 1 AND 6),
  old_sla_days int NOT NULL,
  new_sla_days int NOT NULL CHECK (new_sla_days > 0),
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sla_policy_audit_category
  ON public.sla_policy_audit_logs (category_id, created_at DESC);

ALTER TABLE public.sla_policy_audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY sla_policy_audit_select_admin
  ON public.sla_policy_audit_logs
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY sla_policy_audit_insert_admin
  ON public.sla_policy_audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

REVOKE UPDATE, DELETE ON public.sla_policy_audit_logs FROM anon, authenticated;

CREATE TRIGGER trg_sla_policy_audit_immutable
BEFORE UPDATE OR DELETE ON public.sla_policy_audit_logs
FOR EACH ROW
EXECUTE FUNCTION public.prevent_grievance_event_mutation();
