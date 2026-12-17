import { NextResponse } from 'next/server';
import { otpRequestSchema, requestPhoneOtp } from '@/server/otp';
import {
  getGlobalRateLimiter,
  MAX_OTP_REQUESTS_PER_IP_PER_HOUR,
} from '@/server/rateLimit';
import { checkSameOriginCsrf, getClientIp } from '@/server/security';

export async function POST(request: Request) {
  const csrfError = checkSameOriginCsrf(request);
  if (csrfError) return csrfError;

  const ip = getClientIp(request);
  const ipLimit = getGlobalRateLimiter().consume(
    `otp:ip:${ip}`,
    MAX_OTP_REQUESTS_PER_IP_PER_HOUR,
    60 * 60 * 1000,
  );
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: 'Too many OTP requests from this network. Try again later.' },
      { status: 429, headers: { 'Retry-After': String(ipLimit.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = otpRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid phone number' },
      { status: 400 },
    );
  }

  const challenge = await requestPhoneOtp(parsed.data.phone);
  return NextResponse.json(challenge);
}
