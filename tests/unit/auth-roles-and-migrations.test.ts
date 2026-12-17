import { readFileSync } from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { POST as submitGrievancePost } from '@/app/api/grievances/route';
import { getDashboardPathForRole, signSessionToken, USER_SESSION_COOKIE } from '@/lib/auth/token';
import { middleware } from '@/middleware';

const migration0008 = readFileSync(
  path.resolve(process.cwd(), 'supabase/migrations/0008_photos_costs_transparency.sql'),
  'utf8',
);
const migration0009 = readFileSync(
  path.resolve(process.cwd(), 'supabase/migrations/0009_storage_bucket_rls.sql'),
  'utf8',
);

describe('Authentication enforcement, role routing, and new schema migrations', () => {
  it('blocks unauthenticated POST /api/grievances with 401', async () => {
    const req = new NextRequest('http://localhost:3000/api/grievances', {
      method: 'POST',
      headers: {
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        description: 'Broken water pipe in village',
        language: 'en',
        village_jurisdiction_id: '10000000-0000-4000-8000-000000001001',
      }),
    });

    const res = await submitGrievancePost(req);
    expect(res.status).toBe(401);
  });

  it('routes every role to its designated dashboard and enforces middleware guards', async () => {
    expect(getDashboardPathForRole('citizen')).toBe('/my-complaints');
    expect(getDashboardPathForRole('officer')).toBe('/officer');
    expect(getDashboardPathForRole('dept_admin')).toBe('/admin');
    expect(getDashboardPathForRole('super_admin')).toBe('/admin');

    // Unauthenticated request to /report redirects to /login?next=/report
    const unauthReport = await middleware(new NextRequest('http://localhost:3000/report'));
    expect(unauthReport.status).toBe(307);
    expect(unauthReport.headers.get('location')).toContain('/login?next=%2Freport');

    // Citizen token cannot access /officer or /admin
    const citizenToken = await signSessionToken({
      id: 'c-1',
      role: 'citizen',
      fullName: 'Test Citizen',
      phone: '+919876543210',
      email: null,
      villageId: null,
      preferredLanguage: 'en',
      consentPublicIdentity: false,
      officerId: null,
      departmentId: null,
      jurisdictionId: null,
      level: null,
    });

    const citizenToOfficer = await middleware(
      new NextRequest('http://localhost:3000/officer', {
        headers: { cookie: `${USER_SESSION_COOKIE}=${citizenToken}` },
      }),
    );
    expect(citizenToOfficer.status).toBe(307);
    expect(citizenToOfficer.headers.get('location')).toContain('/my-complaints');

    // Officer token CAN enter /officer, CANNOT enter /admin
    const officerToken = await signSessionToken({
      id: 'o-1',
      role: 'officer',
      fullName: 'Test Officer',
      phone: '+919000000001',
      email: null,
      villageId: null,
      preferredLanguage: 'en',
      consentPublicIdentity: false,
      officerId: 'off-1',
      departmentId: 'dept-1',
      jurisdictionId: 'jur-1',
      level: 1,
    });

    const officerToOfficer = await middleware(
      new NextRequest('http://localhost:3000/officer', {
        headers: { cookie: `${USER_SESSION_COOKIE}=${officerToken}` },
      }),
    );
    expect(officerToOfficer.status).toBe(200);

    const officerToAdmin = await middleware(
      new NextRequest('http://localhost:3000/admin', {
        headers: { cookie: `${USER_SESSION_COOKIE}=${officerToken}` },
      }),
    );
    expect(officerToAdmin.status).toBe(307);
    expect(officerToAdmin.headers.get('location')).toContain('/officer');
  });

  it('defines grievance_photos, grievance_costs, append-only cost_entries, and private storage bucket in migrations 0008/0009', () => {
    expect(migration0008).toContain("'resolved_payment_pending'");
    expect(migration0008).toContain('CREATE TABLE IF NOT EXISTS public.grievance_photos');
    expect(migration0008).toContain('CREATE TABLE IF NOT EXISTS public.grievance_costs');
    expect(migration0008).toContain('GENERATED ALWAYS AS (sanctioned - spent) STORED');
    expect(migration0008).toContain('CREATE TABLE IF NOT EXISTS public.cost_entries');
    expect(migration0008).toContain('BEFORE UPDATE OR DELETE ON public.cost_entries');
    expect(migration0008).toContain(
      'REVOKE UPDATE, DELETE ON public.cost_entries FROM anon, authenticated;',
    );

    expect(migration0009).toContain("'grievance-media'");
    expect(migration0009).toContain('public = false');
    expect(migration0009).not.toContain('ALTER TABLE'); // storage policies applied on storage.objects
    expect(migration0009).toContain('ON storage.objects');
  });
});
