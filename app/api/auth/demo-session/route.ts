import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  getDashboardPathForRole,
  SESSION_MAX_AGE_SECONDS,
  signSessionToken,
  USER_SESSION_COOKIE,
} from '@/lib/auth/token';
import { staffActorToSessionUser } from '@/server/auth-session';
import {
  DEMO_STAFF_COOKIE,
  FICTIONAL_STAFF_PERSONAS,
  signDemoPersonaToken,
} from '@/server/staff-auth';

const demoLoginSchema = z.object({
  personaKey: z.string().min(1),
});

export async function POST(request: Request) {
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json(
      { error: 'Demo staff switcher is disabled in production.' },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = demoLoginSchema.safeParse(body);
  if (!parsed.success || !FICTIONAL_STAFF_PERSONAS[parsed.data.personaKey]) {
    return NextResponse.json({ error: 'Unknown demo persona' }, { status: 400 });
  }

  const actor = FICTIONAL_STAFF_PERSONAS[parsed.data.personaKey]!;
  const staffToken = signDemoPersonaToken(parsed.data.personaKey);
  const { exp: _exp, ...sessionPayload } = staffActorToSessionUser(actor);
  const sessionToken = await signSessionToken(sessionPayload);

  const response = NextResponse.json({
    actor,
    demoMode: true,
    redirectTo: getDashboardPathForRole(actor.role),
  });
  response.cookies.set(DEMO_STAFF_COOKIE, staffToken, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 8,
  });
  response.cookies.set(USER_SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  return response;
}
