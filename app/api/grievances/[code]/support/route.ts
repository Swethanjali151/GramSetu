import { NextResponse } from 'next/server';
import { z } from 'zod';
import { supportExistingCitizenGrievance } from '@/server/grievance-repository';
import { getVerifiedPhoneFromCookies, verifyPhoneToken } from '@/server/otp';
import { checkSameOriginCsrf } from '@/server/security';

const codeParamSchema = z
  .string()
  .trim()
  .regex(/^GS-\d{4}-\d{6}$/i, 'Invalid complaint code');
const bodySchema = z.object({
  phone_verification_token: z.string().optional(),
});

export async function POST(request: Request, context: { params: { code: string } }) {
  const csrfError = checkSameOriginCsrf(request);
  if (csrfError) return csrfError;

  const codeParsed = codeParamSchema.safeParse(context.params.code);
  if (!codeParsed.success) {
    return NextResponse.json({ error: 'Invalid complaint code' }, { status: 400 });
  }

  const rawBody = await request.json().catch(() => ({}));
  const parsedBody = bodySchema.safeParse(rawBody);
  const token = parsedBody.success ? parsedBody.data.phone_verification_token : undefined;

  const verifiedPhone = verifyPhoneToken(token) ?? getVerifiedPhoneFromCookies();
  if (!verifiedPhone) {
    return NextResponse.json(
      { error: 'Phone OTP verification is required to support a complaint.' },
      { status: 401 },
    );
  }

  try {
    const result = supportExistingCitizenGrievance({
      publicCode: codeParsed.data,
      supporterPhone: verifiedPhone,
    });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to support complaint';
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
