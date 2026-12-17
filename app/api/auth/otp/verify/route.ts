import { NextResponse } from 'next/server';
import { OTP_COOKIE_NAME, otpVerifySchema, verifyPhoneOtp } from '@/server/otp';
import { checkSameOriginCsrf } from '@/server/security';

export async function POST(request: Request) {
  const csrfError = checkSameOriginCsrf(request);
  if (csrfError) return csrfError;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = otpVerifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid OTP format' },
      { status: 400 },
    );
  }

  const result = await verifyPhoneOtp(parsed.data.phone, parsed.data.code);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  const response = NextResponse.json({
    verified: true,
    phone: result.phone,
    verificationToken: result.token,
  });

  response.cookies.set(OTP_COOKIE_NAME, result.token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24,
  });

  return response;
}
