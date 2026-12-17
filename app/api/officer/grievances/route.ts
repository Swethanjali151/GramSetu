import { NextResponse } from 'next/server';
import { staffErrorResponse } from '@/server/staff-api-helpers';
import { resolveStaffActor } from '@/server/staff-auth';
import { getStaffWorkspaceStore, listAuthorizedGrievances } from '@/server/staff-service';

export async function GET(request: Request) {
  try {
    const actor = await resolveStaffActor();
    const { searchParams } = new URL(request.url);
    const items = listAuthorizedGrievances(getStaffWorkspaceStore(), actor, {
      status: searchParams.get('status') || undefined,
      categoryId: searchParams.get('categoryId') || undefined,
      villageId: searchParams.get('villageId') || undefined,
    });
    return NextResponse.json({ actor, items });
  } catch (err) {
    return staffErrorResponse(err);
  }
}
