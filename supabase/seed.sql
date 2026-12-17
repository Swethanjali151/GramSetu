-- GramSetu Fictional Seed Data
-- 100% FICTIONAL: 1 state, 2 districts, 4 mandals, 10 villages, 6 departments,
-- 5-6 officer levels per department (including Minister's & CM's offices),
-- configurable 7/7/7/45/60/30 escalation policies, 3 opted-in media contacts,
-- and 40 realistic sample grievances across all statuses and levels.

-- 1. Jurisdictions Tree (1 State -> 2 Districts -> 4 Mandals -> 10 Villages)
INSERT INTO public.jurisdictions (id, parent_id, type, name)
VALUES
  ('10000000-0000-4000-8000-000000000001', NULL, 'state', 'Dakshinaprastha (Fictional State)'),
  ('10000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000001', 'district', 'Nallamala Valley District'),
  ('10000000-0000-4000-8000-000000000020', '10000000-0000-4000-8000-000000000001', 'district', 'Godavari Plains District'),
  ('10000000-0000-4000-8000-000000000100', '10000000-0000-4000-8000-000000000010', 'mandal', 'Kothapalle Mandal'),
  ('10000000-0000-4000-8000-000000000200', '10000000-0000-4000-8000-000000000010', 'mandal', 'Peddavoora Mandal'),
  ('10000000-0000-4000-8000-000000000300', '10000000-0000-4000-8000-000000000020', 'mandal', 'Ramavaram Mandal'),
  ('10000000-0000-4000-8000-000000000400', '10000000-0000-4000-8000-000000000020', 'mandal', 'Suryapeta Rural Mandal'),
  ('10000000-0000-4000-8000-000000001001', '10000000-0000-4000-8000-000000000100', 'village', 'Chintalapudi Village'),
  ('10000000-0000-4000-8000-000000001002', '10000000-0000-4000-8000-000000000100', 'village', 'Vempalle Village'),
  ('10000000-0000-4000-8000-000000001003', '10000000-0000-4000-8000-000000000100', 'village', 'Narasapuram Village'),
  ('10000000-0000-4000-8000-000000001004', '10000000-0000-4000-8000-000000000200', 'village', 'Mallepalle Village'),
  ('10000000-0000-4000-8000-000000001005', '10000000-0000-4000-8000-000000000200', 'village', 'Gurrampode Village'),
  ('10000000-0000-4000-8000-000000001006', '10000000-0000-4000-8000-000000000200', 'village', 'Ananthagiri Village'),
  ('10000000-0000-4000-8000-000000001007', '10000000-0000-4000-8000-000000000300', 'village', 'Kovvurupadu Village'),
  ('10000000-0000-4000-8000-000000001008', '10000000-0000-4000-8000-000000000300', 'village', 'Tallapudi Village'),
  ('10000000-0000-4000-8000-000000001009', '10000000-0000-4000-8000-000000000400', 'village', 'Chilukuru Village'),
  ('10000000-0000-4000-8000-000000001010', '10000000-0000-4000-8000-000000000400', 'village', 'Garidepalle Village')
ON CONFLICT (id) DO NOTHING;

-- 2. 6 Departments (Telugu / Hindi / English)
INSERT INTO public.departments (id, name_en, name_te, name_hi)
VALUES
  ('20000000-0000-4000-8000-000000000001', 'Roads and Buildings', 'రహదారులు మరియు భవనాలు', 'सड़क एवं भवन निर्माण'),
  ('20000000-0000-4000-8000-000000000002', 'Rural Water Supply', 'గ్రామీణ నీటి సరఫరా', 'ग्रामीण जल आपूर्ति'),
  ('20000000-0000-4000-8000-000000000004', 'Electricity', 'విద్యుత్ శాఖ', 'विद्युत विभाग'),
  ('20000000-0000-4000-8000-000000000005', 'Civil Supplies', 'పౌర సరఫరాల శాఖ', 'नागरिक आपूर्ति विभाग'),
  ('20000000-0000-4000-8000-000000000006', 'Social Welfare / Pensions', 'సాంఘిక సంక్షేమం మరియు పెన్షన్లు', 'सामाजिक कल्याण एवं पेंशन'),
  ('20000000-0000-4000-8000-000000000007', 'Education / Health', 'విద్య మరియు ఆరోగ్య శాఖ', 'शिक्षा एवं स्वास्थ्य विभाग')
ON CONFLICT (id) DO NOTHING;

-- 3. Categories mapped to the 6 Departments (trigger auto-creates 7/7/7/45/60/30 SLAs)
INSERT INTO public.categories (id, department_id, name_en, name_te, name_hi, keywords)
VALUES
  (
    '30000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'Road Damage', 'రోడ్డు మరమ్మతు', 'सड़क मरम्मत',
    ARRAY['road', 'pothole', 'potholes', 'culvert', 'sadak', 'gadda', 'gaddha', 'rodd', 'guntha', 'guntalu', 'రోడ్డు', 'గుంత', 'గుంతలు', 'सड़क', 'गड्ढा', 'गड्ढे']
  ),
  (
    '30000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000002',
    'Drinking Water Supply', 'తాగునీటి సరఫరా', 'पेयजल आपूर्ति',
    ARRAY['water', 'drinking water', 'borewell', 'handpump', 'tap', 'pipeline', 'pani', 'paani', 'nal', 'neeru', 'neellu', 'boru', 'నీరు', 'నీళ్ళు', 'బోరు', 'చేతిపంపు', 'నల్లా', 'पानी', 'हैंडपंप', 'बोरवेल', 'नल']
  ),
  (
    '30000000-0000-4000-8000-000000000003',
    '20000000-0000-4000-8000-000000000004',
    'Streetlight Failure', 'వీధి దీపాలు', 'स्ट्रीट लाइट खराब',
    ARRAY['streetlight', 'street light', 'bulb', 'veedhi deepam', 'gali light', 'వీధి దీపాలు', 'వీధి దీపం', 'स्ट्रीट लाइट', 'बल्ब', 'अंधेरा']
  ),
  (
    '30000000-0000-4000-8000-000000000004',
    '20000000-0000-4000-8000-000000000004',
    'Electricity Outage', 'విద్యుత్ అంతరాయం', 'बिजली कटौती',
    ARRAY['electricity', 'power cut', 'transformer', 'current', 'karent', 'bijli', 'transfarmer', 'కరెంట్', 'కరెంటు', 'ట్రాన్స్ఫార్మర్', 'बिजली', 'ट्रांसफार्मर', 'बिजली गुल']
  ),
  (
    '30000000-0000-4000-8000-000000000005',
    '20000000-0000-4000-8000-000000000005',
    'Ration Card & PDS', 'రేషన్ కార్డు & బియ్యం', 'राशन कार्ड एवं पीडीएस',
    ARRAY['ration', 'ration card', 'rice', 'dealer', 'rashan', 'biyyam', 'chawal', 'రేషన్', 'బియ్యం', 'డీలర్', 'राशन', 'राशन कार्ड', 'चावल', 'गेहूं']
  ),
  (
    '30000000-0000-4000-8000-000000000006',
    '20000000-0000-4000-8000-000000000006',
    'Pension Delay', 'పెన్షన్ ఆలస్యం', 'पेंशन में देरी',
    ARRAY['pension', 'old age pension', 'widow pension', 'pinchan', 'aasara', 'పెన్షన్', 'పింఛను', 'వృద్ధాప్య', 'पेंशन', 'वृद्धावस्था पेंशन', 'विधवा पेंशन']
  ),
  (
    '30000000-0000-4000-8000-000000000007',
    '20000000-0000-4000-8000-000000000007',
    'School Building & Facilities', 'పాఠశాల భవనం & వసతులు', 'स्कूल भवन एवं सुविधाएं',
    ARRAY['school', 'classroom', 'school roof', 'badi', 'pathashala', 'బడి', 'పాఠశాల', 'తరగతి గది', 'పైకప్పు', 'स्कूल', 'कक्षा', 'छत']
  ),
  (
    '30000000-0000-4000-8000-000000000008',
    '20000000-0000-4000-8000-000000000007',
    'Hospital & PHC Staff', 'ఆసుపత్రి & సిబ్బంది', 'अस्पताल एवं स्वास्थ्य कर्मी',
    ARRAY['hospital', 'phc', 'clinic', 'doctor', 'nurse', 'medicine', 'asupatri', 'aspatal', 'ఆసుపత్రి', 'డాక్టర్', 'నర్సు', 'మందులు', 'अस्पताल', 'डॉक्टर', 'नर्स', 'दवाई']
  )
ON CONFLICT (id) DO NOTHING;

-- 4. Escalation Policies (explicit 7/7/7/45/60/30 defaults for every category)
INSERT INTO public.escalation_policies (category_id, level, sla_days, notes)
SELECT c.id, v.lvl, v.days, 'Default seeded SLA'
FROM public.categories c
CROSS JOIN (VALUES (1, 7), (2, 7), (3, 7), (4, 45), (5, 60), (6, 30)) AS v(lvl, days)
ON CONFLICT (category_id, level) DO NOTHING;

-- 5. Fictional Officers (5-6 levels per department + Minister & CM offices)
INSERT INTO public.officers (id, profile_id, department_id, jurisdiction_id, level, designation, email, office_type)
VALUES
  -- Level 1
  ('40000000-0000-4000-8000-000000000001', NULL, '20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000001001', 1, 'A. Venkatarao (Fictional) — Village Water Technician', 'water.l1.chintalapudi@example.test', 'officer'),
  ('40000000-0000-4000-8000-000000000002', NULL, '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000100', 1, 'K. Srinivasulu (Fictional) — Mandal Roads Junior Engineer', 'roads.l1.kothapalle@example.test', 'officer'),
  ('40000000-0000-4000-8000-000000000004', NULL, '20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000100', 1, 'M. Ramesh Babu (Fictional) — Mandal Electricity Line Inspector', 'power.l1.kothapalle@example.test', 'officer'),
  ('40000000-0000-4000-8000-000000000005', NULL, '20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000100', 1, 'S. Anitha (Fictional) — Mandal Civil Supplies Inspector', 'ration.l1.kothapalle@example.test', 'officer'),
  ('40000000-0000-4000-8000-000000000006', NULL, '20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000100', 1, 'R. Kavitha (Fictional) — Mandal Welfare Officer', 'welfare.l1.kothapalle@example.test', 'officer'),
  ('40000000-0000-4000-8000-000000000007', NULL, '20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000010', 1, 'Dr. P. Madhavi (Fictional) — District Education & Health Field Officer', 'eduhealth.l1.nallamala@example.test', 'officer'),
  -- Level 2
  ('40000000-0000-4000-8000-000000000011', NULL, '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000010', 2, 'V. Prasad (Fictional) — Deputy Executive Engineer (Roads)', 'roads.l2@example.test', 'officer'),
  ('40000000-0000-4000-8000-000000000012', NULL, '20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000100', 2, 'B. Padmavathi (Fictional) — Mandal Water Supply Supervisor', 'water.l2@example.test', 'officer'),
  ('40000000-0000-4000-8000-000000000014', NULL, '20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000010', 2, 'G. Kishore (Fictional) — Sub-Division Electricity Engineer', 'power.l2@example.test', 'officer'),
  ('40000000-0000-4000-8000-000000000015', NULL, '20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000010', 2, 'T. Naga Raju (Fictional) — Assistant Civil Supplies Officer', 'ration.l2@example.test', 'officer'),
  ('40000000-0000-4000-8000-000000000016', NULL, '20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000010', 2, 'L. Sunitha (Fictional) — Mandal Parishad Development Officer', 'welfare.l2@example.test', 'officer'),
  ('40000000-0000-4000-8000-000000000017', NULL, '20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000010', 2, 'N. Harish (Fictional) — Deputy District Education & Health Officer', 'eduhealth.l2@example.test', 'officer'),
  -- Level 3
  ('40000000-0000-4000-8000-000000000021', NULL, '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 3, 'E. Satyanarayana (Fictional) — District Superintending Engineer (Roads)', 'roads.l3@example.test', 'officer'),
  ('40000000-0000-4000-8000-000000000022', NULL, '20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 3, 'C. Bhaskar (Fictional) — District Rural Water Engineer', 'water.l3@example.test', 'officer'),
  ('40000000-0000-4000-8000-000000000024', NULL, '20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 3, 'D. Rajesh (Fictional) — District Electricity Circle Superintendent', 'power.l3@example.test', 'officer'),
  ('40000000-0000-4000-8000-000000000025', NULL, '20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', 3, 'J. Swathi (Fictional) — District Civil Supplies Officer', 'ration.l3@example.test', 'officer'),
  ('40000000-0000-4000-8000-000000000026', NULL, '20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001', 3, 'P. Indira (Fictional) — District Social Welfare Officer', 'welfare.l3@example.test', 'officer'),
  ('40000000-0000-4000-8000-000000000027', NULL, '20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000001', 3, 'Dr. K. Murali (Fictional) — District Education & Medical Nodal Officer', 'eduhealth.l3@example.test', 'officer'),
  -- Level 4 (Head of Department)
  ('40000000-0000-4000-8000-000000000031', NULL, '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 4, 'Smt. R. Vasundhara (Fictional) — Engineer-in-Chief, Roads & Buildings', 'roads.hod@example.test', 'officer'),
  ('40000000-0000-4000-8000-000000000032', NULL, '20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 4, 'Sri N. Subba Rao (Fictional) — Chief Engineer, Rural Water Supply', 'water.hod@example.test', 'officer'),
  ('40000000-0000-4000-8000-000000000034', NULL, '20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 4, 'Sri Y. Prabhakar (Fictional) — Managing Director, Rural Power Utility', 'power.hod@example.test', 'officer'),
  ('40000000-0000-4000-8000-000000000035', NULL, '20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', 4, 'Smt. M. Jyothi (Fictional) — Commissioner, Civil Supplies', 'ration.hod@example.test', 'officer'),
  ('40000000-0000-4000-8000-000000000036', NULL, '20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001', 4, 'Sri B. Gopal (Fictional) — Director, Social Welfare & Pensions', 'welfare.hod@example.test', 'officer'),
  ('40000000-0000-4000-8000-000000000037', NULL, '20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000001', 4, 'Dr. S. Lakshmi (Fictional) — Commissioner, Education & Rural Health', 'eduhealth.hod@example.test', 'officer'),
  -- Level 5 (Minister's Office)
  ('40000000-0000-4000-8000-000000000051', NULL, '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 5, 'Minister Office — Roads & Buildings Desk (Fictional)', 'minister.roads@example.test', 'minister_office'),
  ('40000000-0000-4000-8000-000000000052', NULL, '20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 5, 'Minister Office — Rural Water Desk (Fictional)', 'minister.water@example.test', 'minister_office'),
  ('40000000-0000-4000-8000-000000000054', NULL, '20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 5, 'Minister Office — Energy Desk (Fictional)', 'minister.power@example.test', 'minister_office'),
  ('40000000-0000-4000-8000-000000000055', NULL, '20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', 5, 'Minister Office — Civil Supplies Desk (Fictional)', 'minister.ration@example.test', 'minister_office'),
  ('40000000-0000-4000-8000-000000000056', NULL, '20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001', 5, 'Minister Office — Social Welfare Desk (Fictional)', 'minister.welfare@example.test', 'minister_office'),
  ('40000000-0000-4000-8000-000000000057', NULL, '20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000001', 5, 'Minister Office — Education & Health Desk (Fictional)', 'minister.eduhealth@example.test', 'minister_office'),
  -- Level 6 (CM's Office)
  ('40000000-0000-4000-8000-000000000060', NULL, NULL, '10000000-0000-4000-8000-000000000001', 6, 'Chief Minister Grievance Cell (Fictional)', 'cm.grievance@example.test', 'cm_office')
ON CONFLICT (id) DO NOTHING;

-- 6. 3 Fictional Opted-In Media Contacts
INSERT INTO public.media_contacts (id, name, email, opted_in)
VALUES
  ('50000000-0000-4000-8000-000000000001', 'Gramin Sandesh Desk (Fictional)', 'desk.sandesh@example.test', true),
  ('50000000-0000-4000-8000-000000000002', 'Deccan Rural Dispatch (Fictional)', 'rural.dispatch@example.test', true),
  ('50000000-0000-4000-8000-000000000003', 'Palle Velugu Weekly (Fictional)', 'palle.velugu@example.test', true)
ON CONFLICT (id) DO NOTHING;

-- 7. 5 Fictional Citizen Users + Profiles & 40 Realistic Grievances with Audit Trails
INSERT INTO auth.users (id, email)
VALUES
  ('60000000-0000-4000-8000-000000000001', 'citizen1@example.test'),
  ('60000000-0000-4000-8000-000000000002', 'citizen2@example.test'),
  ('60000000-0000-4000-8000-000000000003', 'citizen3@example.test'),
  ('60000000-0000-4000-8000-000000000004', 'citizen4@example.test'),
  ('60000000-0000-4000-8000-000000000005', 'citizen5@example.test')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, role, full_name, preferred_language, consent_public_identity)
VALUES
  ('60000000-0000-4000-8000-000000000001', 'citizen', 'Fictional Citizen One', 'te', false),
  ('60000000-0000-4000-8000-000000000002', 'citizen', 'Fictional Citizen Two', 'hi', false),
  ('60000000-0000-4000-8000-000000000003', 'citizen', 'Fictional Citizen Three', 'en', false),
  ('60000000-0000-4000-8000-000000000004', 'citizen', 'Fictional Citizen Four', 'te', false),
  ('60000000-0000-4000-8000-000000000005', 'citizen', 'Fictional Citizen Five', 'en', false)
ON CONFLICT (id) DO NOTHING;

DO $$
DECLARE
  v_cat_ids uuid[] := ARRAY[
    '30000000-0000-4000-8000-000000000001'::uuid,
    '30000000-0000-4000-8000-000000000002'::uuid,
    '30000000-0000-4000-8000-000000000003'::uuid,
    '30000000-0000-4000-8000-000000000004'::uuid,
    '30000000-0000-4000-8000-000000000005'::uuid,
    '30000000-0000-4000-8000-000000000006'::uuid,
    '30000000-0000-4000-8000-000000000007'::uuid,
    '30000000-0000-4000-8000-000000000008'::uuid
  ];
  v_village_ids uuid[] := ARRAY[
    '10000000-0000-4000-8000-000000001001'::uuid,
    '10000000-0000-4000-8000-000000001002'::uuid,
    '10000000-0000-4000-8000-000000001003'::uuid,
    '10000000-0000-4000-8000-000000001004'::uuid,
    '10000000-0000-4000-8000-000000001005'::uuid,
    '10000000-0000-4000-8000-000000001006'::uuid,
    '10000000-0000-4000-8000-000000001007'::uuid,
    '10000000-0000-4000-8000-000000001008'::uuid,
    '10000000-0000-4000-8000-000000001009'::uuid,
    '10000000-0000-4000-8000-000000001010'::uuid
  ];
  v_statuses text[] := ARRAY['open', 'in_progress', 'need_info', 'resolved', 'closed', 'public_disclosure'];
  v_langs text[] := ARRAY['en', 'te', 'hi'];
  v_titles text[] := ARRAY[
    'Main approach road potholes causing accidents',
    'Handpump near primary school dry',
    'Streetlights off near bus stand',
    'Transformer fuse blown in East Colony',
    'Ration dealer closed shop for 4 days',
    'Widow pension delayed for 3 months',
    'School classroom roof leaking in rain',
    'No doctor at village PHC since Monday'
  ];
  i int;
  v_gid uuid;
  v_code text;
  v_cat uuid;
  v_dept uuid;
  v_vil uuid;
  v_cit uuid;
  v_status text;
  v_lang text;
  v_level int;
  v_officer uuid;
  v_created timestamptz;
  v_entered timestamptz;
  v_due timestamptz;
  v_sla_days int;
  v_lvl int;
BEGIN
  FOR i IN 1..40 LOOP
    v_gid := ('70000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid;
    v_code := 'GS-2026-' || lpad(i::text, 6, '0');
    v_cat := v_cat_ids[((i - 1) % 8) + 1];
    v_vil := v_village_ids[((i - 1) % 10) + 1];
    v_cit := ('60000000-0000-4000-8000-' || lpad((((i - 1) % 5) + 1)::text, 12, '0'))::uuid;
    v_status := v_statuses[((i - 1) % 6) + 1];
    v_lang := v_langs[((i - 1) % 3) + 1];
    v_level := CASE WHEN v_status = 'public_disclosure' THEN 6 ELSE ((i - 1) % 6) + 1 END;

    SELECT department_id INTO v_dept FROM public.categories WHERE id = v_cat;
    SELECT sla_days INTO v_sla_days FROM public.escalation_policies WHERE category_id = v_cat AND level = v_level;
    SELECT id INTO v_officer FROM public.officers WHERE level = v_level AND (department_id = v_dept OR department_id IS NULL) LIMIT 1;

    v_entered := CASE WHEN v_status = 'public_disclosure' THEN now() - interval '38 days' ELSE now() - make_interval(days => ((i * 2) % 9) + 1) END;
    v_due := v_entered + make_interval(days => COALESCE(v_sla_days, 7));
    v_created := v_entered - make_interval(days => (v_level - 1) * 7);

    INSERT INTO public.grievances (
      id, public_code, citizen_id, category_id, jurisdiction_id, title, description,
      language, status, current_level, current_officer_id, supporter_count,
      level_entered_at, due_at, sla_paused_at, resolved_at, public_disclosed_at, created_at
    ) VALUES (
      v_gid,
      v_code,
      v_cit,
      v_cat,
      v_vil,
      v_titles[((i - 1) % 8) + 1],
      v_titles[((i - 1) % 8) + 1] || ' — fictional sample complaint #' || i,
      v_lang,
      v_status,
      v_level,
      v_officer,
      ((i % 4) + 1),
      v_entered,
      v_due,
      CASE WHEN v_status = 'need_info' THEN now() - interval '1 day' ELSE NULL END,
      CASE WHEN v_status IN ('resolved', 'closed') THEN now() - interval '1 day' ELSE NULL END,
      CASE WHEN v_status = 'public_disclosure' THEN now() - interval '5 days' ELSE NULL END,
      v_created
    ) ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.grievance_events (grievance_id, type, from_level, to_level, note, created_at)
    VALUES
      (v_gid, 'created', NULL, 1, 'Sample grievance filed by fictional citizen', v_created),
      (v_gid, 'assigned', NULL, 1, 'Auto-routed and assigned to Level 1 officer', v_created);

    FOR v_lvl IN 1..(v_level - 1) LOOP
      INSERT INTO public.grievance_events (grievance_id, type, from_level, to_level, note, created_at)
      VALUES (v_gid, 'escalated', v_lvl, v_lvl + 1, 'Escalated after SLA deadline', v_created + make_interval(days => v_lvl * 7));
    END LOOP;

    IF v_status IN ('resolved', 'closed') THEN
      INSERT INTO public.grievance_events (grievance_id, type, from_level, to_level, note, created_at)
      VALUES (v_gid, 'resolved', v_level, v_level, 'Issue resolved and verified on site', now() - interval '1 day');
    ELSIF v_status = 'public_disclosure' THEN
      INSERT INTO public.grievance_events (grievance_id, type, from_level, to_level, note, created_at)
      VALUES (v_gid, 'media_alert', 6, NULL, 'Moved to public_disclosure after Level 6 deadline', now() - interval '5 days');
    END IF;
  END LOOP;

  PERFORM setval('public.grievance_public_code_seq', 100, true);
END $$;
