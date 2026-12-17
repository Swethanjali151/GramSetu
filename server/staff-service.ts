import { addDays, differenceInDays, differenceInHours, subDays } from 'date-fns';
import { z } from 'zod';
import {
  buildSeedGrievances,
  FICTIONAL_CATEGORIES,
  FICTIONAL_DEPARTMENTS,
  FICTIONAL_JURISDICTIONS,
  FICTIONAL_OFFICERS,
} from '@/lib/data/fictional-seed';
import {
  computeDepartmentSpendingSummary,
  CostValidationError,
  getGlobalCostStore,
  setInitialResolutionCosts,
  validateCloseTransition,
  type DepartmentCostSummaryRow,
  type GrievanceCostSummary,
} from '@/server/cost-service';
import { attachMediaToGrievance, MediaServiceError } from '@/server/media-service';
import {
  assertAdminRole,
  assertOfficerCanActOnGrievance,
  type StaffActor,
} from '@/server/staff-auth';

export type SlaUrgency = 'green' | 'amber' | 'red' | 'overdue' | 'paused' | 'resolved';

export type StaffGrievanceStatus =
  | 'open'
  | 'in_progress'
  | 'need_info'
  | 'resolved'
  | 'resolved_payment_pending'
  | 'closed'
  | 'public_disclosure';

export interface StaffEvent {
  id: string;
  grievance_id: string;
  type:
    | 'created'
    | 'routed'
    | 'assigned'
    | 'status_change'
    | 'comment'
    | 'escalated'
    | 'reminder'
    | 'media_alert'
    | 'resolved'
    | 'reopened';
  actor_id: string | null;
  from_level: number | null;
  to_level: number | null;
  note: string | null;
  attachment_urls: string[];
  created_at: string;
}

export interface StaffGrievanceRecord {
  id: string;
  public_code: string;
  citizen_id?: string;
  category_id: string;
  department_id: string;
  jurisdiction_id: string;
  title: string;
  description: string;
  language: 'en' | 'hi' | 'te';
  status: StaffGrievanceStatus;
  current_level: number;
  current_officer_id: string | null;
  level_entered_at: Date;
  due_at: Date;
  sla_paused_at: Date | null;
  resolved_at: Date | null;
  created_at: Date;
  events: StaffEvent[];
}

export interface StaffGrievanceListItem {
  id: string;
  public_code: string;
  category_id: string;
  category_name: string;
  department_id: string;
  jurisdiction_id: string;
  village_name: string;
  title: string;
  status: StaffGrievanceStatus;
  current_level: number;
  current_officer_id: string | null;
  officer_designation: string;
  level_entered_at: string;
  due_at: string;
  sla_paused_at: string | null;
  urgency: SlaUrgency;
  hours_left: number;
  percent_remaining: number;
}

export interface SlaPolicyRecord {
  category_id: string;
  category_name: string;
  department_id: string;
  level: number;
  sla_days: number;
}

export interface SlaPolicyAuditRecord {
  id: string;
  category_id: string;
  level: number;
  old_sla_days: number;
  new_sla_days: number;
  changed_by: string;
  note: string;
  created_at: string;
}

export interface OfficerPerformanceMetric {
  officer_id: string;
  designation: string;
  department_name: string;
  level: number;
  assigned_count: number;
  resolved_count: number;
  overdue_count: number;
  avg_resolution_days: number;
  escalation_rate_pct: number;
}

export interface SuperAdminAnalytics {
  totals: {
    total: number;
    open: number;
    resolved: number;
    public_disclosure: number;
  };
  by_department: Array<{
    department_id: string;
    department_name: string;
    total: number;
    open: number;
    resolved: number;
    avg_resolution_days: number;
  }>;
  spending_by_department: DepartmentCostSummaryRow[];
  escalations_by_level: Array<{
    level: number;
    count: number;
  }>;
  top_overdue_categories: Array<{
    category_id: string;
    category_name: string;
    overdue_count: number;
  }>;
  village_heatmap: Array<{
    village_id: string;
    village_name: string;
    mandal_name: string;
    total_count: number;
    overdue_count: number;
    intensity_pct: number;
  }>;
}

export interface StaffWorkspaceStore {
  grievances: Map<string, StaffGrievanceRecord>;
  slaPolicies: Map<string, number>;
  slaAuditLogs: SlaPolicyAuditRecord[];
}

export const officerActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('acknowledge'),
    note: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal('request_info'),
    note: z.string().trim().min(3, 'Please explain what information is needed').max(1000),
  }),
  z.object({
    action: z.literal('update_status'),
    status: z.enum(['open', 'in_progress']),
    note: z.string().trim().min(3).max(1000),
  }),
  z.object({
    action: z.literal('add_comment'),
    note: z.string().trim().min(2).max(1000),
    photo_proof_url: z.string().max(400_000).optional().nullable(),
  }),
  z.object({
    action: z.literal('mark_resolved'),
    note: z.string().trim().min(5, 'Resolution summary is required').max(1000),
    photo_proof_url: z.string().max(400_000).optional().nullable(),
  }),
  z.object({
    action: z.literal('resolve_work'),
    note: z.string().trim().min(5, 'Resolution summary is required').max(1000),
    afterMediaIds: z
      .array(z.string().uuid())
      .min(1, 'At least 1 after-resolution photo is required')
      .max(4, 'At most 4 after-resolution photos are allowed'),
    resolutionStatus: z.enum(['resolved', 'resolved_payment_pending']).default('resolved'),
    cost: z.object({
      estimated: z.number().finite().min(0),
      sanctioned: z.number().finite().min(0),
      spent: z.number().finite().min(0),
      explanation: z.string().trim().max(1000).optional().nullable(),
    }),
  }),
  z.object({
    action: z.literal('mark_closed'),
    closedPendingReason: z.string().trim().max(500).optional().nullable(),
  }),
]);

export type OfficerActionInput = z.infer<typeof officerActionSchema>;

export const reassignSchema = z.object({
  grievanceId: z.string().min(1),
  targetOfficerId: z.string().min(1),
  note: z.string().trim().min(3).max(500),
});

export const editSlaSchema = z.object({
  categoryId: z.string().min(1),
  level: z.number().int().min(1).max(6),
  slaDays: z.number().int().min(1).max(365),
  note: z.string().trim().min(3).max(500),
});

/**
 * Computes color-coded SLA urgency:
 * - green: > 50% time remaining
 * - amber: 10%..50% time remaining
 * - red: < 10% time remaining
 * - overdue: now > due_at
 */
export function computeSlaUrgency(params: {
  status: StaffGrievanceStatus;
  levelEnteredAt: Date;
  dueAt: Date;
  slaPausedAt: Date | null;
  now?: Date;
}): { urgency: SlaUrgency; hoursLeft: number; percentRemaining: number } {
  const now = params.now ?? new Date();

  if (
    params.status === 'resolved' ||
    params.status === 'resolved_payment_pending' ||
    params.status === 'closed'
  ) {
    return { urgency: 'resolved', hoursLeft: 0, percentRemaining: 100 };
  }
  if (params.status === 'need_info' || params.slaPausedAt !== null) {
    const remaining = Math.max(0, differenceInHours(params.dueAt, params.slaPausedAt ?? now));
    return { urgency: 'paused', hoursLeft: remaining, percentRemaining: 50 };
  }

  const totalMs = params.dueAt.getTime() - params.levelEnteredAt.getTime();
  const remainingMs = params.dueAt.getTime() - now.getTime();
  const hoursLeft = Math.round(remainingMs / 3_600_000);

  if (remainingMs < 0) {
    return { urgency: 'overdue', hoursLeft, percentRemaining: 0 };
  }

  const ratio = totalMs > 0 ? remainingMs / totalMs : 0;
  const percentRemaining = Math.max(0, Math.min(100, Math.round(ratio * 100)));

  if (ratio > 0.5) {
    return { urgency: 'green', hoursLeft, percentRemaining };
  }
  if (ratio >= 0.1) {
    return { urgency: 'amber', hoursLeft, percentRemaining };
  }
  return { urgency: 'red', hoursLeft, percentRemaining };
}

export function createSeededStaffStore(now = new Date()): StaffWorkspaceStore {
  const slaPolicies = new Map<string, number>();
  const defaults: Array<[number, number]> = [
    [1, 7],
    [2, 7],
    [3, 7],
    [4, 45],
    [5, 60],
    [6, 30],
  ];
  for (const cat of FICTIONAL_CATEGORIES) {
    for (const [lvl, days] of defaults) {
      slaPolicies.set(`${cat.id}:${lvl}`, days);
    }
  }

  const g1Start = subDays(now, 1); // green (>50% left of 7d)
  const g2Start = subDays(now, 5); // amber (<50% left of 7d)
  const g3Start = subDays(now, 6.7); // red (<10% left of 7d)
  const g4Start = subDays(now, 10); // overdue
  const g5Start = subDays(now, 6); // resolved in 2 days

  const grievances = new Map<string, StaffGrievanceRecord>([
    [
      'g-1',
      {
        id: 'g-1',
        public_code: 'GS-2026-000001',
        category_id: '30000000-0000-4000-8000-000000000002',
        department_id: '20000000-0000-4000-8000-000000000002',
        jurisdiction_id: '10000000-0000-4000-8000-000000001001',
        title: 'Handpump repair near primary school',
        description: 'Handpump near primary school has no water.',
        language: 'en',
        status: 'open',
        current_level: 1,
        current_officer_id: FICTIONAL_OFFICERS[0]!.id,
        level_entered_at: g1Start,
        due_at: addDays(g1Start, 7),
        sla_paused_at: null,
        resolved_at: null,
        created_at: g1Start,
        events: [
          {
            id: 'e-1',
            grievance_id: 'g-1',
            type: 'created',
            actor_id: null,
            from_level: null,
            to_level: 1,
            note: 'Citizen submitted complaint',
            attachment_urls: [],
            created_at: g1Start.toISOString(),
          },
        ],
      },
    ],
    [
      'g-2',
      {
        id: 'g-2',
        public_code: 'GS-2026-000003',
        category_id: '30000000-0000-4000-8000-000000000002',
        department_id: '20000000-0000-4000-8000-000000000002',
        jurisdiction_id: '10000000-0000-4000-8000-000000001001',
        title: 'Overhead tank valve leakage',
        description: 'Drinking water tank valve leaking daily.',
        language: 'te',
        status: 'in_progress',
        current_level: 1,
        current_officer_id: FICTIONAL_OFFICERS[0]!.id,
        level_entered_at: g2Start,
        due_at: addDays(g2Start, 7),
        sla_paused_at: null,
        resolved_at: null,
        created_at: g2Start,
        events: [
          {
            id: 'e-2',
            grievance_id: 'g-2',
            type: 'created',
            actor_id: null,
            from_level: null,
            to_level: 1,
            note: 'Citizen submitted complaint',
            attachment_urls: [],
            created_at: g2Start.toISOString(),
          },
        ],
      },
    ],
    [
      'g-3',
      {
        id: 'g-3',
        public_code: 'GS-2026-000004',
        category_id: '30000000-0000-4000-8000-000000000001',
        department_id: '20000000-0000-4000-8000-000000000001',
        jurisdiction_id: '10000000-0000-4000-8000-000000001002',
        title: 'Culvert broken near Vempalle bridge',
        description: 'Main approach road culvert damaged.',
        language: 'en',
        status: 'open',
        current_level: 1,
        current_officer_id: FICTIONAL_OFFICERS[1]!.id,
        level_entered_at: g3Start,
        due_at: addDays(g3Start, 7),
        sla_paused_at: null,
        resolved_at: null,
        created_at: g3Start,
        events: [
          {
            id: 'e-3',
            grievance_id: 'g-3',
            type: 'created',
            actor_id: null,
            from_level: null,
            to_level: 1,
            note: 'Citizen submitted complaint',
            attachment_urls: [],
            created_at: g3Start.toISOString(),
          },
        ],
      },
    ],
    [
      'g-4',
      {
        id: 'g-4',
        public_code: 'GS-2026-000005',
        category_id: '30000000-0000-4000-8000-000000000001',
        department_id: '20000000-0000-4000-8000-000000000001',
        jurisdiction_id: '10000000-0000-4000-8000-000000001001',
        title: 'Potholes on bus stand lane',
        description: 'Deep potholes on main road.',
        language: 'hi',
        status: 'open',
        current_level: 2,
        current_officer_id: FICTIONAL_OFFICERS[1]!.id,
        level_entered_at: g4Start,
        due_at: addDays(g4Start, 7),
        sla_paused_at: null,
        resolved_at: null,
        created_at: subDays(g4Start, 7),
        events: [
          {
            id: 'e-4a',
            grievance_id: 'g-4',
            type: 'created',
            actor_id: null,
            from_level: null,
            to_level: 1,
            note: 'Citizen submitted complaint',
            attachment_urls: [],
            created_at: subDays(g4Start, 7).toISOString(),
          },
          {
            id: 'e-4b',
            grievance_id: 'g-4',
            type: 'escalated',
            actor_id: null,
            from_level: 1,
            to_level: 2,
            note: 'Auto-escalated to Level 2',
            attachment_urls: [],
            created_at: g4Start.toISOString(),
          },
        ],
      },
    ],
    [
      'g-5',
      {
        id: 'g-5',
        public_code: 'GS-2026-000006',
        category_id: '30000000-0000-4000-8000-000000000002',
        department_id: '20000000-0000-4000-8000-000000000002',
        jurisdiction_id: '10000000-0000-4000-8000-000000001001',
        title: 'Borewell motor starter replaced',
        description: 'Starter coil burned out near temple borewell.',
        language: 'en',
        status: 'resolved',
        current_level: 1,
        current_officer_id: FICTIONAL_OFFICERS[0]!.id,
        level_entered_at: g5Start,
        due_at: addDays(g5Start, 7),
        sla_paused_at: null,
        resolved_at: addDays(g5Start, 2),
        created_at: g5Start,
        events: [
          {
            id: 'e-5a',
            grievance_id: 'g-5',
            type: 'created',
            actor_id: null,
            from_level: null,
            to_level: 1,
            note: 'Citizen submitted complaint',
            attachment_urls: [],
            created_at: g5Start.toISOString(),
          },
          {
            id: 'e-5b',
            grievance_id: 'g-5',
            type: 'resolved',
            actor_id: FICTIONAL_OFFICERS[0]!.id,
            from_level: 1,
            to_level: 1,
            note: 'Replaced starter coil and restored supply',
            attachment_urls: [],
            created_at: addDays(g5Start, 2).toISOString(),
          },
        ],
      },
    ],
  ]);

  return {
    grievances,
    slaPolicies,
    slaAuditLogs: [],
  };
}

export function getStaffWorkspaceStore(): StaffWorkspaceStore {
  const globalObj = globalThis as typeof globalThis & {
    __gramsetuStaffStore?: StaffWorkspaceStore;
  };
  if (!globalObj.__gramsetuStaffStore) {
    const store = createSeededStaffStore();
    for (const sample of buildSeedGrievances()) {
      store.grievances.set(sample.id, {
        id: sample.id,
        public_code: sample.public_code,
        category_id: sample.category_id,
        department_id: sample.department_id,
        jurisdiction_id: sample.jurisdiction_id,
        title: sample.title,
        description: sample.description,
        language: sample.language,
        status: sample.status,
        current_level: sample.current_level,
        current_officer_id: sample.current_officer_id,
        level_entered_at: sample.level_entered_at,
        due_at: sample.due_at,
        sla_paused_at: sample.sla_paused_at,
        resolved_at: sample.resolved_at,
        created_at: sample.created_at,
        events: sample.events.map((e) => ({
          id: e.id,
          grievance_id: sample.id,
          type: e.type,
          actor_id: null,
          from_level: e.from_level,
          to_level: e.to_level,
          note: e.note,
          attachment_urls: [],
          created_at: e.created_at.toISOString(),
        })),
      });
    }
    globalObj.__gramsetuStaffStore = store;
  }
  return globalObj.__gramsetuStaffStore;
}

function toListItem(g: StaffGrievanceRecord, now: Date): StaffGrievanceListItem {
  const cat = FICTIONAL_CATEGORIES.find((c) => c.id === g.category_id);
  const jur = FICTIONAL_JURISDICTIONS.find((j) => j.id === g.jurisdiction_id);
  const off = FICTIONAL_OFFICERS.find((o) => o.id === g.current_officer_id);
  const { urgency, hoursLeft, percentRemaining } = computeSlaUrgency({
    status: g.status,
    levelEnteredAt: g.level_entered_at,
    dueAt: g.due_at,
    slaPausedAt: g.sla_paused_at,
    now,
  });

  return {
    id: g.id,
    public_code: g.public_code,
    category_id: g.category_id,
    category_name: cat?.name_en ?? 'Unknown',
    department_id: g.department_id,
    jurisdiction_id: g.jurisdiction_id,
    village_name: jur?.name ?? 'Unknown Village',
    title: g.title,
    status: g.status,
    current_level: g.current_level,
    current_officer_id: g.current_officer_id,
    officer_designation: off?.designation ?? 'Assigned Officer',
    level_entered_at: g.level_entered_at.toISOString(),
    due_at: g.due_at.toISOString(),
    sla_paused_at: g.sla_paused_at ? g.sla_paused_at.toISOString() : null,
    urgency,
    hours_left: hoursLeft,
    percent_remaining: percentRemaining,
  };
}

/**
 * Lists grievances visible to the authenticated staff actor, sorted by due_at ASC.
 */
export function listAuthorizedGrievances(
  store: StaffWorkspaceStore,
  actor: StaffActor,
  filters: {
    status?: string;
    categoryId?: string;
    villageId?: string;
  } = {},
  now = new Date(),
): StaffGrievanceListItem[] {
  const items: StaffGrievanceRecord[] = [];

  for (const g of store.grievances.values()) {
    try {
      assertOfficerCanActOnGrievance(actor, g);
    } catch {
      continue;
    }
    if (filters.status && g.status !== filters.status) continue;
    if (filters.categoryId && g.category_id !== filters.categoryId) continue;
    if (filters.villageId && g.jurisdiction_id !== filters.villageId) continue;
    items.push(g);
  }

  items.sort((a, b) => a.due_at.getTime() - b.due_at.getTime());
  return items.map((g) => toListItem(g, now));
}

export function getAuthorizedGrievanceDetail(
  store: StaffWorkspaceStore,
  actor: StaffActor,
  grievanceId: string,
  now = new Date(),
): { item: StaffGrievanceListItem; description: string; events: StaffEvent[] } {
  const g = store.grievances.get(grievanceId);
  if (!g) {
    throw new Error('Grievance not found');
  }
  assertOfficerCanActOnGrievance(actor, g);
  return {
    item: toListItem(g, now),
    description: g.description,
    events: [...g.events],
  };
}

/**
 * Performs an officer workflow action with strict server-side authorization
 * and always writes an append-only grievance_events record.
 */
export function performOfficerAction(
  store: StaffWorkspaceStore,
  actor: StaffActor,
  grievanceId: string,
  rawInput: OfficerActionInput,
  now = new Date(),
): StaffGrievanceRecord {
  const input = officerActionSchema.parse(rawInput);
  const g = store.grievances.get(grievanceId);
  if (!g) {
    throw new Error('Grievance not found');
  }

  assertOfficerCanActOnGrievance(actor, g);

  const eventBase = {
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    grievance_id: g.id,
    actor_id: actor.profileId,
    from_level: g.current_level,
    to_level: g.current_level,
    created_at: now.toISOString(),
  };

  if (input.action === 'acknowledge') {
    g.status = 'in_progress';
    g.events.push({
      ...eventBase,
      type: 'status_change',
      note: input.note ? `Acknowledged: ${input.note}` : 'Officer acknowledged grievance.',
      attachment_urls: [],
    });
  } else if (input.action === 'request_info') {
    g.status = 'need_info';
    g.sla_paused_at = now;
    g.events.push({
      ...eventBase,
      type: 'status_change',
      note: `Requested citizen info (SLA paused): ${input.note}`,
      attachment_urls: [],
    });
  } else if (input.action === 'update_status') {
    g.status = input.status;
    g.events.push({
      ...eventBase,
      type: 'status_change',
      note: input.note,
      attachment_urls: [],
    });
  } else if (input.action === 'add_comment') {
    g.events.push({
      ...eventBase,
      type: 'comment',
      note: input.note,
      attachment_urls: input.photo_proof_url ? [input.photo_proof_url] : [],
    });
  } else if (input.action === 'mark_resolved') {
    g.status = 'resolved';
    g.resolved_at = now;
    g.sla_paused_at = null;
    g.events.push({
      ...eventBase,
      type: 'resolved',
      note: input.note,
      attachment_urls: input.photo_proof_url ? [input.photo_proof_url] : [],
    });
  } else if (input.action === 'resolve_work') {
    const costStore = getGlobalCostStore();
    const attached = attachMediaToGrievance({
      mediaIds: input.afterMediaIds,
      grievanceId: g.id,
      uploadedBy: actor.profileId,
      expectedKind: 'after',
    });
    const { summary } = setInitialResolutionCosts({
      store: costStore,
      actor,
      grievance: g,
      estimated: input.cost.estimated,
      sanctioned: input.cost.sanctioned,
      spent: input.cost.spent,
      explanation: input.cost.explanation ?? null,
      initialDescription: input.note,
      now,
    });
    g.status = input.resolutionStatus;
    g.resolved_at = now;
    g.sla_paused_at = null;
    g.events.push({
      ...eventBase,
      type: 'resolved',
      note: `${input.note} (Sanctioned ₹${summary.sanctioned}, Spent ₹${summary.spent}, Pending ₹${summary.pending})`,
      attachment_urls: attached.map((m) => `/api/media/signed/${m.id}`),
    });
  } else if (input.action === 'mark_closed') {
    const costStore = getGlobalCostStore();
    const summary = costStore.summaries.get(g.id) ?? null;
    const closeCheck = validateCloseTransition({
      summary,
      closedPendingReason: input.closedPendingReason,
    });
    if (!closeCheck.ok) {
      throw new CostValidationError(400, closeCheck.error);
    }
    if (summary && closeCheck.reason) {
      costStore.summaries.set(g.id, {
        ...summary,
        closed_pending_reason: closeCheck.reason,
        updated_at: now.toISOString(),
      });
    }
    g.status = 'closed';
    g.events.push({
      ...eventBase,
      type: 'status_change',
      note: closeCheck.reason
        ? `Closed with pending balance reason: ${closeCheck.reason}`
        : 'Grievance work and payments closed.',
      attachment_urls: [],
    });
  }

  return g;
}

/**
 * Dept admin (or super admin) reassigns a grievance to another officer and writes an 'assigned' event.
 */
export function reassignGrievance(
  store: StaffWorkspaceStore,
  actor: StaffActor,
  rawInput: z.infer<typeof reassignSchema>,
  now = new Date(),
): StaffGrievanceRecord {
  assertAdminRole(actor, ['dept_admin', 'super_admin']);
  const input = reassignSchema.parse(rawInput);

  const g = store.grievances.get(input.grievanceId);
  if (!g) throw new Error('Grievance not found');

  if (actor.role === 'dept_admin' && actor.departmentId && actor.departmentId !== g.department_id) {
    throw new Error('Forbidden: grievance belongs to another department');
  }

  const targetOfficer = FICTIONAL_OFFICERS.find((o) => o.id === input.targetOfficerId);
  if (!targetOfficer) throw new Error('Target officer not found');

  g.current_officer_id = targetOfficer.id;
  g.events.push({
    id: `evt-reassign-${Date.now()}`,
    grievance_id: g.id,
    type: 'assigned',
    actor_id: actor.profileId,
    from_level: g.current_level,
    to_level: g.current_level,
    note: `Reassigned to ${targetOfficer.designation}: ${input.note}`,
    attachment_urls: [],
    created_at: now.toISOString(),
  });

  return g;
}

/**
 * Dept admin edits escalation_policies SLA days for a category/level and records an immutable audit row.
 */
export function updateCategorySlaPolicy(
  store: StaffWorkspaceStore,
  actor: StaffActor,
  rawInput: z.infer<typeof editSlaSchema>,
  now = new Date(),
): SlaPolicyAuditRecord {
  assertAdminRole(actor, ['dept_admin', 'super_admin']);
  const input = editSlaSchema.parse(rawInput);

  const cat = FICTIONAL_CATEGORIES.find((c) => c.id === input.categoryId);
  if (!cat) throw new Error('Category not found');

  if (
    actor.role === 'dept_admin' &&
    actor.departmentId &&
    actor.departmentId !== cat.department_id
  ) {
    throw new Error('Forbidden: category belongs to another department');
  }

  const key = `${input.categoryId}:${input.level}`;
  const oldSlaDays = store.slaPolicies.get(key) ?? 7;
  store.slaPolicies.set(key, input.slaDays);

  const audit: SlaPolicyAuditRecord = {
    id: `sla-audit-${Date.now()}-${store.slaAuditLogs.length + 1}`,
    category_id: input.categoryId,
    level: input.level,
    old_sla_days: oldSlaDays,
    new_sla_days: input.slaDays,
    changed_by: actor.profileId,
    note: input.note,
    created_at: now.toISOString(),
  };

  store.slaAuditLogs.unshift(audit);
  return audit;
}

export function listSlaPolicies(store: StaffWorkspaceStore): SlaPolicyRecord[] {
  const rows: SlaPolicyRecord[] = [];
  for (const cat of FICTIONAL_CATEGORIES) {
    for (let level = 1; level <= 6; level++) {
      rows.push({
        category_id: cat.id,
        category_name: cat.name_en,
        department_id: cat.department_id,
        level,
        sla_days: store.slaPolicies.get(`${cat.id}:${level}`) ?? 7,
      });
    }
  }
  return rows;
}

export function computeOfficerPerformance(
  store: StaffWorkspaceStore,
  actor: StaffActor,
  now = new Date(),
): OfficerPerformanceMetric[] {
  assertAdminRole(actor, ['dept_admin', 'super_admin']);

  const metrics: OfficerPerformanceMetric[] = [];
  for (const off of FICTIONAL_OFFICERS) {
    if (
      actor.role === 'dept_admin' &&
      actor.departmentId &&
      off.department_id !== actor.departmentId
    ) {
      continue;
    }

    const dept = FICTIONAL_DEPARTMENTS.find((d) => d.id === off.department_id);
    const assigned = Array.from(store.grievances.values()).filter(
      (g) => g.current_officer_id === off.id,
    );
    const resolved = assigned.filter((g) => g.resolved_at !== null);
    const overdue = assigned.filter(
      (g) =>
        g.status !== 'resolved' &&
        g.status !== 'closed' &&
        g.sla_paused_at === null &&
        g.due_at.getTime() < now.getTime(),
    );
    const escalatedCount = assigned.filter((g) =>
      g.events.some((e) => e.type === 'escalated'),
    ).length;

    const avgResolutionDays =
      resolved.length > 0
        ? Math.round(
            (resolved.reduce(
              (acc, g) => acc + Math.max(1, differenceInDays(g.resolved_at!, g.created_at)),
              0,
            ) /
              resolved.length) *
              10,
          ) / 10
        : 0;

    const escalationRatePct =
      assigned.length > 0 ? Math.round((escalatedCount / assigned.length) * 100) : 0;

    metrics.push({
      officer_id: off.id,
      designation: off.designation,
      department_name: dept?.name_en ?? 'Executive Office',
      level: off.level,
      assigned_count: assigned.length,
      resolved_count: resolved.length,
      overdue_count: overdue.length,
      avg_resolution_days: avgResolutionDays,
      escalation_rate_pct: escalationRatePct,
    });
  }

  return metrics;
}

export function computeSuperAdminAnalytics(
  store: StaffWorkspaceStore,
  actor: StaffActor,
  now = new Date(),
): SuperAdminAnalytics {
  assertAdminRole(actor, ['dept_admin', 'super_admin']);

  const all = Array.from(store.grievances.values());
  const open = all.filter(
    (g) => g.status === 'open' || g.status === 'in_progress' || g.status === 'need_info',
  );
  const resolved = all.filter(
    (g) =>
      g.status === 'resolved' || g.status === 'resolved_payment_pending' || g.status === 'closed',
  );
  const disclosed = all.filter((g) => g.status === 'public_disclosure');
  const spendingByDepartment = computeDepartmentSpendingSummary(getGlobalCostStore(), all);

  const byDepartment = FICTIONAL_DEPARTMENTS.map((dept) => {
    const deptItems = all.filter((g) => g.department_id === dept.id);
    const deptResolved = deptItems.filter((g) => g.resolved_at !== null);
    const avgRes =
      deptResolved.length > 0
        ? Math.round(
            (deptResolved.reduce(
              (acc, g) => acc + Math.max(1, differenceInDays(g.resolved_at!, g.created_at)),
              0,
            ) /
              deptResolved.length) *
              10,
          ) / 10
        : 0;

    return {
      department_id: dept.id,
      department_name: dept.name_en,
      total: deptItems.length,
      open: deptItems.filter(
        (g) => g.status === 'open' || g.status === 'in_progress' || g.status === 'need_info',
      ).length,
      resolved: deptResolved.length,
      avg_resolution_days: avgRes,
    };
  });

  const escalationsByLevel = [1, 2, 3, 4, 5, 6].map((lvl) => ({
    level: lvl,
    count: all.reduce(
      (acc, g) => acc + g.events.filter((e) => e.type === 'escalated' && e.to_level === lvl).length,
      0,
    ),
  }));

  const overdueItems = all.filter(
    (g) =>
      g.status !== 'resolved' &&
      g.status !== 'resolved_payment_pending' &&
      g.status !== 'closed' &&
      g.sla_paused_at === null &&
      g.due_at.getTime() < now.getTime(),
  );

  const topOverdueCategories = FICTIONAL_CATEGORIES.map((cat) => ({
    category_id: cat.id,
    category_name: cat.name_en,
    overdue_count: overdueItems.filter((g) => g.category_id === cat.id).length,
  }))
    .filter((c) => c.overdue_count > 0)
    .sort((a, b) => b.overdue_count - a.overdue_count);

  const villages = FICTIONAL_JURISDICTIONS.filter((j) => j.type === 'village');
  const maxVillageCount = Math.max(
    1,
    ...villages.map((v) => all.filter((g) => g.jurisdiction_id === v.id).length),
  );

  const villageHeatmap = villages
    .map((v) => {
      const mandal = FICTIONAL_JURISDICTIONS.find((m) => m.id === v.parent_id);
      const vItems = all.filter((g) => g.jurisdiction_id === v.id);
      const vOverdue = vItems.filter(
        (g) =>
          g.status !== 'resolved' &&
          g.status !== 'closed' &&
          g.sla_paused_at === null &&
          g.due_at.getTime() < now.getTime(),
      ).length;

      return {
        village_id: v.id,
        village_name: v.name,
        mandal_name: mandal?.name ?? 'Unknown Mandal',
        total_count: vItems.length,
        overdue_count: vOverdue,
        intensity_pct: Math.round((vItems.length / maxVillageCount) * 100),
      };
    })
    .sort((a, b) => b.total_count - a.total_count);

  return {
    totals: {
      total: all.length,
      open: open.length,
      resolved: resolved.length,
      public_disclosure: disclosed.length,
    },
    by_department: byDepartment,
    spending_by_department: spendingByDepartment,
    escalations_by_level: escalationsByLevel,
    top_overdue_categories: topOverdueCategories,
    village_heatmap: villageHeatmap,
  };
}

export function buildAnalyticsCsv(analytics: SuperAdminAnalytics): string {
  const lines = [
    'section,name,metric_total,metric_open,metric_resolved,metric_avg_days_or_overdue',
    `summary,all_grievances,${analytics.totals.total},${analytics.totals.open},${analytics.totals.resolved},${analytics.totals.public_disclosure}`,
  ];

  for (const dept of analytics.by_department) {
    lines.push(
      `department,"${dept.department_name.replace(/"/g, '""')}",${dept.total},${dept.open},${dept.resolved},${dept.avg_resolution_days}`,
    );
  }

  for (const spend of analytics.spending_by_department) {
    lines.push(
      `spending_vs_pending,"${spend.department_name.replace(/"/g, '""')}",${spend.total_estimated},${spend.total_sanctioned},${spend.total_spent},${spend.total_pending}`,
    );
  }

  for (const v of analytics.village_heatmap) {
    lines.push(
      `village,"${v.village_name.replace(/"/g, '""')} (${v.mandal_name.replace(/"/g, '""')})",${v.total_count},0,0,${v.overdue_count}`,
    );
  }

  return lines.join('\n');
}
