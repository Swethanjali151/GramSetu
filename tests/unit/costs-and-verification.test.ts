import { subDays } from 'date-fns';
import { describe, expect, it } from 'vitest';
import {
  appendCostEntry,
  computeServerCostSummary,
  CostValidationError,
  createInMemoryCostStore,
  forbidCostEntryMutation,
  validateCloseTransition,
} from '@/server/cost-service';
import {
  createCitizenGrievance,
  getPublicGrievanceByCode,
  verifyCitizenGrievanceResolution,
} from '@/server/grievance-repository';
import { processAndStoreMedia } from '@/server/media-service';
import { FICTIONAL_STAFF_PERSONAS, StaffAuthError } from '@/server/staff-auth';
import {
  buildAnalyticsCsv,
  computeSuperAdminAnalytics,
  createSeededStaffStore,
  getStaffWorkspaceStore,
  performOfficerAction,
} from '@/server/staff-service';

function makeValidPngBytes(): Uint8Array {
  return new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44,
    0x00, 0x00, 0x00, 0x00,
  ]);
}

describe('INR cost calculations, append-only cost_entries, and officer jurisdiction isolation', () => {
  it('computes pending strictly on server and requires explanation when spent > sanctioned', () => {
    const summary = computeServerCostSummary({
      grievanceId: 'g-cost-1',
      estimated: 125000,
      sanctioned: 100000,
      spent: 75000,
    });
    expect(summary.pending).toBe(25000);

    // Spent > sanctioned without explanation throws 400
    expect(() =>
      computeServerCostSummary({
        grievanceId: 'g-cost-1',
        estimated: 100000,
        sanctioned: 100000,
        spent: 110000,
        explanation: '',
      }),
    ).toThrow(CostValidationError);

    // With explanation succeeds and computes negative pending balance
    const overrun = computeServerCostSummary({
      grievanceId: 'g-cost-1',
      estimated: 100000,
      sanctioned: 100000,
      spent: 110000,
      explanation: 'Emergency rock excavation required',
    });
    expect(overrun.pending).toBe(-10000);
  });

  it('keeps cost_entries append-only, enforces officer jurisdiction, and checks pending before closing', () => {
    const costStore = createInMemoryCostStore();
    const waterOfficer = FICTIONAL_STAFF_PERSONAS['officer-water-chintalapudi']!;
    const roadsOfficer = FICTIONAL_STAFF_PERSONAS['officer-roads-kothapalle']!;
    const waterGrievance = {
      id: 'g-water-1',
      current_level: 1,
      current_officer_id: waterOfficer.officerId,
      jurisdiction_id: '10000000-0000-4000-8000-000000001001',
      department_id: '20000000-0000-4000-8000-000000000002',
    };

    // Wrong officer (Roads) cannot add cost entry to Water grievance
    expect(() =>
      appendCostEntry({
        store: costStore,
        actor: roadsOfficer,
        grievance: waterGrievance,
        amount: 5000,
        description: 'Unauthorized entry',
      }),
    ).toThrow(StaffAuthError);

    // Authorized officer appends entry
    costStore.summaries.set(
      'g-water-1',
      computeServerCostSummary({
        grievanceId: 'g-water-1',
        estimated: 20000,
        sanctioned: 20000,
        spent: 0,
      }),
    );

    const added = appendCostEntry({
      store: costStore,
      actor: waterOfficer,
      grievance: waterGrievance,
      amount: 12000,
      description: 'Pump procurement',
    });
    expect(added.summary.spent).toBe(12000);
    expect(added.summary.pending).toBe(8000);

    // Updating or deleting cost_entries is forbidden
    expect(() => forbidCostEntryMutation('UPDATE')).toThrow(CostValidationError);
    expect(() => forbidCostEntryMutation('DELETE')).toThrow(CostValidationError);

    // Closing while pending > 0 fails unless a reason is provided
    expect(validateCloseTransition({ summary: added.summary }).ok).toBe(false);
    expect(
      validateCloseTransition({
        summary: added.summary,
        closedPendingReason: 'Contractor final bill awaiting treasury release',
      }).ok,
    ).toBe(true);
  });

  it('includes department spending_by_department in analytics and CSV export', () => {
    const store = createSeededStaffStore();
    const superAdmin = FICTIONAL_STAFF_PERSONAS['super-admin']!;
    const analytics = computeSuperAdminAnalytics(store, superAdmin);
    expect(Array.isArray(analytics.spending_by_department)).toBe(true);
    const csv = buildAnalyticsCsv(analytics);
    expect(csv).toContain('spending_vs_pending');
  });
});

describe('End-to-end server flow: citizen photos -> officer resolve -> citizen confirm & reopen', () => {
  it('supports confirm and reopen paths while gating public photos on citizen consent', async () => {
    const citizenSession = {
      id: 'citizen-flow-user',
      role: 'citizen' as const,
      fullName: 'Sita Devi',
      phone: '+919876543211',
      email: 'sita@example.com',
      villageId: '10000000-0000-4000-8000-000000001001',
      preferredLanguage: 'en' as const,
      consentPublicIdentity: false,
      officerId: null,
      departmentId: null,
      jurisdictionId: null,
      level: null,
      exp: Date.now() + 3600_000,
    };

    const beforeMedia = await processAndStoreMedia({
      bytes: makeValidPngBytes(),
      kind: 'before',
      uploadedBy: citizenSession.id,
    });

    const created = await createCitizenGrievance({
      description: 'Handpump pipe leaking near Chintalapudi school',
      language: 'en',
      category_id: '30000000-0000-4000-8000-000000000002',
      village_jurisdiction_id: '10000000-0000-4000-8000-000000001001',
      before_media_ids: [beforeMedia.id],
      consent_public_identity: false,
      citizen_id: citizenSession.id,
    });

    // Public visitor (null viewer) sees NO photos when consent is false
    const unconsentedPublic = await getPublicGrievanceByCode(created.public_code, null);
    expect(unconsentedPublic?.before_photos).toHaveLength(0);

    // Owner sees before photo
    const ownerViewBefore = await getPublicGrievanceByCode(created.public_code, citizenSession);
    expect(ownerViewBefore?.before_photos).toHaveLength(1);

    // Outside-jurisdiction officer CANNOT resolve this grievance
    const roadsOfficer = FICTIONAL_STAFF_PERSONAS['officer-roads-kothapalle']!;
    const waterOfficer = FICTIONAL_STAFF_PERSONAS['officer-water-chintalapudi']!;
    const afterMedia = await processAndStoreMedia({
      bytes: makeValidPngBytes(),
      kind: 'after',
      uploadedBy: waterOfficer.profileId,
    });

    expect(() =>
      performOfficerAction(getStaffWorkspaceStore(), roadsOfficer, created.id, {
        action: 'resolve_work',
        note: 'Wrong officer resolve',
        afterMediaIds: [afterMedia.id],
        resolutionStatus: 'resolved',
        cost: { estimated: 5000, sanctioned: 5000, spent: 5000 },
      }),
    ).toThrow(StaffAuthError);

    // Correct Water officer resolves with after photo + cost breakdown
    performOfficerAction(getStaffWorkspaceStore(), waterOfficer, created.id, {
      action: 'resolve_work',
      note: 'Replaced leaking GI pipe and tested flow',
      afterMediaIds: [afterMedia.id],
      resolutionStatus: 'resolved',
      cost: { estimated: 6000, sanctioned: 5500, spent: 5500 },
    });

    const resolvedOwnerView = await getPublicGrievanceByCode(created.public_code, citizenSession);
    expect(resolvedOwnerView?.status).toBe('resolved');
    expect(resolvedOwnerView?.after_photos).toHaveLength(1);
    expect(resolvedOwnerView?.cost_summary?.spent).toBe(5500);
    expect(resolvedOwnerView?.cost_summary?.pending).toBe(0);
    expect(resolvedOwnerView?.can_verify).toBe(true);

    // Citizen reopens with a reason -> returns to 'open' with reopened event
    const reopened = await verifyCitizenGrievanceResolution({
      publicCode: created.public_code,
      citizen: citizenSession,
      decision: 'reopen',
      reason: 'Joint still dripping after 2 hours',
    });
    expect(reopened.status).toBe('open');
    expect(reopened.events.some((e) => e.type === 'reopened')).toBe(true);

    // Officer resolves again -> citizen confirms -> closed
    const afterMedia2 = await processAndStoreMedia({
      bytes: makeValidPngBytes(),
      kind: 'after',
      uploadedBy: waterOfficer.profileId,
    });
    performOfficerAction(getStaffWorkspaceStore(), waterOfficer, created.id, {
      action: 'resolve_work',
      note: 'Re-sealed flange with gasket',
      afterMediaIds: [afterMedia2.id],
      resolutionStatus: 'resolved',
      cost: { estimated: 6000, sanctioned: 6000, spent: 6000 },
    });

    const confirmed = await verifyCitizenGrievanceResolution({
      publicCode: created.public_code,
      citizen: citizenSession,
      decision: 'confirm',
    });
    expect(confirmed.status).toBe('closed');
  });

  it('rejects citizen verification past the 15-day window', async () => {
    const citizen = {
      id: 'citizen-expired-user',
      role: 'citizen' as const,
      fullName: 'Ramesh',
      phone: '+919876543299',
      email: null,
      villageId: null,
      preferredLanguage: 'en' as const,
      consentPublicIdentity: false,
      officerId: null,
      departmentId: null,
      jurisdictionId: null,
      level: null,
      exp: Date.now() + 3600_000,
    };

    const created = await createCitizenGrievance({
      description: 'Streetlight pole repair near tank',
      language: 'en',
      category_id: '30000000-0000-4000-8000-000000000002',
      village_jurisdiction_id: '10000000-0000-4000-8000-000000001001',
      consent_public_identity: false,
      citizen_id: citizen.id,
    });

    const waterOfficer = FICTIONAL_STAFF_PERSONAS['officer-water-chintalapudi']!;
    const afterMedia = await processAndStoreMedia({
      bytes: makeValidPngBytes(),
      kind: 'after',
      uploadedBy: waterOfficer.profileId,
    });

    const resolvedAt = subDays(new Date(), 20);
    performOfficerAction(
      getStaffWorkspaceStore(),
      waterOfficer,
      created.id,
      {
        action: 'resolve_work',
        note: 'Fixed',
        afterMediaIds: [afterMedia.id],
        resolutionStatus: 'resolved',
        cost: { estimated: 1000, sanctioned: 1000, spent: 1000 },
      },
      resolvedAt,
    );

    await expect(
      verifyCitizenGrievanceResolution({
        publicCode: created.public_code,
        citizen,
        decision: 'reopen',
        reason: 'Too late reopen attempt',
      }),
    ).rejects.toThrow(/15 days/);
  });
});
