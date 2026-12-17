import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { FICTIONAL_CATEGORIES, FICTIONAL_DEPARTMENTS } from '@/lib/data/fictional-seed';
import { assertOfficerCanActOnGrievance, type StaffActor } from '@/server/staff-auth';

export class CostValidationError extends Error {
  constructor(
    public readonly statusCode: 400 | 403 | 404 | 405,
    message: string,
  ) {
    super(message);
    this.name = 'CostValidationError';
  }
}

export interface GrievanceCostSummary {
  grievance_id: string;
  estimated: number;
  sanctioned: number;
  spent: number;
  pending: number; // Strictly server-computed: sanctioned - spent
  explanation: string | null;
  closed_pending_reason: string | null;
  updated_at: string;
}

export interface CostEntryRecord {
  readonly id: string;
  readonly grievance_id: string;
  readonly officer_id: string | null;
  readonly amount: number;
  readonly description: string;
  readonly receipt_media_id: string | null;
  readonly receipt_path: string | null;
  readonly created_at: string;
}

export interface DepartmentCostSummaryRow {
  department_id: string;
  department_name: string;
  works_count: number;
  total_estimated: number;
  total_sanctioned: number;
  total_spent: number;
  total_pending: number;
}

const inrAmountSchema = z
  .number({ invalid_type_error: 'Amount must be a number' })
  .finite()
  .min(0, 'Amount cannot be negative')
  .max(10_000_000_000, 'Amount exceeds valid range')
  .refine(
    (val) => Math.abs(val * 100 - Math.round(val * 100)) < 1e-6,
    'Amount can have at most 2 decimal places',
  );

export const resolveCostInputSchema = z
  .object({
    estimated: inrAmountSchema,
    sanctioned: inrAmountSchema,
    spent: inrAmountSchema,
    explanation: z.string().trim().max(1000).optional().nullable(),
  })
  .superRefine((val, ctx) => {
    if (val.spent > val.sanctioned && (!val.explanation || val.explanation.trim().length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['explanation'],
        message: 'Explanation is required when amount spent exceeds sanctioned amount.',
      });
    }
  });

export const appendCostEntrySchema = z.object({
  amount: inrAmountSchema.refine((v) => v > 0, 'Payment entry amount must be greater than zero'),
  description: z.string().trim().min(2, 'Description is required').max(500),
  receiptMediaId: z.string().uuid().optional().nullable(),
  receiptPath: z.string().max(500).optional().nullable(),
  explanation: z.string().trim().max(1000).optional().nullable(),
});

export const closeWithPendingCheckSchema = z.object({
  closedPendingReason: z.string().trim().max(500).optional().nullable(),
});

export function roundInr(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Formats an INR currency amount with standard Indian digit grouping (e.g. ₹1,25,000.00).
 */
export function formatInr(amount: number, showDecimals = false): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(roundInr(amount));
}

export function computeServerCostSummary(params: {
  grievanceId: string;
  estimated: number;
  sanctioned: number;
  spent: number;
  explanation?: string | null;
  closedPendingReason?: string | null;
  now?: Date;
}): GrievanceCostSummary {
  const parsed = resolveCostInputSchema.safeParse({
    estimated: params.estimated,
    sanctioned: params.sanctioned,
    spent: params.spent,
    explanation: params.explanation ?? null,
  });

  if (!parsed.success) {
    throw new CostValidationError(
      400,
      parsed.error.issues[0]?.message ?? 'Invalid cost breakdown.',
    );
  }

  const estimated = roundInr(parsed.data.estimated);
  const sanctioned = roundInr(parsed.data.sanctioned);
  const spent = roundInr(parsed.data.spent);
  const pending = roundInr(sanctioned - spent);

  return {
    grievance_id: params.grievanceId,
    estimated,
    sanctioned,
    spent,
    pending,
    explanation: parsed.data.explanation?.trim() || null,
    closed_pending_reason: params.closedPendingReason?.trim() || null,
    updated_at: (params.now ?? new Date()).toISOString(),
  };
}

export interface CostMemoryStore {
  summaries: Map<string, GrievanceCostSummary>;
  entries: Map<string, CostEntryRecord[]>;
}

export function createInMemoryCostStore(): CostMemoryStore {
  return {
    summaries: new Map(),
    entries: new Map(),
  };
}

export function getGlobalCostStore(): CostMemoryStore {
  const g = globalThis as typeof globalThis & { __gramsetuCostStore?: CostMemoryStore };
  if (!g.__gramsetuCostStore) {
    const store = createInMemoryCostStore();
    // Seed a realistic resolved work cost summary for sample GS-2026-000003 / g-5 style demo
    const sampleSummary = computeServerCostSummary({
      grievanceId: 'g-seed-resolved-1',
      estimated: 48000,
      sanctioned: 45000,
      spent: 38500,
      explanation: null,
      now: new Date('2026-12-10T10:00:00Z'),
    });
    store.summaries.set('g-seed-resolved-1', sampleSummary);
    store.entries.set('g-seed-resolved-1', [
      Object.freeze({
        id: 'ce-seed-1',
        grievance_id: 'g-seed-resolved-1',
        officer_id: '40000000-0000-4000-8000-000000000001',
        amount: 25000,
        description: 'Handpump cylinder & GI riser pipe procurement',
        receipt_media_id: null,
        receipt_path: null,
        created_at: '2026-12-08T09:30:00Z',
      }),
      Object.freeze({
        id: 'ce-seed-2',
        grievance_id: 'g-seed-resolved-1',
        officer_id: '40000000-0000-4000-8000-000000000001',
        amount: 13500,
        description: 'Platform masonry & installation labour (part payment)',
        receipt_media_id: null,
        receipt_path: null,
        created_at: '2026-12-10T10:00:00Z',
      }),
    ]);
    g.__gramsetuCostStore = store;
  }
  return g.__gramsetuCostStore;
}

export function setInitialResolutionCosts(params: {
  store: CostMemoryStore;
  actor: StaffActor;
  grievance: {
    id: string;
    current_level: number;
    current_officer_id: string | null;
    jurisdiction_id: string;
    department_id: string;
  };
  estimated: number;
  sanctioned: number;
  spent: number;
  explanation?: string | null;
  initialDescription?: string;
  now?: Date;
}): { summary: GrievanceCostSummary; entries: CostEntryRecord[] } {
  assertOfficerCanActOnGrievance(params.actor, params.grievance);

  const now = params.now ?? new Date();
  const summary = computeServerCostSummary({
    grievanceId: params.grievance.id,
    estimated: params.estimated,
    sanctioned: params.sanctioned,
    spent: params.spent,
    explanation: params.explanation,
    now,
  });

  params.store.summaries.set(params.grievance.id, summary);

  const existingEntries = params.store.entries.get(params.grievance.id) ?? [];
  if (summary.spent > 0 && existingEntries.length === 0) {
    const initialEntry: CostEntryRecord = Object.freeze({
      id: randomUUID(),
      grievance_id: params.grievance.id,
      officer_id: params.actor.officerId,
      amount: summary.spent,
      description: params.initialDescription?.trim() || 'Initial work completion expenditure',
      receipt_media_id: null,
      receipt_path: null,
      created_at: now.toISOString(),
    });
    params.store.entries.set(params.grievance.id, [initialEntry]);
  } else if (!params.store.entries.has(params.grievance.id)) {
    params.store.entries.set(params.grievance.id, []);
  }

  return {
    summary,
    entries: [...(params.store.entries.get(params.grievance.id) ?? [])],
  };
}

export function appendCostEntry(params: {
  store: CostMemoryStore;
  actor: StaffActor;
  grievance: {
    id: string;
    current_level: number;
    current_officer_id: string | null;
    jurisdiction_id: string;
    department_id: string;
  };
  amount: number;
  description: string;
  receiptMediaId?: string | null;
  receiptPath?: string | null;
  explanation?: string | null;
  now?: Date;
}): { summary: GrievanceCostSummary; entry: CostEntryRecord; entries: CostEntryRecord[] } {
  assertOfficerCanActOnGrievance(params.actor, params.grievance);

  const parsed = appendCostEntrySchema.safeParse({
    amount: params.amount,
    description: params.description,
    receiptMediaId: params.receiptMediaId ?? null,
    receiptPath: params.receiptPath ?? null,
    explanation: params.explanation ?? null,
  });

  if (!parsed.success) {
    throw new CostValidationError(
      400,
      parsed.error.issues[0]?.message ?? 'Invalid cost entry.',
    );
  }

  const now = params.now ?? new Date();
  const currentSummary = params.store.summaries.get(params.grievance.id) ?? {
    grievance_id: params.grievance.id,
    estimated: 0,
    sanctioned: 0,
    spent: 0,
    pending: 0,
    explanation: null,
    closed_pending_reason: null,
    updated_at: now.toISOString(),
  };

  const nextSpent = roundInr(currentSummary.spent + parsed.data.amount);
  const effectiveExplanation = parsed.data.explanation?.trim() || currentSummary.explanation;

  const updatedSummary = computeServerCostSummary({
    grievanceId: params.grievance.id,
    estimated: currentSummary.estimated,
    sanctioned: currentSummary.sanctioned,
    spent: nextSpent,
    explanation: effectiveExplanation,
    closedPendingReason: currentSummary.closed_pending_reason,
    now,
  });

  const entry: CostEntryRecord = Object.freeze({
    id: randomUUID(),
    grievance_id: params.grievance.id,
    officer_id: params.actor.officerId,
    amount: roundInr(parsed.data.amount),
    description: parsed.data.description,
    receipt_media_id: parsed.data.receiptMediaId ?? null,
    receipt_path: parsed.data.receiptPath ?? null,
    created_at: now.toISOString(),
  });

  const prev = params.store.entries.get(params.grievance.id) ?? [];
  const nextEntries = [...prev, entry];
  params.store.entries.set(params.grievance.id, nextEntries);
  params.store.summaries.set(params.grievance.id, updatedSummary);

  return {
    summary: updatedSummary,
    entry,
    entries: [...nextEntries],
  };
}

/**
 * Append-only enforcement guard mirroring Postgres REVOKE UPDATE/DELETE & trigger.
 */
export function forbidCostEntryMutation(operation: 'UPDATE' | 'DELETE'): never {
  throw new CostValidationError(
    405,
    `cost_entries is append-only; ${operation} operations are forbidden.`,
  );
}

export function validateCloseTransition(params: {
  summary: GrievanceCostSummary | null;
  closedPendingReason?: string | null;
}): { ok: true; reason: string | null } | { ok: false; error: string } {
  const pending = params.summary?.pending ?? 0;
  const reason = params.closedPendingReason?.trim() ?? '';

  if (pending > 0 && reason.length < 3) {
    return {
      ok: false,
      error:
        'Cannot mark grievance Closed while pending payment remains above ₹0 unless an officer records a closure reason.',
    };
  }

  return { ok: true, reason: reason || null };
}

export function computeDepartmentSpendingSummary(
  store: CostMemoryStore,
  grievances: Iterable<{ id: string; category_id: string }>,
): DepartmentCostSummaryRow[] {
  const catToDept = new Map(FICTIONAL_CATEGORIES.map((c) => [c.id, c.department_id]));
  const buckets = new Map<string, DepartmentCostSummaryRow>();

  for (const dept of FICTIONAL_DEPARTMENTS) {
    buckets.set(dept.id, {
      department_id: dept.id,
      department_name: dept.name_en,
      works_count: 0,
      total_estimated: 0,
      total_sanctioned: 0,
      total_spent: 0,
      total_pending: 0,
    });
  }

  for (const g of Array.from(grievances)) {
    const summary = store.summaries.get(g.id);
    if (!summary) continue;
    const deptId = catToDept.get(g.category_id);
    if (!deptId) continue;
    const bucket = buckets.get(deptId);
    if (!bucket) continue;

    bucket.works_count += 1;
    bucket.total_estimated = roundInr(bucket.total_estimated + summary.estimated);
    bucket.total_sanctioned = roundInr(bucket.total_sanctioned + summary.sanctioned);
    bucket.total_spent = roundInr(bucket.total_spent + summary.spent);
    bucket.total_pending = roundInr(bucket.total_pending + summary.pending);
  }

  return Array.from(buckets.values());
}
