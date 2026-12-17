import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { USER_SESSION_COOKIE, verifySessionToken } from '@/lib/auth/token';
import { FICTIONAL_JURISDICTIONS, FICTIONAL_OFFICERS } from '@/lib/data/fictional-seed';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export type StaffRole = 'officer' | 'dept_admin' | 'super_admin';

export interface StaffActor {
  profileId: string;
  role: StaffRole;
  fullName: string;
  officerId: string | null;
  departmentId: string | null;
  jurisdictionId: string | null;
  level: number | null;
}

export class StaffAuthError extends Error {
  constructor(
    public readonly code: 'UNAUTHENTICATED' | 'FORBIDDEN',
    message: string,
  ) {
    super(message);
    this.name = 'StaffAuthError';
  }
}

export const DEMO_STAFF_COOKIE = 'gramsetu_demo_staff';

export const FICTIONAL_STAFF_PERSONAS: Record<string, StaffActor> = {
  'officer-water-chintalapudi': {
    profileId: '11111111-aaaa-4aaa-8aaa-000000000001',
    role: 'officer',
    fullName: 'Fictional Water Tech (Chintalapudi)',
    officerId: FICTIONAL_OFFICERS[0]!.id,
    departmentId: '20000000-0000-4000-8000-000000000002',
    jurisdictionId: '10000000-0000-4000-8000-000000001001',
    level: 1,
  },
  'officer-roads-kothapalle': {
    profileId: '11111111-aaaa-4aaa-8aaa-000000000002',
    role: 'officer',
    fullName: 'Fictional Roads JE (Kothapalle)',
    officerId: FICTIONAL_OFFICERS[1]!.id,
    departmentId: '20000000-0000-4000-8000-000000000001',
    jurisdictionId: '10000000-0000-4000-8000-000000000100',
    level: 1,
  },
  'dept-admin-water': {
    profileId: '22222222-bbbb-4bbb-8bbb-000000000001',
    role: 'dept_admin',
    fullName: 'Fictional Rural Water Dept Admin',
    officerId: null,
    departmentId: '20000000-0000-4000-8000-000000000002',
    jurisdictionId: '10000000-0000-4000-8000-000000000001',
    level: null,
  },
  'super-admin': {
    profileId: '33333333-cccc-4ccc-8ccc-000000000001',
    role: 'super_admin',
    fullName: 'Fictional Portal Super Admin',
    officerId: null,
    departmentId: null,
    jurisdictionId: '10000000-0000-4000-8000-000000000001',
    level: null,
  },
};

function getSigningSecret(): string {
  return process.env.CRON_SECRET || 'gramsetu-local-dev-signing-secret';
}

export function signDemoPersonaToken(personaKey: string): string {
  const sig = createHmac('sha256', getSigningSecret()).update(personaKey).digest('hex');
  return `${personaKey}.${sig}`;
}

export function verifyDemoPersonaToken(token: string | undefined): StaffActor | null {
  if (!token || process.env.NODE_ENV === 'production') return null;
  const dotIdx = token.lastIndexOf('.');
  if (dotIdx <= 0) return null;

  const personaKey = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  const expectedSig = createHmac('sha256', getSigningSecret()).update(personaKey).digest('hex');

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return null;
  }

  return FICTIONAL_STAFF_PERSONAS[personaKey] ?? null;
}

export function isJurisdictionDescendant(
  ancestorId: string,
  descendantId: string,
  jurisdictions = FICTIONAL_JURISDICTIONS,
): boolean {
  const map = new Map(jurisdictions.map((j) => [j.id, j]));
  const visited = new Set<string>();
  let cursor: string | null = descendantId;

  while (cursor && !visited.has(cursor)) {
    if (cursor === ancestorId) return true;
    visited.add(cursor);
    cursor = map.get(cursor)?.parent_id ?? null;
  }
  return false;
}

/**
 * Server-side authorization check ensuring an officer can ONLY view or act on
 * grievances assigned to their level, department, and jurisdiction subtree.
 */
export function assertOfficerCanActOnGrievance(
  actor: StaffActor,
  grievance: {
    current_level: number;
    current_officer_id: string | null;
    jurisdiction_id: string;
    department_id: string;
  },
  jurisdictions = FICTIONAL_JURISDICTIONS,
): void {
  if (actor.role === 'super_admin') {
    return;
  }

  if (actor.role === 'dept_admin') {
    if (actor.departmentId && actor.departmentId !== grievance.department_id) {
      throw new StaffAuthError(
        'FORBIDDEN',
        'Department admin cannot act on grievances outside their department.',
      );
    }
    return;
  }

  if (actor.role !== 'officer' || actor.level === null || !actor.jurisdictionId) {
    throw new StaffAuthError('FORBIDDEN', 'Valid officer assignment is required.');
  }

  if (actor.level !== grievance.current_level) {
    throw new StaffAuthError(
      'FORBIDDEN',
      `Officer at level ${actor.level} cannot act on grievance at level ${grievance.current_level}.`,
    );
  }

  if (actor.departmentId && actor.departmentId !== grievance.department_id) {
    throw new StaffAuthError(
      'FORBIDDEN',
      'Officer cannot act on grievances belonging to another department.',
    );
  }

  const inJurisdiction = isJurisdictionDescendant(
    actor.jurisdictionId,
    grievance.jurisdiction_id,
    jurisdictions,
  );

  if (!inJurisdiction) {
    throw new StaffAuthError(
      'FORBIDDEN',
      'Officer cannot act on grievances outside their jurisdiction.',
    );
  }
}

export function assertAdminRole(
  actor: StaffActor,
  allowedRoles: Array<'dept_admin' | 'super_admin'> = ['dept_admin', 'super_admin'],
): void {
  if (actor.role === 'super_admin') return;
  if (actor.role === 'dept_admin' && allowedRoles.includes('dept_admin')) return;
  throw new StaffAuthError('FORBIDDEN', `Required role: ${allowedRoles.join(' or ')}`);
}

function hasLiveSupabaseConfig(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(
    url &&
      anonKey &&
      !url.includes('your-project-id') &&
      !url.includes('example.supabase.co'),
  );
}

/**
 * Resolves the authenticated staff actor from Supabase Auth or, in non-production
 * demo/prototype mode, from a server-signed demo session cookie.
 */
export async function resolveStaffActor(): Promise<StaffActor> {
  if (hasLiveSupabaseConfig()) {
    const supabase = createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('id, role, full_name')
        .eq('id', user.id)
        .maybeSingle();

      const p = profile as { id: string; role: string; full_name: string } | null;
      if (p && (p.role === 'officer' || p.role === 'dept_admin' || p.role === 'super_admin')) {
        const { data: officer } = await supabase
          .from('officers')
          .select('id, department_id, jurisdiction_id, level')
          .eq('profile_id', user.id)
          .maybeSingle();

        const o = officer as {
          id: string;
          department_id: string | null;
          jurisdiction_id: string;
          level: number;
        } | null;

        return {
          profileId: p.id,
          role: p.role,
          fullName: p.full_name,
          officerId: o?.id ?? null,
          departmentId: o?.department_id ?? null,
          jurisdictionId: o?.jurisdiction_id ?? null,
          level: o?.level ?? null,
        };
      }
    }
  }

  // 2. Check signed user session cookie (OTP / role session)
  const cookieStore = cookies();
  const userSessionToken = cookieStore.get(USER_SESSION_COOKIE)?.value;
  const sessionUser = await verifySessionToken(userSessionToken);
  if (sessionUser) {
    if (
      sessionUser.role === 'officer' ||
      sessionUser.role === 'dept_admin' ||
      sessionUser.role === 'super_admin'
    ) {
      return {
        profileId: sessionUser.id,
        role: sessionUser.role,
        fullName: sessionUser.fullName,
        officerId: sessionUser.officerId,
        departmentId: sessionUser.departmentId,
        jurisdictionId: sessionUser.jurisdictionId,
        level: sessionUser.level,
      };
    }
    throw new StaffAuthError('FORBIDDEN', 'Staff authorization required.');
  }

  // 3. Non-production signed demo session fallback (for local hackathon & testing)
  const signedToken = cookieStore.get(DEMO_STAFF_COOKIE)?.value;
  const demoActor = verifyDemoPersonaToken(signedToken);
  if (demoActor) {
    return demoActor;
  }

  throw new StaffAuthError('UNAUTHENTICATED', 'Staff authentication required.');
}
