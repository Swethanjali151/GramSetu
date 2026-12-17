import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
  assertDemoModeAllowed,
  createSupabaseEscalationStore,
  EscalationDomainError,
  simulateDaysForGrievance,
  simulateDaysInputSchema,
} from '@/server/escalation';

export async function POST(request: Request) {
  try {
    assertDemoModeAllowed();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Demo mode forbidden';
    return NextResponse.json({ error: message }, { status: 403 });
  }

  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  const role = (profile as { role?: string } | null)?.role;
  if (role !== 'dept_admin' && role !== 'super_admin') {
    return NextResponse.json({ error: 'Admin role required' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = simulateDaysInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const store = createSupabaseEscalationStore();
    const outcome = await simulateDaysForGrievance(store, {
      grievanceId: parsed.data.grievanceId,
      days: parsed.data.days,
    });

    return NextResponse.json({
      demoMode: true,
      grievance: outcome.grievance,
      batchResult: outcome.batchResult,
    });
  } catch (err) {
    if (err instanceof EscalationDomainError) {
      const status = err.code === 'NOT_FOUND' ? 404 : 400;
      return NextResponse.json({ error: err.message, code: err.code }, { status });
    }
    throw err;
  }
}
