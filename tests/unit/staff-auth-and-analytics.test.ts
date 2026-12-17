import { addDays, subDays } from 'date-fns';
import { describe, expect, it } from 'vitest';
import {
  FICTIONAL_STAFF_PERSONAS,
  signDemoPersonaToken,
  StaffAuthError,
  verifyDemoPersonaToken,
} from '@/server/staff-auth';
import {
  buildAnalyticsCsv,
  computeOfficerPerformance,
  computeSlaUrgency,
  computeSuperAdminAnalytics,
  createSeededStaffStore,
  getAuthorizedGrievanceDetail,
  listAuthorizedGrievances,
  performOfficerAction,
  reassignGrievance,
  updateCategorySlaPolicy,
} from '@/server/staff-service';

const waterVillageOfficer = FICTIONAL_STAFF_PERSONAS['officer-water-chintalapudi']!;
const roadsMandalOfficer = FICTIONAL_STAFF_PERSONAS['officer-roads-kothapalle']!;
const deptAdminWater = FICTIONAL_STAFF_PERSONAS['dept-admin-water']!;
const superAdmin = FICTIONAL_STAFF_PERSONAS['super-admin']!;

describe('server-side officer authorization & jurisdiction isolation', () => {
  it('prevents an officer from viewing or acting on grievances outside their jurisdiction, department, or level', () => {
    const store = createSeededStaffStore(new Date('2026-12-17T00:00:00Z'));

    // Chintalapudi Water L1 officer sees only Water L1 grievances in Chintalapudi (g-1, g-2, g-5)
    const waterQueue = listAuthorizedGrievances(store, waterVillageOfficer);
    expect(waterQueue.map((i) => i.id)).not.toContain('g-3'); // Vempalle Roads L1
    expect(waterQueue.map((i) => i.id)).not.toContain('g-4'); // Chintalapudi Roads L2

    // Direct detail read or action on Vempalle grievance (g-3) throws FORBIDDEN
    expect(() => getAuthorizedGrievanceDetail(store, waterVillageOfficer, 'g-3')).toThrow(
      StaffAuthError,
    );
    expect(() =>
      performOfficerAction(store, waterVillageOfficer, 'g-3', {
        action: 'acknowledge',
        note: 'Attempting cross-jurisdiction action',
      }),
    ).toThrow(StaffAuthError);

    // Kothapalle Mandal Roads L1 officer CAN act on Vempalle Roads L1 (descendant village)
    const mandalResult = performOfficerAction(store, roadsMandalOfficer, 'g-3', {
      action: 'acknowledge',
      note: 'Mandal officer inspecting culvert',
    });
    expect(mandalResult.status).toBe('in_progress');

    // Same Mandal Roads L1 officer CANNOT act on g-4 because g-4 is at Level 2 (wrong level)
    expect(() =>
      performOfficerAction(store, roadsMandalOfficer, 'g-4', {
        action: 'mark_resolved',
        note: 'Attempting to resolve L2 grievance as L1 officer',
      }),
    ).toThrow(StaffAuthError);

    // Same Mandal Roads L1 officer CANNOT act on g-1 (Chintalapudi Water) because department mismatches
    expect(() =>
      performOfficerAction(store, roadsMandalOfficer, 'g-1', {
        action: 'add_comment',
        note: 'Wrong department attempt',
      }),
    ).toThrow(StaffAuthError);
  });

  it('rejects forged or tampered demo session tokens', () => {
    const valid = signDemoPersonaToken('officer-water-chintalapudi');
    expect(verifyDemoPersonaToken(valid)?.role).toBe('officer');

    const tampered = valid.replace('officer-water-chintalapudi', 'super-admin');
    expect(verifyDemoPersonaToken(tampered)).toBeNull();
  });
});

describe('officer queue urgency colors & audited workflow actions', () => {
  it('computes green (>50%), amber (<50%), red (<10%), overdue, and paused urgency buckets', () => {
    const now = new Date('2026-12-17T00:00:00Z');
    const entered = subDays(now, 1);

    expect(
      computeSlaUrgency({
        status: 'open',
        levelEnteredAt: entered,
        dueAt: addDays(entered, 7),
        slaPausedAt: null,
        now,
      }).urgency,
    ).toBe('green');

    expect(
      computeSlaUrgency({
        status: 'open',
        levelEnteredAt: subDays(now, 5),
        dueAt: addDays(subDays(now, 5), 7),
        slaPausedAt: null,
        now,
      }).urgency,
    ).toBe('amber');

    expect(
      computeSlaUrgency({
        status: 'open',
        levelEnteredAt: new Date(now.getTime() - 6.6 * 86_400_000),
        dueAt: new Date(now.getTime() + 0.4 * 86_400_000),
        slaPausedAt: null,
        now,
      }).urgency,
    ).toBe('red');

    expect(
      computeSlaUrgency({
        status: 'open',
        levelEnteredAt: subDays(now, 10),
        dueAt: subDays(now, 3),
        slaPausedAt: null,
        now,
      }).urgency,
    ).toBe('overdue');

    expect(
      computeSlaUrgency({
        status: 'need_info',
        levelEnteredAt: subDays(now, 5),
        dueAt: addDays(now, 2),
        slaPausedAt: now,
        now,
      }).urgency,
    ).toBe('paused');
  });

  it('writes grievance_events rows on acknowledge, request_info, comment+photo, and mark_resolved', () => {
    const now = new Date('2026-12-17T00:00:00Z');
    const store = createSeededStaffStore(now);
    const initialEvents = store.grievances.get('g-1')!.events.length;

    performOfficerAction(store, waterVillageOfficer, 'g-1', { action: 'acknowledge' }, now);
    performOfficerAction(
      store,
      waterVillageOfficer,
      'g-1',
      { action: 'request_info', note: 'Share nearest pole number' },
      now,
    );
    expect(store.grievances.get('g-1')?.sla_paused_at).not.toBeNull();

    performOfficerAction(
      store,
      waterVillageOfficer,
      'g-1',
      {
        action: 'add_comment',
        note: 'Replaced washer',
        photo_proof_url: 'data:image/jpeg;base64,demo',
      },
      now,
    );
    performOfficerAction(
      store,
      waterVillageOfficer,
      'g-1',
      {
        action: 'mark_resolved',
        note: 'Water flowing normally',
        photo_proof_url: 'data:image/jpeg;base64,done',
      },
      now,
    );

    const g1 = store.grievances.get('g-1')!;
    expect(g1.status).toBe('resolved');
    expect(g1.sla_paused_at).toBeNull();
    expect(g1.events.length).toBe(initialEvents + 4);
    expect(g1.events[g1.events.length - 1]?.type).toBe('resolved');
    expect(g1.events[g1.events.length - 1]?.attachment_urls).toEqual([
      'data:image/jpeg;base64,done',
    ]);
  });
});

describe('dept admin & super admin analytics authorization and auditing', () => {
  it('blocks regular officers from admin actions, edits SLAs with audit trail, and exports CSV', () => {
    const now = new Date('2026-12-17T00:00:00Z');
    const store = createSeededStaffStore(now);

    expect(() =>
      updateCategorySlaPolicy(store, waterVillageOfficer, {
        categoryId: '30000000-0000-4000-8000-000000000002',
        level: 1,
        slaDays: 5,
        note: 'Unauthorized officer change',
      }),
    ).toThrow(StaffAuthError);

    // Dept admin of Water cannot edit Road category SLA
    expect(() =>
      updateCategorySlaPolicy(store, deptAdminWater, {
        categoryId: '30000000-0000-4000-8000-000000000001',
        level: 1,
        slaDays: 5,
        note: 'Cross-department attempt',
      }),
    ).toThrow(/another department/i);

    // Dept admin of Water CAN edit Water SLA and creates audit log
    const audit = updateCategorySlaPolicy(
      store,
      deptAdminWater,
      {
        categoryId: '30000000-0000-4000-8000-000000000002',
        level: 1,
        slaDays: 5,
        note: 'Summer drought priority',
      },
      now,
    );
    expect(audit.old_sla_days).toBe(7);
    expect(audit.new_sla_days).toBe(5);
    expect(store.slaAuditLogs).toHaveLength(1);

    // Reassign logs 'assigned' event
    const reassigned = reassignGrievance(
      store,
      superAdmin,
      {
        grievanceId: 'g-1',
        targetOfficerId: '40000000-0000-4000-8000-000000000002',
        note: 'Backup coverage',
      },
      now,
    );
    expect(reassigned.events[reassigned.events.length - 1]?.type).toBe('assigned');

    // Performance & Analytics
    const perf = computeOfficerPerformance(store, deptAdminWater, now);
    expect(perf.length).toBeGreaterThan(0);

    const analytics = computeSuperAdminAnalytics(store, superAdmin, now);
    expect(analytics.totals.total).toBe(5);
    expect(analytics.top_overdue_categories[0]?.category_name).toBe('Road Damage');
    expect(analytics.village_heatmap.length).toBeGreaterThan(0);

    const csv = buildAnalyticsCsv(analytics);
    expect(csv).toContain('section,name,metric_total');
    expect(csv).toContain('summary,all_grievances,5');
    expect(csv).toContain('Chintalapudi Village');
  });
});
