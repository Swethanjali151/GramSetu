-- GramSetu Private Media Storage Bucket & RLS Migration
-- Enforces private storage for citizen/officer photos and payment receipts;
-- never uses public bucket URLs (media is served exclusively via short-lived signed URLs).

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'grievance-media',
  'grievance-media',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

-- Helper to authorize private storage reads by grievance ownership, officer jurisdiction, or consent
CREATE OR REPLACE FUNCTION public.can_read_grievance_storage_object(object_path text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.grievance_photos gp
    JOIN public.grievances g ON g.id = gp.grievance_id
    LEFT JOIN public.profiles p ON p.id = g.citizen_id
    WHERE gp.storage_path = object_path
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
  OR EXISTS (
    SELECT 1
    FROM public.cost_entries ce
    JOIN public.grievances g ON g.id = ce.grievance_id
    WHERE ce.receipt_path = object_path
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
  );
$$;

-- Storage objects policies on private bucket 'grievance-media'
DROP POLICY IF EXISTS grievance_media_select_scoped ON storage.objects;
CREATE POLICY grievance_media_select_scoped
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'grievance-media'
    AND public.can_read_grievance_storage_object(name)
  );

DROP POLICY IF EXISTS grievance_media_insert_authenticated ON storage.objects;
CREATE POLICY grievance_media_insert_authenticated
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'grievance-media'
    AND owner = auth.uid()
  );

DROP POLICY IF EXISTS grievance_media_no_delete_for_users ON storage.objects;
CREATE POLICY grievance_media_no_delete_for_users
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (public.is_admin());
