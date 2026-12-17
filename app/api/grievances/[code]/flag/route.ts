import { NextResponse } from 'next/server';
import { z } from 'zod';
import { flagCitizenGrievance } from '@/server/grievance-repository';
import { flagGrievanceSchema } from '@/server/moderation';
import { getVerifiedPhoneFromCookies, hashPhoneIdentifier } from '@/server/otp';
import { checkSameOriginCsrf } from '@/server/security';
import { resolveStaffActor } from '@/server/staff-auth';

const codeParamSchema = z
  .string()
  .trim()
  .regex(/^GS-\d{4}-\d{6}$/i);

export async function POST(request: Request, context: { params: { code: string } }) {
  const csrfError = checkSameOriginCsrf(request);
  if (csrfError) return csrfError;

  const codeParsed = codeParamSchema.safeParse(context.params.code);
  if (!codeParsed.success) {
    return NextResponse.json({ error: 'Invalid complaint code' }, { status: 400 });
  }

  let actorId: string | null = null;
  try {
    const staff = await resolveStaffActor();
    actorId = staff.profileId;
  } catch {
    const phone = getVerifiedPhoneFromCookies();
    if (phone) {
      actorId = `phone:${hashPhoneIdentifier(phone).slice(0, 16)}`;
    }
  }

  if (!actorId) {
    return NextResponse.json(
      { error: 'Authentication or OTP verification required.' },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = flagGrievanceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const flagged = flagCitizenGrievance({
      publicCode: codeParsed.data,
      actorId,
      reason: parsed.data.reason,
    });
    return NextResponse.json({ ok: true, flagged });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Not found';
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
