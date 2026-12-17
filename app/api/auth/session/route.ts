import { NextResponse } from 'next/server';
import { SESSION_MAX_AGE_SECONDS, USER_SESSION_COOKIE } from '@/lib/auth/token';
import { LOCALE_COOKIE_NAME } from '@/lib/i18n/locales';
import {
  AuthRequiredError,
  completeAuthSchema,
  completePhoneOtpAuth,
  resolveSessionUser,
} from '@/server/auth-session';
import { OTP_COOKIE_NAME } from '@/server/otp';
import { checkSameOriginCsrf } from '@/server/security';
import { DEMO_STAFF_COOKIE } from '@/server/staff-auth';

export async function GET() {
  const user = await resolveSessionUser();
  return NextResponse.json({
    authenticated: Boolean(user),
    user,
  });
}

export async function POST(request: Request) {
  const csrfError = checkSameOriginCsrf(request);
  if (csrfError) return csrfError;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = completeAuthSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid auth details' },
      { status: 400 },
    );
  }

  try {
    const result = await completePhoneOtpAuth(parsed.data);
    const response = NextResponse.json({
      authenticated: true,
      user: result.user,
      redirectTo: result.redirectTo,
    });

    response.cookies.set(USER_SESSION_COOKIE, result.token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: SESSION_MAX_AGE_SECONDS,
    });

    response.cookies.set(LOCALE_COOKIE_NAME, result.user.preferredLanguage, {
      httpOnly: false,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    });

    return response;
  } catch (err) {
    if (err instanceof AuthRequiredError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: 'Authentication failed' }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const csrfError = checkSameOriginCsrf(request);
  if (csrfError) return csrfError;

  const response = NextResponse.json({ authenticated: false });
  response.cookies.delete(USER_SESSION_COOKIE);
  response.cookies.delete(DEMO_STAFF_COOKIE);
  response.cookies.delete(OTP_COOKIE_NAME);
  return response;
}
