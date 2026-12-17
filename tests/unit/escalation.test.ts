import { addDays, addHours } from 'date-fns';
import { afterEach, describe, expect, it } from 'vitest';
import {
  confirmGrievanceResolution,
  EscalationDomainError,
  getSimulatedNow,
  pauseGrievanceForNeedInfo,
  reopenGrievance,
  resolveGrievance,
  resumeGrievanceFromNeedInfo,
  runEscalationBatch,
  simulateDaysForGrievance,
  type EscalationAdminMeta,
  type EscalationCategoryMeta,
  type EscalationGrievance,
  type EscalationJurisdictionMeta,
  type EscalationOfficerMeta,
  type EscalationStore,
  type GrievanceEventInsert,
  type MediaAlertDraftInsert,
  type NotificationMessage,
} from '@/server/escalation';

interface InMemoryState {
  grievances: Map<string, EscalationGrievance>;
  events: GrievanceEventInsert[];
  eventKeys: Set<string>;
  mediaAlerts: Map<string, MediaAlertDraftInsert>;
  lockedIds: Set<string>;
  slas: Map<string, number>;
  categories: Map<string, EscalationCategoryMeta>;
  jurisdictions: EscalationJurisdictionMeta[];
  officers: EscalationOfficerMeta[];
  deptAdmins: EscalationAdminMeta[];
  citizens: Map<string, { full_name: string; consent_public_identity: boolean }>;
}

const JUR = {
  STATE: '10000000-0000-4000-8000-000000000001',
  DISTRICT: '10000000-0000-4000-8000-000000000010',
  MANDAL: '10000000-0000-4000-8000-000000000100',
  VILLAGE: '10000000-0000-4000-8000-000000001001',
} as const;

const DEPT_WATER = '20000000-0000-4000-8000-000000000002';
const CAT_WATER = '30000000-0000-4000-8000-000000000002';
const CITIZEN_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const ADMIN_1 = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1';
const GRIEVANCE_1 = '90000000-0000-4000-8000-000000000001';

function createInMemoryStore(options?: { omitOfficersAtLevels?: number[] }): {
  store: EscalationStore;
  state: InMemoryState;
} {
  const omitLevels = new Set(options?.omitOfficersAtLevels ?? []);
  const defaultSlas: Array<[number, number]> = [
    [1, 7],
    [2, 7],
    [3, 7],
    [4, 45],
    [5, 60],
    [6, 30],
  ];

  const allOfficers: EscalationOfficerMeta[] = (
    [
      {
        id: 'off-l1',
        profile_id: null,
        department_id: DEPT_WATER,
        jurisdiction_id: JUR.VILLAGE,
        level: 1,
        designation: 'L1 Village Water Tech (Fictional)',
        email: 'l1@example.test',
        office_type: 'officer',
      },
      {
        id: 'off-l2',
        profile_id: null,
        department_id: DEPT_WATER,
        jurisdiction_id: JUR.MANDAL,
        level: 2,
        designation: 'L2 Mandal Water Officer (Fictional)',
        email: 'l2@example.test',
        office_type: 'officer',
      },
      {
        id: 'off-l3',
        profile_id: null,
        department_id: DEPT_WATER,
        jurisdiction_id: JUR.DISTRICT,
        level: 3,
        designation: 'L3 District Water Engineer (Fictional)',
        email: 'l3@example.test',
        office_type: 'officer',
      },
      {
        id: 'off-l4',
        profile_id: null,
        department_id: DEPT_WATER,
        jurisdiction_id: JUR.STATE,
        level: 4,
        designation: 'L4 Head of Rural Water Dept (Fictional)',
        email: 'l4@example.test',
        office_type: 'officer',
      },
      {
        id: 'off-l5',
        profile_id: null,
        department_id: null,
        jurisdiction_id: JUR.STATE,
        level: 5,
        designation: 'L5 Minister Office (Fictional)',
        email: 'l5@example.test',
        office_type: 'minister_office',
      },
      {
        id: 'off-l6',
        profile_id: null,
        department_id: null,
        jurisdiction_id: JUR.STATE,
        level: 6,
        designation: 'L6 CM Office (Fictional)',
        email: 'l6@example.test',
        office_type: 'cm_office',
      },
    ] satisfies EscalationOfficerMeta[]
  ).filter((o) => !omitLevels.has(o.level));

  const t0 = new Date('2026-12-01T00:00:00Z');
  const state: InMemoryState = {
    grievances: new Map([
      [
        GRIEVANCE_1,
        {
          id: GRIEVANCE_1,
          public_code: 'GS-2026-000001',
          citizen_id: CITIZEN_1,
          category_id: CAT_WATER,
          jurisdiction_id: JUR.VILLAGE,
          title: 'Handpump not working in Chintalapudi',
          status: 'open',
          current_level: 1,
          current_officer_id: 'off-l1',
          fallback_admin_id: null,
          level_entered_at: t0,
          due_at: addDays(t0, 7),
          sla_paused_at: null,
          resolved_at: null,
          public_disclosed_at: null,
          created_at: t0,
        },
      ],
    ]),
    events: [],
    eventKeys: new Set(),
    mediaAlerts: new Map(),
    lockedIds: new Set(),
    slas: new Map(defaultSlas.map(([lvl, days]) => [`${CAT_WATER}:${lvl}`, days])),
    categories: new Map([
      [CAT_WATER, { id: CAT_WATER, department_id: DEPT_WATER, name_en: 'Drinking Water Supply' }],
    ]),
    jurisdictions: [
      { id: JUR.STATE, parent_id: null, type: 'state', name: 'Dakshinaprastha (Fictional)' },
      { id: JUR.DISTRICT, parent_id: JUR.STATE, type: 'district', name: 'Nallamala District' },
      { id: JUR.MANDAL, parent_id: JUR.DISTRICT, type: 'mandal', name: 'Kothapalle Mandal' },
      { id: JUR.VILLAGE, parent_id: JUR.MANDAL, type: 'village', name: 'Chintalapudi Village' },
    ],
    officers: allOfficers,
    deptAdmins: [{ id: ADMIN_1, full_name: 'Fictional Dept Admin', role: 'dept_admin' }],
    citizens: new Map([
      [CITIZEN_1, { full_name: 'Fictional Citizen', consent_public_identity: false }],
    ]),
  };

  const store: EscalationStore = {
    async claimBatch(batchSize, now) {
      const candidates = Array.from(state.grievances.values())
        .filter((g) => {
          if (state.lockedIds.has(g.id)) return false;
          if (g.status !== 'open' && g.status !== 'in_progress') return false;
          if (g.sla_paused_at !== null) return false;
          const total = g.due_at.getTime() - g.level_entered_at.getTime();
          const halfWay = new Date(g.level_entered_at.getTime() + total * 0.5);
          return g.due_at.getTime() < now.getTime() || now.getTime() >= halfWay.getTime();
        })
        .sort((a, b) => a.due_at.getTime() - b.due_at.getTime())
        .slice(0, batchSize);

      candidates.forEach((g) => state.lockedIds.add(g.id));
      return candidates.map((g) => ({ ...g }));
    },
    async releaseBatch(ids) {
      ids.forEach((id) => state.lockedIds.delete(id));
    },
    async getGrievanceById(id) {
      const found = state.grievances.get(id);
      return found ? { ...found } : null;
    },
    async updateGrievance(id, patch) {
      const current = state.grievances.get(id);
      if (!current) throw new Error('Grievance not found');
      const next = { ...current, ...patch };
      state.grievances.set(id, next);
      return { ...next };
    },
    async getCategory(categoryId) {
      return state.categories.get(categoryId) ?? null;
    },
    async getSlaDays(categoryId, level) {
      return state.slas.get(`${categoryId}:${level}`) ?? null;
    },
    async getJurisdictions() {
      return state.jurisdictions;
    },
    async getOfficers() {
      return state.officers;
    },
    async getDeptAdmins() {
      return state.deptAdmins;
    },
    async getCitizenDisplayInfo(citizenId) {
      return state.citizens.get(citizenId) ?? null;
    },
    async countEscalationEvents(grievanceId) {
      return state.events.filter((e) => e.grievance_id === grievanceId && e.type === 'escalated')
        .length;
    },
    async appendEventIdempotent(event) {
      if (event.idempotency_key) {
        if (state.eventKeys.has(event.idempotency_key)) return false;
        state.eventKeys.add(event.idempotency_key);
      }
      state.events.push({ ...event });
      return true;
    },
    async createMediaAlertDraftOnce(draft) {
      if (state.mediaAlerts.has(draft.grievance_id)) return false;
      state.mediaAlerts.set(draft.grievance_id, draft);
      return true;
    },
  };

  return { store, state };
}

describe('escalation engine state machine', () => {
  const originalEnableDemo = process.env.ENABLE_DEMO_MODE;
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.ENABLE_DEMO_MODE = originalEnableDemo;
    (process.env as Record<string, string | undefined>).NODE_ENV = originalNodeEnv;
  });

  it('1. normal escalation + 50%/90% reminders with officer and citizen notifications', async () => {
    const { store, state } = createInMemoryStore();
    const notifications: NotificationMessage[] = [];
    const hooks = {
      notify: (msg: NotificationMessage) => {
        notifications.push(msg);
      },
    };

    const t0 = new Date('2026-12-01T00:00:00Z');

    // 50% of 7 days = 3.5 days (84h) -> triggers 50% reminder
    const rem50 = await runEscalationBatch(store, { now: addHours(t0, 84), hooks });
    expect(rem50.reminder50Ids).toEqual([GRIEVANCE_1]);
    expect(rem50.reminder90Ids).toEqual([]);
    expect(rem50.escalatedIds).toEqual([]);

    // 90% of 7 days = 6.3 days (152h) -> triggers 90% reminder only (50% not repeated)
    const rem90 = await runEscalationBatch(store, { now: addHours(t0, 152), hooks });
    expect(rem90.reminder50Ids).toEqual([]);
    expect(rem90.reminder90Ids).toEqual([GRIEVANCE_1]);
    expect(rem90.escalatedIds).toEqual([]);

    // Exact due_at (now === due_at) -> strictly now() > due_at required, so no escalation yet
    const atDue = await runEscalationBatch(store, { now: addDays(t0, 7), hooks });
    expect(atDue.escalatedIds).toEqual([]);

    // Past due_at -> escalates L1 -> L2, sets new level_entered_at & due_at (+7d), notifies officer & citizen
    const afterDue = addHours(addDays(t0, 7), 1);
    const esc = await runEscalationBatch(store, { now: afterDue, hooks });
    expect(esc.escalatedIds).toEqual([GRIEVANCE_1]);

    const updated = state.grievances.get(GRIEVANCE_1)!;
    expect(updated.current_level).toBe(2);
    expect(updated.current_officer_id).toBe('off-l2');
    expect(updated.level_entered_at.getTime()).toBe(afterDue.getTime());
    expect(updated.due_at.getTime()).toBe(addDays(afterDue, 7).getTime());

    const escEvents = state.events.filter((e) => e.type === 'escalated');
    expect(escEvents).toHaveLength(1);
    expect(escEvents[0]?.from_level).toBe(1);
    expect(escEvents[0]?.to_level).toBe(2);

    expect(
      notifications.some(
        (n) =>
          n.recipientType === 'officer' && n.recipientId === 'off-l2' && n.kind === 'escalated',
      ),
    ).toBe(true);
    expect(
      notifications.some(
        (n) =>
          n.recipientType === 'citizen' && n.recipientId === CITIZEN_1 && n.kind === 'escalated',
      ),
    ).toBe(true);
  });

  it('2. pauses SLA on need_info and extends due_at by paused duration on citizen reply', async () => {
    const { store, state } = createInMemoryStore();
    const t0 = new Date('2026-12-01T00:00:00Z');
    const pauseAt = addDays(t0, 2); // 5 days remaining out of 7

    const paused = await pauseGrievanceForNeedInfo(store, {
      grievanceId: GRIEVANCE_1,
      actorId: 'off-l1',
      note: 'Need landmark photo',
      now: pauseAt,
    });
    expect(paused.status).toBe('need_info');
    expect(paused.sla_paused_at?.getTime()).toBe(pauseAt.getTime());

    // Even 20 days later while paused, cron must NOT claim or escalate it
    const whilePaused = await runEscalationBatch(store, { now: addDays(t0, 20) });
    expect(whilePaused.claimedCount).toBe(0);
    expect(whilePaused.escalatedIds).toEqual([]);

    // Citizen replies 5 days after pause -> due_at extends from Dec 8 to Dec 13
    const replyAt = addDays(pauseAt, 5);
    const resumed = await resumeGrievanceFromNeedInfo(store, {
      grievanceId: GRIEVANCE_1,
      citizenId: CITIZEN_1,
      replyNote: 'Attached landmark photo',
      now: replyAt,
    });

    expect(resumed.status).toBe('in_progress');
    expect(resumed.sla_paused_at).toBeNull();
    expect(resumed.due_at.getTime()).toBe(addDays(t0, 12).getTime());
    expect(state.events.some((e) => e.type === 'status_change')).toBe(true);
    expect(state.events.some((e) => e.type === 'comment')).toBe(true);
  });

  it('3. double-run idempotency and FOR UPDATE SKIP LOCKED batching', async () => {
    const { store, state } = createInMemoryStore();
    const t0 = new Date('2026-12-01T00:00:00Z');
    const overdueNow = addDays(t0, 8);

    // Run twice back-to-back at the exact same timestamp -> second run does nothing
    const first = await runEscalationBatch(store, { now: overdueNow });
    const second = await runEscalationBatch(store, { now: overdueNow });

    expect(first.escalatedIds).toEqual([GRIEVANCE_1]);
    expect(second.claimedCount).toBe(0);
    expect(second.escalatedIds).toEqual([]);
    expect(state.grievances.get(GRIEVANCE_1)?.current_level).toBe(2);
    expect(state.events.filter((e) => e.type === 'escalated')).toHaveLength(1);

    // Simulate concurrent worker holding a row lock (SKIP LOCKED skips locked rows)
    state.lockedIds.add(GRIEVANCE_1);
    const skippedWhileLocked = await runEscalationBatch(store, { now: addDays(overdueNow, 10) });
    expect(skippedWhileLocked.claimedCount).toBe(0);
    state.lockedIds.delete(GRIEVANCE_1);
  });

  it('4. falls back to dept_admin when no officer exists at the next level', async () => {
    const { store, state } = createInMemoryStore({ omitOfficersAtLevels: [2] });
    const notifications: NotificationMessage[] = [];
    const t0 = new Date('2026-12-01T00:00:00Z');

    const res = await runEscalationBatch(store, {
      now: addDays(t0, 8),
      hooks: {
        notify: (m) => {
          notifications.push(m);
        },
      },
    });

    expect(res.escalatedIds).toEqual([GRIEVANCE_1]);
    expect(res.fallbackAdminAssignedIds).toEqual([GRIEVANCE_1]);

    const updated = state.grievances.get(GRIEVANCE_1)!;
    expect(updated.current_level).toBe(2);
    expect(updated.current_officer_id).toBeNull();
    expect(updated.fallback_admin_id).toBe(ADMIN_1);
    expect(
      notifications.some(
        (n) =>
          n.recipientType === 'dept_admin' && n.recipientId === ADMIN_1 && n.kind === 'escalated',
      ),
    ).toBe(true);
  });

  it('5. resolution stops escalation; reopen works within 15 days at current level and rejects after 15 days', async () => {
    const { store, state } = createInMemoryStore();
    const t0 = new Date('2026-12-01T00:00:00Z');

    // Escalate to Level 2 first
    await runEscalationBatch(store, { now: addDays(t0, 8) });
    expect(state.grievances.get(GRIEVANCE_1)?.current_level).toBe(2);

    // Level 2 officer resolves on Dec 10
    const resolvedAt = addDays(t0, 9);
    await resolveGrievance(store, {
      grievanceId: GRIEVANCE_1,
      actorId: 'off-l2',
      note: 'Replaced broken handpump cylinder',
      now: resolvedAt,
    });

    // Cron does not escalate resolved grievances
    const afterResolve = await runEscalationBatch(store, { now: addDays(resolvedAt, 30) });
    expect(afterResolve.claimedCount).toBe(0);

    // Citizen reopens on day 10 (<= 15 days) -> restarts at Level 2 (NOT Level 1!)
    const reopenAt = addDays(resolvedAt, 10);
    const reopened = await reopenGrievance(store, {
      grievanceId: GRIEVANCE_1,
      citizenId: CITIZEN_1,
      reason: 'Pump started leaking again',
      now: reopenAt,
    });

    expect(reopened.status).toBe('open');
    expect(reopened.current_level).toBe(2);
    expect(reopened.current_officer_id).toBe('off-l2');
    expect(reopened.due_at.getTime()).toBe(addDays(reopenAt, 7).getTime());
    expect(
      state.events.some((e) => e.type === 'reopened' && e.from_level === 2 && e.to_level === 2),
    ).toBe(true);

    // Re-resolve and verify reopening after day 15 is rejected, while confirmation closes
    const secondResolveAt = addDays(reopenAt, 2);
    await resolveGrievance(store, {
      grievanceId: GRIEVANCE_1,
      actorId: 'off-l2',
      note: 'Sealed valve properly',
      now: secondResolveAt,
    });

    await expect(
      reopenGrievance(store, {
        grievanceId: GRIEVANCE_1,
        citizenId: CITIZEN_1,
        reason: 'Too late reopen attempt',
        now: addDays(secondResolveAt, 16),
      }),
    ).rejects.toMatchObject({ code: 'REOPEN_WINDOW_EXPIRED' });

    const closed = await confirmGrievanceResolution(store, {
      grievanceId: GRIEVANCE_1,
      citizenId: CITIZEN_1,
      now: addDays(secondResolveAt, 1),
    });
    expect(closed.status).toBe('closed');
  });

  it('6. walks the full L1 -> L2 -> L3 -> HoD -> Minister -> CM -> public_disclosure ladder via simulated time', async () => {
    process.env.ENABLE_DEMO_MODE = 'true';
    (process.env as Record<string, string | undefined>).NODE_ENV = 'test';

    const { store, state } = createInMemoryStore();
    const t0 = new Date('2026-12-01T00:00:00Z');

    // Verify DEMO_TIME_MULTIPLIER calculation helper
    process.env.DEMO_TIME_MULTIPLIER = '1440';
    const simClock = getSimulatedNow(new Date(t0.getTime() + 60_000), t0);
    expect(simClock.getTime()).toBe(t0.getTime() + 60_000 * 1440);

    // Step across configured SLAs: 7 -> 7 -> 7 -> 45 -> 60 -> 30 days
    const stepDays = [8, 8, 8, 46, 61, 31];
    const expectedLevels = [2, 3, 4, 5, 6];

    for (let i = 0; i < stepDays.length; i++) {
      const days = stepDays[i]!;
      const outcome = await simulateDaysForGrievance(store, {
        grievanceId: GRIEVANCE_1,
        days,
        now: t0,
      });

      if (i < expectedLevels.length) {
        expect(outcome.grievance.current_level).toBe(expectedLevels[i]);
        expect(outcome.grievance.status).toBe('open');
      } else {
        expect(outcome.grievance.status).toBe('public_disclosure');
        expect(outcome.grievance.public_disclosed_at).not.toBeNull();
      }
    }

    // Verify single factual media alert draft was created (with identity redacted)
    expect(state.mediaAlerts.size).toBe(1);
    const alert = state.mediaAlerts.get(GRIEVANCE_1)!;
    expect(alert.payload.status).toBe('draft');
    expect(alert.payload.mandal_name).toBe('Kothapalle Mandal');
    expect(alert.payload.escalation_count).toBe(5);
    expect(alert.payload.draft_text).not.toContain('Fictional Citizen');
    expect(alert.payload.draft_text).toContain('identity withheld');

    // Re-running cron after public_disclosure must NEVER auto-spam additional alerts
    const afterDisclosure = await runEscalationBatch(store, { now: addDays(t0, 10) });
    expect(afterDisclosure.claimedCount).toBe(0);
    expect(state.mediaAlerts.size).toBe(1);

    // Verify demo simulation is strictly blocked in production
    (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
    await expect(
      simulateDaysForGrievance(store, { grievanceId: GRIEVANCE_1, days: 5, now: t0 }),
    ).rejects.toBeInstanceOf(EscalationDomainError);
  });
});
