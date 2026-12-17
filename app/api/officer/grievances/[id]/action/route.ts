import { NextResponse } from 'next/server';
import { validatePhotoDataUrl } from '@/lib/validation/upload';
import { notifyCitizenGrievanceResolved } from '@/server/grievance-repository';
import { checkSameOriginCsrf } from '@/server/security';
import { staffErrorResponse } from '@/server/staff-api-helpers';
import { resolveStaffActor } from '@/server/staff-auth';
import {
  getStaffWorkspaceStore,
  officerActionSchema,
  performOfficerAction,
} from '@/server/staff-service';

export async function POST(
  request: Request,
  context: { params: { id: string } },
) {
  const csrfError = checkSameOriginCsrf(request);
  if (csrfError) return csrfError;

  try {
    const actor = await resolveStaffActor();
    const body = await request.json();
    const parsed = officerActionSchema.parse(body);

    if (
      (parsed.action === 'add_comment' || parsed.action === 'mark_resolved') &&
      parsed.photo_proof_url
    ) {
      const photoCheck = validatePhotoDataUrl(parsed.photo_proof_url);
      if (!photoCheck.ok) {
        return NextResponse.json({ error: photoCheck.error }, { status: 400 });
      }
    }

    const updated = performOfficerAction(
      getStaffWorkspaceStore(),
      actor,
      context.params.id,
      parsed,
    );

    if (parsed.action === 'resolve_work' || parsed.action === 'mark_resolved') {
      await notifyCitizenGrievanceResolved(updated.public_code, parsed.note);
    }

    return NextResponse.json({ ok: true, grievance: updated });
  } catch (err) {
    return staffErrorResponse(err);
  }
}
