import { NextResponse } from 'next/server';
import { getGlobalMediaAlertStore } from '@/server/mediaAlert';
import { staffErrorResponse } from '@/server/staff-api-helpers';
import { assertAdminRole, resolveStaffActor } from '@/server/staff-auth';

export async function GET() {
  try {
    const actor = await resolveStaffActor();
    assertAdminRole(actor);
    const alerts = await getGlobalMediaAlertStore().listAll();
    return NextResponse.json({ alerts });
  } catch (err) {
    return staffErrorResponse(err);
  }
}
