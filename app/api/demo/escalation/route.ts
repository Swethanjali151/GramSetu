import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  createDemoSampleComplaint,
  fastForwardDemoBy7Days,
  fastForwardDemoToFinalLevel,
  getDemoSnapshot,
} from '@/server/demo-sandbox';
import { assertDemoModeAllowed } from '@/server/escalation';
import { checkSameOriginCsrf } from '@/server/security';

const demoActionSchema = z.object({
  action: z.enum(['create_sample', 'fast_forward_7_days', 'fast_forward_to_final_level']),
});

export async function GET() {
  try {
    assertDemoModeAllowed();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Demo mode disabled';
    return NextResponse.json({ error: msg }, { status: 403 });
  }

  return NextResponse.json({ snapshot: getDemoSnapshot() });
}

export async function POST(request: Request) {
  const csrfError = checkSameOriginCsrf(request);
  if (csrfError) return csrfError;

  try {
    assertDemoModeAllowed();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Demo mode disabled';
    return NextResponse.json({ error: msg }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = demoActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid demo action' }, { status: 400 });
  }

  let snapshot;
  if (parsed.data.action === 'create_sample') {
    snapshot = createDemoSampleComplaint();
  } else if (parsed.data.action === 'fast_forward_7_days') {
    snapshot = await fastForwardDemoBy7Days();
  } else {
    snapshot = await fastForwardDemoToFinalLevel();
  }

  return NextResponse.json({ demoMode: true, snapshot });
}
