import { NextResponse } from 'next/server';
import { staffErrorResponse } from '@/server/staff-api-helpers';
import { resolveStaffActor } from '@/server/staff-auth';
import {
  buildAnalyticsCsv,
  computeSuperAdminAnalytics,
  getStaffWorkspaceStore,
} from '@/server/staff-service';

export async function GET() {
  try {
    const actor = await resolveStaffActor();
    const analytics = computeSuperAdminAnalytics(getStaffWorkspaceStore(), actor);
    const csv = buildAnalyticsCsv(analytics);

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="gramsetu-analytics.csv"',
      },
    });
  } catch (err) {
    return staffErrorResponse(err);
  }
}
