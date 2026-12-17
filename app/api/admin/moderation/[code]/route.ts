import { NextResponse } from 'next/server';
import { z } from 'zod';
import { moderateGrievanceItem } from '@/server/grievance-repository';
import { moderateDecisionSchema } from '@/server/moderation';
import { checkSameOriginCsrf } from '@/server/security';
import { staffErrorResponse } from '@/server/staff-api-helpers';
import { resolveStaffActor } from '@/server/staff-auth';

const codeParamSchema = z
  .string()
  .trim()
  .regex(/^GS-\d{4}-\d{6}$/i);

export async function POST(request: Request, context: { params: { code: string } }) {
  const csrfError = checkSameOriginCsrf(request);
  if (csrfError) return csrfError;

  try {
    const actor = await resolveStaffActor();
    const code = codeParamSchema.parse(context.params.code);
    const body = await request.json();
    const decision = moderateDecisionSchema.parse(body);
    const updated = moderateGrievanceItem(code, actor, decision);
    return NextResponse.json({ ok: true, item: updated });
  } catch (err) {
    return staffErrorResponse(err);
  }
}
