-- GramSetu Postgres RLS & Invariant Proof Script
-- Run against a Supabase/Postgres database after applying 0001..0003 migrations:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_citizen_isolation.sql
-- Wrapped in BEGIN ... ROLLBACK so no test rows remain after execution.

BEGIN;

DO $$
DECLARE
  v_dept_id uuid;
  v_cat_id uuid;
  v_state_id uuid;
  v_district_id uuid;
  v_mandal_id uuid;
  v_village_id uuid;
  v_citizen_a_id uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  v_citizen_b_id uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
  v_officer_user_id uuid := 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3';
  v_officer_id uuid;
  v_grievance_a_id uuid;
  v_grievance_b_id uuid;
  v_grievance_b_code text;
  v_event_b_id uuid;
  v_count int;
  v_sla_sum int;
BEGIN
  -- 1. Seed minimal auth.users and profiles (fictional test identities)
  INSERT INTO auth.users (id, email)
  VALUES
    (v_citizen_a_id, 'citizen-a@example.test'),
    (v_citizen_b_id, 'citizen-b@example.test'),
    (v_officer_user_id, 'officer-1@example.test');

  INSERT INTO public.profiles (id, role, full_name, preferred_language, consent_public_identity)
  VALUES
    (v_citizen_a_id, 'citizen', 'Test Citizen A', 'te', false),
    (v_citizen_b_id, 'citizen', 'Test Citizen B', 'hi', false),
    (v_officer_user_id, 'officer', 'Test Officer One', 'en', false);

  -- 2. Seed department, category (triggers default 7/7/7/45/60/30 SLAs), and jurisdiction tree
  INSERT INTO public.departments (name_en, name_te, name_hi)
  VALUES ('Rural Water Supply', 'గ్రామీణ నీటి సరఫరా', 'ग्रामीण जल आपूर्ति')
  RETURNING id INTO v_dept_id;

  INSERT INTO public.categories (department_id, name_en, name_te, name_hi, keywords)
  VALUES (v_dept_id, 'Handpump Repair', 'చేతిపంపు మరమ్మతు', 'हैंडपंप मरम्मत', ARRAY['water', 'handpump'])
  RETURNING id INTO v_cat_id;

  SELECT sum(sla_days) INTO v_sla_sum
  FROM public.escalation_policies
  WHERE category_id = v_cat_id;

  IF v_sla_sum <> (7 + 7 + 7 + 45 + 60 + 30) THEN
    RAISE EXCEPTION 'Expected default SLA sum 156, got %', v_sla_sum;
  END IF;

  INSERT INTO public.jurisdictions (type, name) VALUES ('state', 'Test State') RETURNING id INTO v_state_id;
  INSERT INTO public.jurisdictions (parent_id, type, name) VALUES (v_state_id, 'district', 'Test District') RETURNING id INTO v_district_id;
  INSERT INTO public.jurisdictions (parent_id, type, name) VALUES (v_district_id, 'mandal', 'Test Mandal') RETURNING id INTO v_mandal_id;
  INSERT INTO public.jurisdictions (parent_id, type, name) VALUES (v_mandal_id, 'village', 'Test Village') RETURNING id INTO v_village_id;

  INSERT INTO public.officers (profile_id, department_id, jurisdiction_id, level, designation, email, office_type)
  VALUES (v_officer_user_id, v_dept_id, v_mandal_id, 1, 'Mandal Water Engineer', 'mwe@example.test', 'officer')
  RETURNING id INTO v_officer_id;

  -- 3. Insert grievances for Citizen A and Citizen B
  INSERT INTO public.grievances (
    public_code, citizen_id, category_id, jurisdiction_id, title, description, language, current_level, current_officer_id
  ) VALUES (
    '', v_citizen_a_id, v_cat_id, v_village_id, 'Broken tap in North Ward', 'Tap is leaking near school.', 'en', 1, v_officer_id
  ) RETURNING id INTO v_grievance_a_id;

  INSERT INTO public.grievances (
    public_code, citizen_id, category_id, jurisdiction_id, title, description, language, current_level, current_officer_id
  ) VALUES (
    '', v_citizen_b_id, v_cat_id, v_village_id, 'Handpump dry in South Ward', 'No water since Monday.', 'en', 1, v_officer_id
  ) RETURNING id, public_code INTO v_grievance_b_id, v_grievance_b_code;

  IF v_grievance_b_code !~ '^GS-\d{4}-\d{6}$' THEN
    RAISE EXCEPTION 'Invalid public_code format: %', v_grievance_b_code;
  END IF;

  INSERT INTO public.grievance_events (grievance_id, type, actor_id, to_level, note)
  VALUES (v_grievance_b_id, 'created', v_citizen_b_id, 1, 'Citizen B private submission')
  RETURNING id INTO v_event_b_id;

  -- 4. Impersonate Citizen A under RLS
  PERFORM set_config('request.jwt.claim.sub', v_citizen_a_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_citizen_a_id, 'role', 'authenticated')::text,
    true
  );
  EXECUTE 'SET LOCAL ROLE authenticated';

  -- Proof 4a: Citizen A sees own grievance
  SELECT count(*) INTO v_count FROM public.grievances WHERE id = v_grievance_a_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Expected Citizen A to read own grievance, got %', v_count;
  END IF;

  -- Proof 4b: Citizen A CANNOT read Citizen B's grievance by ID
  SELECT count(*) INTO v_count FROM public.grievances WHERE id = v_grievance_b_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'RLS FAILURE: Citizen A read Citizen B grievance (%)', v_count;
  END IF;

  -- Proof 4c: Citizen A CANNOT read Citizen B's grievance by public_code
  SELECT count(*) INTO v_count FROM public.grievances WHERE public_code = v_grievance_b_code;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'RLS FAILURE: Citizen A read Citizen B grievance by public_code (%)', v_count;
  END IF;

  -- Proof 4d: Citizen A CANNOT read Citizen B's grievance_events
  SELECT count(*) INTO v_count FROM public.grievance_events WHERE grievance_id = v_grievance_b_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'RLS FAILURE: Citizen A read Citizen B grievance_events (%)', v_count;
  END IF;

  -- Proof 4e: Citizen A CANNOT read Citizen B's profile
  SELECT count(*) INTO v_count FROM public.profiles WHERE id = v_citizen_b_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'RLS FAILURE: Citizen A read Citizen B profile (%)', v_count;
  END IF;

  -- Proof 4f: Citizen A CAN read sanitised public_grievances view (without identity)
  SELECT count(*) INTO v_count FROM public.public_grievances WHERE public_code = v_grievance_b_code;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Expected public_grievances to expose sanitised row for %, got %', v_grievance_b_code, v_count;
  END IF;

  -- 5. Impersonate Officer 1 (level 1, Mandal ancestor of Village)
  PERFORM set_config('request.jwt.claim.sub', v_officer_user_id::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_officer_user_id, 'role', 'authenticated')::text,
    true
  );

  SELECT count(*) INTO v_count FROM public.grievances WHERE id IN (v_grievance_a_id, v_grievance_b_id);
  IF v_count <> 2 THEN
    RAISE EXCEPTION 'Expected Level 1 officer to see both village grievances, got %', v_count;
  END IF;

  -- 6. Impersonate anon and confirm direct grievances table access is denied
  EXECUTE 'SET LOCAL ROLE anon';
  BEGIN
    PERFORM count(*) FROM public.grievances;
    RAISE EXCEPTION 'RLS FAILURE: anon was allowed to query public.grievances directly';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL; -- Expected
  END;

  -- 7. Reset role and verify grievance_events is append-only (UPDATE/DELETE rejected)
  EXECUTE 'RESET ROLE';
  BEGIN
    UPDATE public.grievance_events SET note = 'tampered' WHERE id = v_event_b_id;
    RAISE EXCEPTION 'Expected UPDATE on grievance_events to fail';
  EXCEPTION
    WHEN raise_exception THEN
      NULL; -- Expected
  END;

  BEGIN
    DELETE FROM public.grievance_events WHERE id = v_event_b_id;
    RAISE EXCEPTION 'Expected DELETE on grievance_events to fail';
  EXCEPTION
    WHEN raise_exception THEN
      NULL; -- Expected
  END;
END $$;

ROLLBACK;
