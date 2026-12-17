import { NextResponse } from 'next/server';
import { staffErrorResponse } from '@/server/staff-api-helpers';
import { assertAdminRole, resolveStaffActor } from '@/server/staff-auth';
import {
  editSlaSchema,
  getStaffWorkspaceStore,
  listSlaPolicies,
  updateCategorySlaPolicy,
} from '@/server/staff-service';

export async function GET() {
  try {
    const actor = await resolveStaffActor();
    assertAdminRole(actor);
    const store = getStaffWorkspaceStore();
    return NextResponse.json({
      policies: listSlaPolicies(store),
      auditLogs: store.slaAuditLogs,
    });
  } catch (err) {
    return staffErrorResponse(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await resolveStaffActor();
    const body = await request.json();
    const parsed = editSlaSchema.parse(body);
    const audit = updateCategorySlaPolicy(getStaffWorkspaceStore(), actor, parsed);
    return NextResponse.json({ ok: true, audit });
  } catch (err) {
    return staffErrorResponse(err);
  }
}
