import { NextResponse } from 'next/server';
import { z } from 'zod';
import { SUPPORTED_LOCALES } from '@/lib/i18n/locales';
import { MAX_PHOTOS_PER_KIND, validatePhotoDataUrl } from '@/lib/validation/upload';
import { AuthRequiredError, requireSessionUser } from '@/server/auth-session';
import { createCitizenGrievance } from '@/server/grievance-repository';
import { MediaServiceError } from '@/server/media-service';
import { getVerifiedPhoneFromCookies, hashPhoneIdentifier, verifyPhoneToken } from '@/server/otp';
import {
  getGlobalRateLimiter,
  MAX_COMPLAINTS_PER_IP_PER_DAY,
  MAX_COMPLAINTS_PER_PHONE_PER_DAY,
} from '@/server/rateLimit';
import { checkSameOriginCsrf, getClientIp } from '@/server/security';

const DAY_MS = 24 * 60 * 60 * 1000;

const createGrievanceSchema = z.object({
  description: z.string().trim().min(5).max(2000),
  language: z.enum(SUPPORTED_LOCALES),
  category_id: z.string().uuid().optional().nullable(),
  village_jurisdiction_id: z.string().uuid(),
  lat: z.number().min(-90).max(90).optional().nullable(),
  lng: z.number().min(-180).max(180).optional().nullable(),
  photo_data_url: z.string().max(450_000).optional().nullable(),
  before_media_ids: z.array(z.string().uuid()).max(MAX_PHOTOS_PER_KIND).optional().default([]),
  consent_public_identity: z.boolean().default(false),
  citizen_name: z.string().trim().max(120).optional().nullable(),
  phone_verification_token: z.string().optional(),
});

export async function POST(request: Request) {
  const csrfError = checkSameOriginCsrf(request);
  if (csrfError) return csrfError;

  let user;
  try {
    user = await requireSessionUser();
  } catch (err) {
    if (err instanceof AuthRequiredError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = createGrievanceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  // 1. Verify citizen phone via authenticated session phone or OTP cookie/token
  const verifiedPhone =
    (user.phone && user.phone.length >= 10 ? user.phone : null) ??
    verifyPhoneToken(parsed.data.phone_verification_token) ??
    getVerifiedPhoneFromCookies();

  if (!verifiedPhone) {
    return NextResponse.json(
      { error: 'Phone number OTP verification is required before filing a complaint.' },
      { status: 401 },
    );
  }

  // 2. Enforce per-phone and per-IP rate limits (5 complaints/day/phone, 20/day/IP)
  const limiter = getGlobalRateLimiter();
  const phoneKey = `grievance:phone:${hashPhoneIdentifier(verifiedPhone)}`;
  const phoneLimit = limiter.consume(phoneKey, MAX_COMPLAINTS_PER_PHONE_PER_DAY, DAY_MS);
  if (!phoneLimit.allowed) {
    return NextResponse.json(
      { error: 'Daily complaint limit reached (max 5 complaints per day per phone).' },
      { status: 429, headers: { 'Retry-After': String(phoneLimit.retryAfterSeconds) } },
    );
  }

  const ip = getClientIp(request);
  const ipLimit = limiter.consume(`grievance:ip:${ip}`, MAX_COMPLAINTS_PER_IP_PER_DAY, DAY_MS);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: 'Daily complaint limit reached for this network.' },
      { status: 429, headers: { 'Retry-After': String(ipLimit.retryAfterSeconds) } },
    );
  }

  // 3. Validate legacy inline photo if supplied
  if (parsed.data.photo_data_url) {
    const uploadCheck = validatePhotoDataUrl(parsed.data.photo_data_url);
    if (!uploadCheck.ok) {
      return NextResponse.json({ error: uploadCheck.error }, { status: 400 });
    }
  }

  try {
    const created = await createCitizenGrievance({
      ...parsed.data,
      citizen_id: user.id,
      citizen_name: parsed.data.citizen_name ?? user.fullName,
      citizen_email: user.email,
      citizen_phone: verifiedPhone,
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    if (err instanceof MediaServiceError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create grievance' },
      { status: 400 },
    );
  }
}
