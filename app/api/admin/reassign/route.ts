import { NextResponse } from 'next/server';
import { staffErrorResponse } from '@/server/staff-api-helpers';
import { resolveStaffActor } from '@/server/staff-auth';
import { getStaffWorkspaceStore, reassignGrievance, reassignSchema } from '@/server/staff-service';

export async function POST(request: Request) {
  try {
    const actor = await resolveStaffActor();
    const body = await request.json();
    const parsed = reassignSchema.parse(body);
    const updated = reassignGrievance(getStaffWorkspaceStore(), actor, parsed);
    return NextResponse.json({ ok: true, grievance: updated });
  } catch (err) {
    return staffErrorResponse(err);
  }
}
