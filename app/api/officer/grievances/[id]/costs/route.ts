import { NextResponse } from 'next/server';
import {
  appendCostEntry,
  forbidCostEntryMutation,
  getGlobalCostStore,
} from '@/server/cost-service';
import { getStoredMediaById } from '@/server/media-service';
import { checkSameOriginCsrf } from '@/server/security';
import { staffErrorResponse } from '@/server/staff-api-helpers';
import { assertOfficerCanActOnGrievance, resolveStaffActor } from '@/server/staff-auth';
import { getStaffWorkspaceStore } from '@/server/staff-service';

export async function GET(
  _request: Request,
  context: { params: { id: string } },
) {
  try {
    const actor = await resolveStaffActor();
    const store = getStaffWorkspaceStore();
    const g = store.grievances.get(context.params.id);
    if (!g) {
      return NextResponse.json({ error: 'Grievance not found' }, { status: 404 });
    }
    assertOfficerCanActOnGrievance(actor, g);

    const costStore = getGlobalCostStore();
    return NextResponse.json({
      summary: costStore.summaries.get(g.id) ?? null,
      entries: costStore.entries.get(g.id) ?? [],
    });
  } catch (err) {
    return staffErrorResponse(err);
  }
}

export async function POST(
  request: Request,
  context: { params: { id: string } },
) {
  const csrfError = checkSameOriginCsrf(request);
  if (csrfError) return csrfError;

  try {
    const actor = await resolveStaffActor();
    const store = getStaffWorkspaceStore();
    const g = store.grievances.get(context.params.id);
    if (!g) {
      return NextResponse.json({ error: 'Grievance not found' }, { status: 404 });
    }

    const body = (await request.json()) as {
      amount?: number;
      description?: string;
      receiptMediaId?: string | null;
      explanation?: string | null;
    };

    let receiptPath: string | null = null;
    if (body.receiptMediaId) {
      const media = getStoredMediaById(body.receiptMediaId);
      if (!media || media.kind !== 'receipt') {
        return NextResponse.json({ error: 'Invalid cost receipt upload' }, { status: 400 });
      }
      media.grievanceId = g.id;
      receiptPath = media.storagePath;
    }

    const now = new Date();
    const result = appendCostEntry({
      store: getGlobalCostStore(),
      actor,
      grievance: g,
      amount: Number(body.amount),
      description: String(body.description ?? ''),
      receiptMediaId: body.receiptMediaId ?? null,
      receiptPath,
      explanation: body.explanation ?? null,
      now,
    });

    // Write immutable audit event on cost entry addition
    g.events.push({
      id: `evt-cost-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      grievance_id: g.id,
      type: 'comment',
      actor_id: actor.profileId,
      from_level: g.current_level,
      to_level: g.current_level,
      note: `Recorded payment entry of ₹${result.entry.amount}: ${result.entry.description}`,
      attachment_urls: body.receiptMediaId ? [`/api/media/signed/${body.receiptMediaId}`] : [],
      created_at: now.toISOString(),
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return staffErrorResponse(err);
  }
}

export async function PUT() {
  try {
    forbidCostEntryMutation('UPDATE');
  } catch (err) {
    return staffErrorResponse(err);
  }
}

export async function PATCH() {
  try {
    forbidCostEntryMutation('UPDATE');
  } catch (err) {
    return staffErrorResponse(err);
  }
}

export async function DELETE() {
  try {
    forbidCostEntryMutation('DELETE');
  } catch (err) {
    return staffErrorResponse(err);
  }
}
