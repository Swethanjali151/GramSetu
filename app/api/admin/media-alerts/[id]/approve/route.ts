import { NextResponse } from 'next/server';
import { approveAndSendMediaAlert, getGlobalMediaAlertStore, MediaAlertError } from '@/server/mediaAlert';
import { staffErrorResponse } from '@/server/staff-api-helpers';
import { assertAdminRole, resolveStaffActor } from '@/server/staff-auth';

export async function POST(
  _request: Request,
  context: { params: { id: string } },
) {
  try {
    const actor = await resolveStaffActor();
    assertAdminRole(actor);

    const result = await approveAndSendMediaAlert(
      getGlobalMediaAlertStore(),
      context.params.id,
      actor.profileId,
    );
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof MediaAlertError) {
      const status = err.code === 'NOT_FOUND' ? 404 : err.code === 'RATE_LIMITED' ? 429 : 400;
      return NextResponse.json({ error: err.message, code: err.code }, { status });
    }
    return staffErrorResponse(err);
  }
}
