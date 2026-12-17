import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AuthRequiredError, requireSessionUser } from '@/server/auth-session';
import { verifyCitizenGrievanceResolution } from '@/server/grievance-repository';
import { MediaServiceError } from '@/server/media-service';
import { checkSameOriginCsrf } from '@/server/security';

const verifySchema = z.object({
  decision: z.enum(['confirm', 'reopen']),
  reason: z.string().trim().max(1000).optional(),
  reopenMediaId: z.string().uuid().optional().nullable(),
});

export async function POST(
  request: Request,
  context: { params: { code: string } },
) {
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

  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid verification request' },
      { status: 400 },
    );
  }

  try {
    const updated = await verifyCitizenGrievanceResolution({
      publicCode: context.params.code,
      citizen: user,
      decision: parsed.data.decision,
      reason: parsed.data.reason,
      reopenMediaId: parsed.data.reopenMediaId,
    });
    return NextResponse.json({ ok: true, grievance: updated });
  } catch (err) {
    if (err instanceof MediaServiceError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.statusCode });
    }
    if (err instanceof Error) {
      const msg = err.message;
      const status = msg.toLowerCase().includes('forbidden')
        ? 403
        : msg.toLowerCase().includes('not found')
          ? 404
          : 400;
      return NextResponse.json({ error: msg }, { status });
    }
    return NextResponse.json({ error: 'Verification failed' }, { status: 400 });
  }
}
