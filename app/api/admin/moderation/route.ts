import { NextResponse } from 'next/server';
import { listModerationQueue } from '@/server/grievance-repository';
import { staffErrorResponse } from '@/server/staff-api-helpers';
import { assertAdminRole, resolveStaffActor } from '@/server/staff-auth';

export async function GET() {
  try {
    const actor = await resolveStaffActor();
    assertAdminRole(actor);
    return NextResponse.json({ items: listModerationQueue() });
  } catch (err) {
    return staffErrorResponse(err);
  }
}
