import { addDays, differenceInDays } from 'date-fns';
import {
  FICTIONAL_CATEGORIES,
  FICTIONAL_JURISDICTIONS,
  FICTIONAL_OFFICERS,
} from '@/lib/data/fictional-seed';
import {
  assertDemoModeAllowed,
  type EscalationGrievance,
  type EscalationStore,
  type GrievanceEventInsert,
  type MediaAlertDraftInsert,
  runEscalationBatch,
  simulateDaysForGrievance,
} from '@/server/escalation';
import { buildFactualMediaPressNote } from '@/server/mediaAlert';

export interface DemoSandboxSnapshot {
  grievance: {
    id: string;
    public_code: string;
    title: string;
    status: string;
    current_level: number;
    officer_designation: string;
    level_entered_at: string;
    due_at: string;
    days_remaining: number;
    public_disclosed_at: string | null;
  };
  events: Array<{
    type: string;
    from_level: number | null;
    to_level: number | null;
    note: string;
    created_at: string;
  }>;
  pressNoteDraft: string | null;
}

interface DemoSandboxMemory {
  seq: number;
  grievance: EscalationGrievance | null;
  events: GrievanceEventInsert[];
  eventKeys: Set<string>;
  mediaAlerts: Map<string, MediaAlertDraftInsert>;
  locked: Set<string>;
}

const SLA_BY_LEVEL: Record<number, number> = { 1: 7, 2: 7, 3: 7, 4: 45, 5: 60, 6: 30 };

function getDemoMemory(): DemoSandboxMemory {
  const g = globalThis as typeof globalThis & { __gramsetuDemoSandbox?: DemoSandboxMemory };
  if (!g.__gramsetuDemoSandbox) {
    g.__gramsetuDemoSandbox = {
      seq: 9000,
      grievance: null,
      events: [],
      eventKeys: new Set(),
      mediaAlerts: new Map(),
      locked: new Set(),
    };
  }
  return g.__gramsetuDemoSandbox;
}

function createDemoEscalationStore(mem: DemoSandboxMemory): EscalationStore {
  return {
    async claimBatch(_batchSize, now) {
      if (!mem.grievance || mem.locked.has(mem.grievance.id)) return [];
      const g = mem.grievance;
      if ((g.status !== 'open' && g.status !== 'in_progress') || g.sla_paused_at !== null) {
        return [];
      }
      const total = g.due_at.getTime() - g.level_entered_at.getTime();
      const half = new Date(g.level_entered_at.getTime() + total * 0.5);
      if (g.due_at.getTime() < now.getTime() || now.getTime() >= half.getTime()) {
        mem.locked.add(g.id);
        return [{ ...g }];
      }
      return [];
    },
    async releaseBatch(ids) {
      ids.forEach((id) => mem.locked.delete(id));
    },
    async getGrievanceById(id) {
      return mem.grievance && mem.grievance.id === id ? { ...mem.grievance } : null;
    },
    async updateGrievance(id, patch) {
      if (!mem.grievance || mem.grievance.id !== id) throw new Error('Demo grievance not found');
      mem.grievance = { ...mem.grievance, ...patch };
      return { ...mem.grievance };
    },
    async getCategory(categoryId) {
      const cat = FICTIONAL_CATEGORIES.find((c) => c.id === categoryId);
      return cat ? { id: cat.id, department_id: cat.department_id, name_en: cat.name_en } : null;
    },
    async getSlaDays(_categoryId, level) {
      return SLA_BY_LEVEL[level] ?? null;
    },
    async getJurisdictions() {
      return FICTIONAL_JURISDICTIONS;
    },
    async getOfficers() {
      return FICTIONAL_OFFICERS.map((o) => ({
        ...o,
        profile_id: null,
      }));
    },
    async getDeptAdmins() {
      return [{ id: 'demo-dept-admin', full_name: 'Fictional Dept Admin', role: 'dept_admin' }];
    },
    async getCitizenDisplayInfo() {
      return { full_name: 'Demo Citizen', consent_public_identity: false };
    },
    async countEscalationEvents(grievanceId) {
      return mem.events.filter((e) => e.grievance_id === grievanceId && e.type === 'escalated')
        .length;
    },
    async appendEventIdempotent(event) {
      if (event.idempotency_key) {
        if (mem.eventKeys.has(event.idempotency_key)) return false;
        mem.eventKeys.add(event.idempotency_key);
      }
      mem.events.push({ ...event });
      return true;
    },
    async createMediaAlertDraftOnce(draft) {
      if (mem.mediaAlerts.has(draft.grievance_id)) return false;
      mem.mediaAlerts.set(draft.grievance_id, draft);
      return true;
    },
  };
}

function buildSnapshot(mem: DemoSandboxMemory, now = new Date()): DemoSandboxSnapshot | null {
  if (!mem.grievance) return null;
  const g = mem.grievance;
  const officer = FICTIONAL_OFFICERS.find((o) => o.id === g.current_officer_id);
  const mediaAlert = mem.mediaAlerts.get(g.id);

  let pressNoteDraft: string | null = mediaAlert?.payload.draft_text ?? null;
  if (g.status === 'public_disclosure' && !pressNoteDraft) {
    pressNoteDraft = buildFactualMediaPressNote({
      publicCode: g.public_code,
      categoryName: 'Drinking Water Supply',
      mandalName: 'Kothapalle Mandal',
      districtName: 'Nallamala Valley District',
      filedAt: g.created_at,
      daysPending: Math.max(1, differenceInDays(now, g.created_at)),
      escalationHistory: mem.events
        .filter((e) => e.type === 'escalated' && e.from_level && e.to_level)
        .map((e) => ({
          fromLevel: e.from_level!,
          toLevel: e.to_level!,
          date: e.created_at,
        })),
      trackingUrl: `http://localhost:3000/track?code=${encodeURIComponent(g.public_code)}`,
      consentPublicIdentity: false,
    });
  }

  return {
    grievance: {
      id: g.id,
      public_code: g.public_code,
      title: g.title,
      status: g.status,
      current_level: g.current_level,
      officer_designation: officer?.designation ?? 'Fictional Fallback Admin',
      level_entered_at: g.level_entered_at.toISOString(),
      due_at: g.due_at.toISOString(),
      days_remaining: Math.max(0, differenceInDays(g.due_at, now)),
      public_disclosed_at: g.public_disclosed_at ? g.public_disclosed_at.toISOString() : null,
    },
    events: mem.events.map((e) => ({
      type: e.type,
      from_level: e.from_level,
      to_level: e.to_level,
      note: e.note,
      created_at: e.created_at.toISOString(),
    })),
    pressNoteDraft,
  };
}

export function getDemoSnapshot(now = new Date()): DemoSandboxSnapshot | null {
  assertDemoModeAllowed();
  return buildSnapshot(getDemoMemory(), now);
}

export function createDemoSampleComplaint(now = new Date()): DemoSandboxSnapshot {
  assertDemoModeAllowed();
  const mem = getDemoMemory();
  mem.seq += 1;
  const id = `80000000-0000-4000-8000-${String(mem.seq).padStart(12, '0')}`;
  const publicCode = `GS-2026-${String(mem.seq).padStart(6, '0')}`;

  mem.grievance = {
    id,
    public_code: publicCode,
    citizen_id: '60000000-0000-4000-8000-000000000001',
    category_id: '30000000-0000-4000-8000-000000000002',
    jurisdiction_id: '10000000-0000-4000-8000-000000001001',
    title: 'Sample Village Handpump Failure (Demo)',
    status: 'open',
    current_level: 1,
    current_officer_id: '40000000-0000-4000-8000-000000000001',
    fallback_admin_id: null,
    level_entered_at: now,
    due_at: addDays(now, 7),
    sla_paused_at: null,
    resolved_at: null,
    public_disclosed_at: null,
    created_at: now,
  };
  mem.events = [
    {
      grievance_id: id,
      type: 'created',
      actor_id: null,
      from_level: null,
      to_level: 1,
      note: 'Demo sample complaint filed in Chintalapudi Village.',
      created_at: now,
    },
    {
      grievance_id: id,
      type: 'assigned',
      actor_id: null,
      from_level: null,
      to_level: 1,
      note: 'Assigned to Level 1 Village Water Technician (7-day SLA).',
      created_at: now,
    },
  ];
  mem.eventKeys = new Set();
  mem.mediaAlerts = new Map();
  mem.locked = new Set();

  return buildSnapshot(mem, now)!;
}

export async function fastForwardDemoBy7Days(now = new Date()): Promise<DemoSandboxSnapshot> {
  assertDemoModeAllowed();
  const mem = getDemoMemory();
  if (!mem.grievance) {
    createDemoSampleComplaint(now);
  }
  const g = mem.grievance!;
  const store = createDemoEscalationStore(mem);

  // Shift by 7.5 days so 7-day tiers immediately cross due_at
  await simulateDaysForGrievance(store, {
    grievanceId: g.id,
    days: 7.5,
    now,
  });

  return buildSnapshot(mem, now)!;
}

export async function fastForwardDemoToFinalLevel(now = new Date()): Promise<DemoSandboxSnapshot> {
  assertDemoModeAllowed();
  const mem = getDemoMemory();
  if (!mem.grievance) {
    createDemoSampleComplaint(now);
  }
  const store = createDemoEscalationStore(mem);

  // Step deterministically through every remaining SLA tier until public_disclosure
  for (let guard = 0; guard < 10; guard++) {
    const curr = mem.grievance!;
    if (curr.status === 'public_disclosure') break;
    const slaDays = SLA_BY_LEVEL[curr.current_level] ?? 7;
    await simulateDaysForGrievance(store, {
      grievanceId: curr.id,
      days: slaDays + 1,
      now,
    });
    await runEscalationBatch(store, { batchSize: 10, now });
  }

  return buildSnapshot(mem, now)!;
}
