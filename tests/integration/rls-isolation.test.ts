import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, describe, expect, it } from 'vitest';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const hasLiveSupabase =
  Boolean(supabaseUrl && anonKey && serviceRoleKey) &&
  !supabaseUrl!.includes('your-project-id') &&
  !supabaseUrl!.includes('example.supabase.co');

describe.skipIf(!hasLiveSupabase)('Supabase RLS citizen isolation (live DB)', () => {
  const createdUserIds: string[] = [];
  let adminClient: SupabaseClient;
  let deptId = '';
  let catId = '';
  let jurisdictionId = '';

  afterAll(async () => {
    if (!hasLiveSupabase || !adminClient) return;
    if (catId) await adminClient.from('categories').delete().eq('id', catId);
    if (deptId) await adminClient.from('departments').delete().eq('id', deptId);
    if (jurisdictionId) await adminClient.from('jurisdictions').delete().eq('id', jurisdictionId);
    for (const userId of createdUserIds) {
      await adminClient.auth.admin.deleteUser(userId);
    }
  });

  it('prevents Citizen A from reading Citizen B grievances while preserving sanitised public view', async () => {
    adminClient = createClient(supabaseUrl!, serviceRoleKey!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const suffix = Date.now();
    const password = `TestPass!${suffix}`;
    const emailA = `citizen.a.${suffix}@example.test`;
    const emailB = `citizen.b.${suffix}@example.test`;

    const { data: userAData, error: userAErr } = await adminClient.auth.admin.createUser({
      email: emailA,
      password,
      email_confirm: true,
    });
    expect(userAErr).toBeNull();
    const userAId = userAData.user!.id;
    createdUserIds.push(userAId);

    const { data: userBData, error: userBErr } = await adminClient.auth.admin.createUser({
      email: emailB,
      password,
      email_confirm: true,
    });
    expect(userBErr).toBeNull();
    const userBId = userBData.user!.id;
    createdUserIds.push(userBId);

    await adminClient.from('profiles').insert([
      { id: userAId, role: 'citizen', full_name: 'Fictional Citizen A', preferred_language: 'en' },
      { id: userBId, role: 'citizen', full_name: 'Fictional Citizen B', preferred_language: 'te' },
    ]);

    const { data: dept } = await adminClient
      .from('departments')
      .insert({ name_en: `Test Dept ${suffix}`, name_te: 'పరీక్ష', name_hi: 'परीक्षण' })
      .select('id')
      .single();
    deptId = dept!.id;

    const { data: cat } = await adminClient
      .from('categories')
      .insert({
        department_id: deptId,
        name_en: `Test Cat ${suffix}`,
        name_te: 'వర్గం',
        name_hi: 'श्रेणी',
        keywords: ['test'],
      })
      .select('id')
      .single();
    catId = cat!.id;

    const { data: jur } = await adminClient
      .from('jurisdictions')
      .insert({ type: 'village', name: `Fictional Village ${suffix}` })
      .select('id')
      .single();
    jurisdictionId = jur!.id;

    const clientA = createClient(supabaseUrl!, anonKey!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await clientA.auth.signInWithPassword({ email: emailA, password });

    const clientB = createClient(supabaseUrl!, anonKey!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await clientB.auth.signInWithPassword({ email: emailB, password });

    const { data: grievanceA, error: errGA } = await clientA
      .from('grievances')
      .insert({
        public_code: '',
        citizen_id: userAId,
        category_id: catId,
        jurisdiction_id: jurisdictionId,
        title: 'Citizen A road issue',
        description: 'Pothole near fictional village square.',
        language: 'en',
      })
      .select('id, public_code')
      .single();
    expect(errGA).toBeNull();

    const { data: grievanceB, error: errGB } = await clientB
      .from('grievances')
      .insert({
        public_code: '',
        citizen_id: userBId,
        category_id: catId,
        jurisdiction_id: jurisdictionId,
        title: 'Citizen B water issue',
        description: 'Pump needs repair near fictional school.',
        language: 'te',
      })
      .select('id, public_code')
      .single();
    expect(errGB).toBeNull();

    // Citizen A cannot read Citizen B's grievance directly by ID or public_code
    const { data: crossReadById } = await clientA
      .from('grievances')
      .select('*')
      .eq('id', grievanceB!.id);
    expect(crossReadById).toEqual([]);

    const { data: ownList } = await clientA.from('grievances').select('id');
    expect(ownList?.map((r) => r.id)).toEqual([grievanceA!.id]);

    // Anon cannot read raw grievances, but can read sanitised public_grievances without identity
    const anonClient = createClient(supabaseUrl!, anonKey!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error: anonRawErr } = await anonClient.from('grievances').select('id');
    expect(anonRawErr).not.toBeNull();

    const { data: publicViewRow, error: publicViewErr } = await anonClient
      .from('public_grievances')
      .select('*')
      .eq('public_code', grievanceB!.public_code)
      .single();
    expect(publicViewErr).toBeNull();
    expect(publicViewRow).not.toHaveProperty('citizen_id');
    expect(publicViewRow).not.toHaveProperty('full_name');
    expect(publicViewRow).not.toHaveProperty('phone');
    expect(publicViewRow).not.toHaveProperty('lat');
    expect(publicViewRow).not.toHaveProperty('lng');
  });
});
