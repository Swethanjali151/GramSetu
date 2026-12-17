import { NextResponse } from 'next/server';
import { staffErrorResponse } from '@/server/staff-api-helpers';
import { resolveStaffActor } from '@/server/staff-auth';
import {
  computeOfficerPerformance,
  computeSuperAdminAnalytics,
  getStaffWorkspaceStore,
} from '@/server/staff-service';

export async function GET() {
  try {
    const actor = await resolveStaffActor();
    const store = getStaffWorkspaceStore();
    const performance = computeOfficerPerformance(store, actor);
    const analytics = computeSuperAdminAnalytics(store, actor);
    return NextResponse.json({ actor, performance, analytics });
  } catch (err) {
    return staffErrorResponse(err);
  }
}
