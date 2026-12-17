import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getServerEnv } from '@/lib/env';
import { createSupabaseEscalationStore, runEscalationBatch } from '@/server/escalation';

function isAuthorizedCronRequest(request: Request, expectedSecret: string): boolean {
  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return false;
  }
  const token = authHeader.slice('Bearer '.length);
  const tokenBuf = Buffer.from(token);
  const secretBuf = Buffer.from(expectedSecret);
  if (tokenBuf.length !== secretBuf.length) {
    return false;
  }
  return timingSafeEqual(tokenBuf, secretBuf);
}

async function handleEscalationRun(request: Request) {
  const env = getServerEnv();
  if (!isAuthorizedCronRequest(request, env.CRON_SECRET)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const store = createSupabaseEscalationStore();
  const maxBatches = 10;
  const batchSize = 50;

  let totalClaimed = 0;
  const escalatedIds: string[] = [];
  const disclosedIds: string[] = [];
  const reminder50Ids: string[] = [];
  const reminder90Ids: string[] = [];

  for (let i = 0; i < maxBatches; i++) {
    const batch = await runEscalationBatch(store, { batchSize, now: new Date() });
    totalClaimed += batch.claimedCount;
    escalatedIds.push(...batch.escalatedIds);
    disclosedIds.push(...batch.disclosedIds);
    reminder50Ids.push(...batch.reminder50Ids);
    reminder90Ids.push(...batch.reminder90Ids);

    if (batch.claimedCount < batchSize) {
      break;
    }
  }

  return NextResponse.json({
    ok: true,
    totalClaimed,
    escalatedCount: escalatedIds.length,
    disclosedCount: disclosedIds.length,
    reminder50Count: reminder50Ids.length,
    reminder90Count: reminder90Ids.length,
  });
}

export async function POST(request: Request) {
  return handleEscalationRun(request);
}

export async function GET(request: Request) {
  return handleEscalationRun(request);
}
