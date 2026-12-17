import { NextResponse } from 'next/server';
import { AuthRequiredError, requireSessionUser } from '@/server/auth-session';
import { listCitizenOwnGrievances } from '@/server/grievance-repository';

export async function GET() {
  try {
    const user = await requireSessionUser();
    const grievances = await listCitizenOwnGrievances(user);
    return NextResponse.json({ user: { id: user.id, fullName: user.fullName }, grievances });
  } catch (err) {
    if (err instanceof AuthRequiredError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: 'Failed to load complaints' }, { status: 500 });
  }
}
