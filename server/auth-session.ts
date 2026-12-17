import { createHash } from 'node:crypto';
import { cookies } from 'next/headers';
import { z } from 'zod';
import {
  getDashboardPathForRole,
  signSessionToken,
  USER_SESSION_COOKIE,
  verifySessionToken,
  type SessionUser,
  type UserRole,
} from '@/lib/auth/token';
import { SUPPORTED_LOCALES, type Locale } from '@/lib/i18n/locales';
import { createAdminSupabaseClient, createServerSupabaseClient } from '@/lib/supabase/server';
import { phoneSchema, verifyPhoneToken } from '@/server/otp';
import {
  DEMO_STAFF_COOKIE,
  FICTIONAL_STAFF_PERSONAS,
  verifyDemoPersonaToken,
  type StaffActor,
} from '@/server/staff-auth';

export class AuthRequiredError extends Error {
  constructor(
    public readonly statusCode: 401 | 403,
    message: string,
  ) {
    super(message);
    this.name = 'AuthRequiredError';
  }
}

export const completeAuthSchema = z.object({
  mode: z.enum(['login', 'signup']),
  phone: phoneSchema,
  phoneVerificationToken: z.string().min(10, 'Verified phone OTP token is required'),
  fullName: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email('Invalid email address').optional().or(z.literal('')),
  villageId: z.string().uuid().optional().nullable(),
  preferredLanguage: z.enum(SUPPORTED_LOCALES).default('en'),
  consentPublicIdentity: z.boolean().default(false),
});

export type CompleteAuthInput = z.infer<typeof completeAuthSchema>;

interface PrototypeProfileRecord {
  id: string;
  role: UserRole;
  fullName: string;
  phone: string;
  email: string | null;
  villageId: string | null;
  preferredLanguage: Locale;
  consentPublicIdentity: boolean;
  officerId: string | null;
  departmentId: string | null;
  jurisdictionId: string | null;
  level: number | null;
}

const FICTIONAL_STAFF_BY_PHONE: Record<string, string> = {
  '+919000000001': 'officer-water-chintalapudi',
  '+919000000002': 'officer-roads-kothapalle',
  '+919000000003': 'dept-admin-water',
  '+919000000004': 'super-admin',
};

function getProfileRegistry(): Map<string, PrototypeProfileRecord> {
  const g = globalThis as typeof globalThis & {
    __gramsetuPrototypeProfiles?: Map<string, PrototypeProfileRecord>;
  };

  if (!g.__gramsetuPrototypeProfiles) {
    const map = new Map<string, PrototypeProfileRecord>();
    for (const [phone, personaKey] of Object.entries(FICTIONAL_STAFF_BY_PHONE)) {
      const staff = FICTIONAL_STAFF_PERSONAS[personaKey];
      if (!staff) continue;
      map.set(phone, {
        id: staff.profileId,
        role: staff.role,
        fullName: staff.fullName,
        phone,
        email: null,
        villageId: staff.jurisdictionId,
        preferredLanguage: 'en',
        consentPublicIdentity: false,
        officerId: staff.officerId,
        departmentId: staff.departmentId,
        jurisdictionId: staff.jurisdictionId,
        level: staff.level,
      });
    }
    g.__gramsetuPrototypeProfiles = map;
  }

  return g.__gramsetuPrototypeProfiles;
}

export function deterministicUserIdFromPhone(phone: string): string {
  const hex = createHash('sha256').update(`gramsetu-user:${phone}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function hasLiveSupabaseAuthConfig(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(
    url && anonKey && !url.includes('your-project-id') && !url.includes('example.supabase.co'),
  );
}

export async function completePhoneOtpAuth(
  input: CompleteAuthInput,
): Promise<{ user: Omit<SessionUser, 'exp'>; token: string; redirectTo: string }> {
  const verifiedPhone = verifyPhoneToken(input.phoneVerificationToken);
  if (!verifiedPhone || verifiedPhone !== input.phone) {
    throw new AuthRequiredError(401, 'Phone verification expired or does not match.');
  }

  const normalizedEmail = input.email && input.email.length > 0 ? input.email : null;
  const registry = getProfileRegistry();

  // Check if live Supabase Auth & Profiles should be used
  if (
    hasLiveSupabaseAuthConfig() &&
    process.env.SUPABASE_SERVICE_ROLE_KEY &&
    !process.env.SUPABASE_SERVICE_ROLE_KEY.includes('your-supabase-service-role-key')
  ) {
    try {
      const admin = createAdminSupabaseClient();
      const { data: existingProfile } = await admin
        .from('profiles')
        .select(
          'id, role, full_name, phone, email, village_jurisdiction_id, preferred_language, consent_public_identity',
        )
        .eq('phone', input.phone)
        .maybeSingle();

      if (existingProfile) {
        const p = existingProfile as {
          id: string;
          role: UserRole;
          full_name: string;
          phone: string;
          email: string | null;
          village_jurisdiction_id: string | null;
          preferred_language: Locale;
          consent_public_identity: boolean;
        };

        const { data: officer } = await admin
          .from('officers')
          .select('id, department_id, jurisdiction_id, level')
          .eq('profile_id', p.id)
          .maybeSingle();

        const o = officer as {
          id: string;
          department_id: string | null;
          jurisdiction_id: string;
          level: number;
        } | null;

        const sessionUser: Omit<SessionUser, 'exp'> = {
          id: p.id,
          role: p.role,
          fullName: input.mode === 'signup' && input.fullName ? input.fullName : p.full_name,
          phone: p.phone,
          email: normalizedEmail ?? p.email,
          villageId: input.villageId ?? p.village_jurisdiction_id,
          preferredLanguage: input.preferredLanguage ?? p.preferred_language,
          consentPublicIdentity:
            input.mode === 'signup' ? input.consentPublicIdentity : p.consent_public_identity,
          officerId: o?.id ?? null,
          departmentId: o?.department_id ?? null,
          jurisdictionId: o?.jurisdiction_id ?? null,
          level: o?.level ?? null,
        };

        const token = await signSessionToken(sessionUser);
        return {
          user: sessionUser,
          token,
          redirectTo: getDashboardPathForRole(sessionUser.role),
        };
      }
    } catch {
      // Fall through to prototype registry if Supabase admin unavailable
    }
  }

  let profile = registry.get(input.phone);

  if (input.mode === 'signup') {
    const fullName = input.fullName?.trim();
    if (!fullName) {
      throw new AuthRequiredError(401, 'Full name is required to complete signup.');
    }

    if (profile) {
      // Preserve pre-seeded staff role if signing in with a staff test number; otherwise citizen
      profile = {
        ...profile,
        fullName: profile.role === 'citizen' ? fullName : profile.fullName,
        email: normalizedEmail ?? profile.email,
        villageId: input.villageId ?? profile.villageId,
        preferredLanguage: input.preferredLanguage,
        consentPublicIdentity: input.consentPublicIdentity,
      };
    } else {
      profile = {
        id: deterministicUserIdFromPhone(input.phone),
        role: 'citizen',
        fullName,
        phone: input.phone,
        email: normalizedEmail,
        villageId: input.villageId ?? null,
        preferredLanguage: input.preferredLanguage,
        consentPublicIdentity: input.consentPublicIdentity,
        officerId: null,
        departmentId: null,
        jurisdictionId: null,
        level: null,
      };
    }
    registry.set(input.phone, profile);
  } else if (!profile) {
    // Allow seamless login for returning or quick OTP citizen accounts if fullName provided or default citizen label
    profile = {
      id: deterministicUserIdFromPhone(input.phone),
      role: 'citizen',
      fullName: input.fullName?.trim() || `Citizen (${input.phone.slice(-4)})`,
      phone: input.phone,
      email: normalizedEmail,
      villageId: input.villageId ?? null,
      preferredLanguage: input.preferredLanguage,
      consentPublicIdentity: input.consentPublicIdentity,
      officerId: null,
      departmentId: null,
      jurisdictionId: null,
      level: null,
    };
    registry.set(input.phone, profile);
  }

  const sessionUser: Omit<SessionUser, 'exp'> = {
    id: profile.id,
    role: profile.role,
    fullName: profile.fullName,
    phone: profile.phone,
    email: profile.email,
    villageId: profile.villageId,
    preferredLanguage: profile.preferredLanguage,
    consentPublicIdentity: profile.consentPublicIdentity,
    officerId: profile.officerId,
    departmentId: profile.departmentId,
    jurisdictionId: profile.jurisdictionId,
    level: profile.level,
  };

  const token = await signSessionToken(sessionUser);
  return {
    user: sessionUser,
    token,
    redirectTo: getDashboardPathForRole(sessionUser.role),
  };
}

export async function resolveSessionUser(): Promise<SessionUser | null> {
  const cookieStore = cookies();

  // 1. Check live Supabase Auth user when configured
  if (hasLiveSupabaseAuthConfig()) {
    try {
      const supabase = createServerSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select(
            'id, role, full_name, phone, email, village_jurisdiction_id, preferred_language, consent_public_identity',
          )
          .eq('id', user.id)
          .maybeSingle();

        const p = profile as {
          id: string;
          role: UserRole;
          full_name: string;
          phone: string | null;
          email: string | null;
          village_jurisdiction_id: string | null;
          preferred_language: Locale;
          consent_public_identity: boolean;
        } | null;

        if (p) {
          type OfficerProfileRow = {
            id: string;
            department_id: string | null;
            jurisdiction_id: string;
            level: number;
          };
          let officerData: OfficerProfileRow | null = null;

          if (p.role === 'officer' || p.role === 'dept_admin' || p.role === 'super_admin') {
            const { data: o } = await supabase
              .from('officers')
              .select('id, department_id, jurisdiction_id, level')
              .eq('profile_id', p.id)
              .maybeSingle();
            if (o) {
              officerData = o as OfficerProfileRow;
            }
          }

          return {
            id: p.id,
            role: p.role,
            fullName: p.full_name,
            phone: p.phone ?? '',
            email: p.email ?? user.email ?? null,
            villageId: p.village_jurisdiction_id,
            preferredLanguage: p.preferred_language ?? 'en',
            consentPublicIdentity: p.consent_public_identity,
            officerId: officerData ? officerData.id : null,
            departmentId: officerData ? officerData.department_id : null,
            jurisdictionId: officerData ? officerData.jurisdiction_id : null,
            level: officerData ? officerData.level : null,
            exp: Date.now() + 3600_000,
          };
        }
      }
    } catch {
      // Fall back to signed session cookie
    }
  }

  // 2. Check signed GramSetu session cookie (works across Edge middleware + Server + API routes)
  const sessionCookie = cookieStore.get(USER_SESSION_COOKIE)?.value;
  const parsed = await verifySessionToken(sessionCookie);
  if (parsed) {
    // Refresh consent/profile details from prototype registry if present
    const registryMatch = parsed.phone ? getProfileRegistry().get(parsed.phone) : undefined;
    if (registryMatch) {
      return {
        ...parsed,
        fullName: registryMatch.fullName,
        consentPublicIdentity: registryMatch.consentPublicIdentity,
        villageId: registryMatch.villageId,
        preferredLanguage: registryMatch.preferredLanguage,
      };
    }
    return parsed;
  }

  // 3. Non-production signed demo staff persona cookie fallback
  const demoStaff = verifyDemoPersonaToken(cookieStore.get(DEMO_STAFF_COOKIE)?.value);
  if (demoStaff) {
    return staffActorToSessionUser(demoStaff);
  }

  return null;
}

export function staffActorToSessionUser(actor: StaffActor): SessionUser {
  return {
    id: actor.profileId,
    role: actor.role,
    fullName: actor.fullName,
    phone: '',
    email: null,
    villageId: actor.jurisdictionId,
    preferredLanguage: 'en',
    consentPublicIdentity: false,
    officerId: actor.officerId,
    departmentId: actor.departmentId,
    jurisdictionId: actor.jurisdictionId,
    level: actor.level,
    exp: Date.now() + 3600_000,
  };
}

export async function requireSessionUser(): Promise<SessionUser> {
  const user = await resolveSessionUser();
  if (!user) {
    throw new AuthRequiredError(401, 'Authentication required. Please log in.');
  }
  return user;
}

export function getRegisteredProfileById(profileId: string): PrototypeProfileRecord | null {
  for (const profile of Array.from(getProfileRegistry().values())) {
    if (profile.id === profileId) {
      return profile;
    }
  }
  return null;
}
