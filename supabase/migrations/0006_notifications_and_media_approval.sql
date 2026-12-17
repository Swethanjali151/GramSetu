-- GramSetu Notifications, Mock SMS/WhatsApp Delivery Log, and Media Approval Migration

CREATE TABLE IF NOT EXISTS public.in_app_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_role text NOT NULL CHECK (recipient_role IN ('citizen', 'officer', 'dept_admin', 'super_admin')),
  grievance_id uuid REFERENCES public.grievances(id) ON DELETE CASCADE,
  public_code text,
  kind text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_in_app_notifications_recipient
  ON public.in_app_notifications (recipient_id, created_at DESC);

ALTER TABLE public.in_app_notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY in_app_notifications_select_own_or_admin
  ON public.in_app_notifications
  FOR SELECT
  TO authenticated
  USING (recipient_id = auth.uid() OR public.is_admin());

CREATE POLICY in_app_notifications_update_own
  ON public.in_app_notifications
  FOR UPDATE
  TO authenticated
  USING (recipient_id = auth.uid())
  WITH CHECK (recipient_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.notification_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid NOT NULL REFERENCES public.in_app_notifications(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('in_app', 'email', 'sms_mock', 'whatsapp_mock')),
  recipient_address text,
  status text NOT NULL CHECK (status IN ('sent', 'mocked', 'skipped', 'failed')),
  provider_message_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notification_deliveries ENABLE ROW LEVEL SECURITY;

CREATE POLICY notification_deliveries_admin_read
  ON public.notification_deliveries
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- Extend media_alerts for human approval workflow and daily rate limiting
ALTER TABLE public.media_alerts
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'sent', 'rate_limited')),
  ADD COLUMN IF NOT EXISTS approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS recipients_count int NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_media_alerts_status_sent_at
  ON public.media_alerts (status, sent_at);
