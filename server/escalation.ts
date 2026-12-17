import { addDays } from 'date-fns';
import { z } from 'zod';
import { createAdminSupabaseClient } from '@/lib/supabase/server';
import { buildFactualPressNoteDraft } from '@/server/services/media-notifier.service';

export const MS_PER_DAY = 86_400_000;
export const REOPEN_WINDOW_DAYS = 15;
export const MAX_AUTHORITY_LEVEL = 6;

export const LEVEL_LABELS: Record<number, string> = {
  1: 'Level 1 Field Officer',
  2: 'Level 2 Officer',
  3: 'Level 3 Officer',
  4: 'Head of Department',
  5: "Minister's Office",
  6: "Chief Minister's Office",
};

export type GrievanceStatus =
  | 'open'
  | 'in_progress'
  | 'need_info'
  | 'resolved'
  | 'closed'
  | 'public_disclosure';

export type GrievanceEventType =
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

export interface EscalationGrievance {
  id: string;
  public_code: string;
  citizen_id: string;
  category_id: string;
  jurisdiction_id: string;
  title: string;
  status: GrievanceStatus;
  current_level: number;
  current_officer_id: string | null;
  fallback_admin_id: string | null;
  level_entered_at: Date;
  due_at: Date;
  sla_paused_at: Date | null;
  resolved_at: Date | null;
  public_disclosed_at: Date | null;
  supporter_count?: number;
  moderation_status?: 'clean' | 'flagged' | 'confirmed_abuse' | 'cleared';
  created_at: Date;
}

/**
 * Computes escalation priority from supporter count and overdue duration
 * so widely-supported village problems are processed first.
 */
export function computeEscalationPriorityScore(
  grievance: Pick<EscalationGrievance, 'supporter_count' | 'due_at'>,
  now: Date = new Date(),
): number {
  const supporters = Math.max(1, grievance.supporter_count ?? 1);
  const overdueHours = Math.max(0, (now.getTime() - grievance.due_at.getTime()) / 3_600_000);
  return supporters * 100 + Math.round(overdueHours);
}

export interface EscalationCategoryMeta {
  id: string;
  department_id: string;
  name_en: string;
}

export interface EscalationJurisdictionMeta {
  id: string;
  parent_id: string | null;
  type: 'village' | 'mandal' | 'district' | 'state';
  name: string;
}

export interface EscalationOfficerMeta {
  id: string;
  profile_id: string | null;
  department_id: string | null;
  jurisdiction_id: string;
  level: number;
  designation: string;
  email: string;
  office_type: 'officer' | 'minister_office' | 'cm_office';
}

export interface EscalationAdminMeta {
  id: string;
  full_name: string;
  role: 'dept_admin' | 'super_admin';
}

export interface EscalationPolicyMeta {
  category_id: string;
  level: number;
  sla_days: number;
}

export interface GrievanceEventInsert {
  grievance_id: string;
  type: GrievanceEventType;
  actor_id: string | null;
  from_level: number | null;
  to_level: number | null;
  note: string;
  idempotency_key?: string;
  created_at: Date;
}

export interface MediaAlertDraftInsert {
  grievance_id: string;
  sent_at: Date;
  payload: {
    public_code: string;
    category_name: string;
    mandal_name: string;
    district_name: string;
    submitted_at: string;
    escalation_count: number;
    draft_text: string;
    status: 'draft';
  };
}

export interface NotificationMessage {
  recipientType: 'officer' | 'dept_admin' | 'citizen';
  recipientId: string;
  grievanceId: string;
  kind: 'escalated' | 'reminder_50' | 'reminder_90' | 'public_disclosure' | 'resolved' | 'reopened';
  level: number;
  message: string;
}

export interface EscalationStore {
  /**
   * Claims a batch of active grievances using row locks (FOR UPDATE SKIP LOCKED in Postgres).
   */
  claimBatch(batchSize: number, now: Date): Promise<EscalationGrievance[]>;
  releaseBatch?(ids: string[]): Promise<void>;
  getGrievanceById(id: string): Promise<EscalationGrievance | null>;
  updateGrievance(id: string, patch: Partial<EscalationGrievance>): Promise<EscalationGrievance>;
  getCategory(categoryId: string): Promise<EscalationCategoryMeta | null>;
  getSlaDays(categoryId: string, level: number): Promise<number | null>;
  getJurisdictions(): Promise<EscalationJurisdictionMeta[]>;
  getOfficers(): Promise<EscalationOfficerMeta[]>;
  getDeptAdmins(): Promise<EscalationAdminMeta[]>;
  getCitizenDisplayInfo(
    citizenId: string,
  ): Promise<{ full_name: string; consent_public_identity: boolean } | null>;
  countEscalationEvents(grievanceId: string): Promise<number>;
  /**
   * Inserts an audit event idempotently. Returns false if idempotency_key already exists.
   */
  appendEventIdempotent(event: GrievanceEventInsert): Promise<boolean>;
  /**
   * Inserts a factual media alert draft once per grievance (never auto-spams).
   */
  createMediaAlertDraftOnce(draft: MediaAlertDraftInsert): Promise<boolean>;
}

export interface EscalationHooks {
  notify?: (msg: NotificationMessage) => Promise<void> | void;
}

export interface BatchResult {
  claimedCount: number;
  escalatedIds: string[];
  disclosedIds: string[];
  reminder50Ids: string[];
  reminder90Ids: string[];
  fallbackAdminAssignedIds: string[];
  skippedIds: string[];
}

export class EscalationDomainError extends Error {
  constructor(
    public readonly code:
      | 'NOT_FOUND'
      | 'INVALID_STATE'
      | 'REOPEN_WINDOW_EXPIRED'
      | 'MISSING_SLA_POLICY'
      | 'DEMO_MODE_FORBIDDEN',
    message: string,
  ) {
    super(message);
    this.name = 'EscalationDomainError';
  }
}

export function isDemoModeEnabled(): boolean {
  return (
    process.env.NODE_ENV !== 'production' &&
    (process.env.DEMO_MODE === 'true' || process.env.ENABLE_DEMO_MODE === 'true')
  );
}

export function assertDemoModeAllowed(): void {
  if (process.env.NODE_ENV === 'production') {
    throw new EscalationDomainError(
      'DEMO_MODE_FORBIDDEN',
      'Demo time simulation is strictly forbidden in production.',
    );
  }
  if (process.env.DEMO_MODE !== 'true' && process.env.ENABLE_DEMO_MODE !== 'true') {
    throw new EscalationDomainError(
      'DEMO_MODE_FORBIDDEN',
      'Demo mode is disabled. Set DEMO_MODE=true in non-production environments to use time simulation.',
    );
  }
}

export function getDemoTimeMultiplier(): number {
  if (!isDemoModeEnabled()) {
    return 1;
  }
  const parsed = Number(process.env.DEMO_TIME_MULTIPLIER ?? '1');
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

export function getSimulatedNow(realNow: Date, anchor: Date, multiplier = getDemoTimeMultiplier()): Date {
  if (multiplier <= 1) {
    return realNow;
  }
  const elapsedMs = Math.max(0, realNow.getTime() - anchor.getTime());
  return new Date(anchor.getTime() + elapsedMs * multiplier);
}

/**
 * Walks the jurisdictions tree upward to resolve the target authority level officer.
 * Falls back to a dept_admin if no officer exists at the target level.
 */
export function resolveNextAuthority(params: {
  jurisdictionId: string;
  departmentId: string;
  targetLevel: number;
  jurisdictions: EscalationJurisdictionMeta[];
  officers: EscalationOfficerMeta[];
  deptAdmins: EscalationAdminMeta[];
}): {
  officer: EscalationOfficerMeta | null;
  fallbackAdmin: EscalationAdminMeta | null;
  reason: string;
} {
  const jurMap = new Map(params.jurisdictions.map((j) => [j.id, j]));
  const visited = new Set<string>();
  let cursor: string | null = params.jurisdictionId;

  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    const jur = jurMap.get(cursor);

    const matched = params.officers.find((o) => {
      if (o.level !== params.targetLevel) return false;
      if (o.jurisdiction_id !== cursor) return false;
      if (params.targetLevel <= 4) {
        return o.department_id === params.departmentId;
      }
      return o.department_id === params.departmentId || o.department_id === null;
    });

    if (matched) {
      return {
        officer: matched,
        fallbackAdmin: null,
        reason: `Assigned ${LEVEL_LABELS[params.targetLevel] ?? `Level ${params.targetLevel}`} (${matched.designation}) at ${jur?.type ?? 'jurisdiction'} '${jur?.name ?? cursor}'.`,
      };
    }

    cursor = jur?.parent_id ?? null;
  }

  // Fallback to dept_admin when no officer exists for the target level & jurisdiction
  const adminOfficer = params.officers.find(
    (o) =>
      o.department_id === params.departmentId &&
      o.profile_id !== null &&
      params.deptAdmins.some((a) => a.id === o.profile_id),
  );
  const adminProfile =
    (adminOfficer?.profile_id
      ? params.deptAdmins.find((a) => a.id === adminOfficer.profile_id)
      : undefined) ??
    params.deptAdmins.find((a) => a.role === 'dept_admin') ??
    params.deptAdmins[0] ??
    null;

  if (adminProfile || adminOfficer) {
    return {
      officer: adminOfficer ?? null,
      fallbackAdmin: adminProfile,
      reason: `No Level ${params.targetLevel} officer found; fallback assigned to dept_admin '${adminProfile?.full_name ?? adminOfficer?.designation ?? 'Department Admin'}'.`,
    };
  }

  return {
    officer: null,
    fallbackAdmin: null,
    reason: `No Level ${params.targetLevel} officer or dept_admin available.`,
  };
}

function resolveMandalAndDistrict(
  jurisdictionId: string,
  jurisdictions: EscalationJurisdictionMeta[],
): { mandalName: string; districtName: string } {
  const jurMap = new Map(jurisdictions.map((j) => [j.id, j]));
  const visited = new Set<string>();
  let cursor: string | null = jurisdictionId;
  let mandalName = 'Unknown Mandal';
  let districtName = 'Unknown District';

  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    const node = jurMap.get(cursor);
    if (!node) break;
    if (node.type === 'mandal') mandalName = node.name;
    if (node.type === 'district') districtName = node.name;
    cursor = node.parent_id;
  }

  return { mandalName, districtName };
}

/**
 * Deterministic, idempotent escalation batch processor.
 * Safe to run concurrently or repeatedly across batches.
 */
export async function runEscalationBatch(
  store: EscalationStore,
  options: { batchSize?: number; now?: Date; hooks?: EscalationHooks } = {},
): Promise<BatchResult> {
  const batchSize = options.batchSize ?? 50;
  const now = options.now ?? new Date();
  const notify = options.hooks?.notify;

  const claimed = await store.claimBatch(batchSize, now);
  const claimedIds = claimed.map((g) => g.id);

  const result: BatchResult = {
    claimedCount: claimed.length,
    escalatedIds: [],
    disclosedIds: [],
    reminder50Ids: [],
    reminder90Ids: [],
    fallbackAdminAssignedIds: [],
    skippedIds: [],
  };

  if (claimed.length === 0) {
    return result;
  }

  try {
    const [jurisdictions, officers, deptAdmins] = await Promise.all([
      store.getJurisdictions(),
      store.getOfficers(),
      store.getDeptAdmins(),
    ]);

    const sortedClaimed = [...claimed].sort(
      (a, b) =>
        computeEscalationPriorityScore(b, now) - computeEscalationPriorityScore(a, now),
    );

    for (const grievance of sortedClaimed) {
      // Only open or in_progress grievances with unpaused SLA and non-abuse moderation are eligible
      if (
        (grievance.status !== 'open' && grievance.status !== 'in_progress') ||
        grievance.sla_paused_at !== null ||
        grievance.moderation_status === 'confirmed_abuse'
      ) {
        result.skippedIds.push(grievance.id);
        continue;
      }

      const category = await store.getCategory(grievance.category_id);
      if (!category) {
        result.skippedIds.push(grievance.id);
        continue;
      }

      // Case A: Overdue (strictly now > due_at) -> escalate or move to public_disclosure
      if (now.getTime() > grievance.due_at.getTime()) {
        if (grievance.current_level >= MAX_AUTHORITY_LEVEL) {
          const idempKey = `pubdisc:${grievance.id}:${grievance.level_entered_at.toISOString()}`;
          const insertedEvent = await store.appendEventIdempotent({
            grievance_id: grievance.id,
            type: 'media_alert',
            actor_id: null,
            from_level: MAX_AUTHORITY_LEVEL,
            to_level: null,
            note: 'Escalation window exceeded at Chief Minister Office; grievance moved to public_disclosure and media alert draft created.',
            idempotency_key: idempKey,
            created_at: now,
          });

          if (!insertedEvent) {
            result.skippedIds.push(grievance.id);
            continue;
          }

          await store.updateGrievance(grievance.id, {
            status: 'public_disclosure',
            public_disclosed_at: now,
          });

          const [citizen, escCount] = await Promise.all([
            store.getCitizenDisplayInfo(grievance.citizen_id),
            store.countEscalationEvents(grievance.id),
          ]);
          const { mandalName, districtName } = resolveMandalAndDistrict(
            grievance.jurisdiction_id,
            jurisdictions,
          );

          const draftText = buildFactualPressNoteDraft({
            complaintCode: grievance.public_code,
            categoryName: category.name_en,
            mandalName,
            districtName,
            submittedAt: grievance.created_at,
            escalationCount: escCount,
            citizenName: citizen?.full_name,
            consentPublicIdentity: citizen?.consent_public_identity ?? false,
          });

          await store.createMediaAlertDraftOnce({
            grievance_id: grievance.id,
            sent_at: now,
            payload: {
              public_code: grievance.public_code,
              category_name: category.name_en,
              mandal_name: mandalName,
              district_name: districtName,
              submitted_at: grievance.created_at.toISOString(),
              escalation_count: escCount,
              draft_text: draftText,
              status: 'draft',
            },
          });

          await notify?.({
            recipientType: 'citizen',
            recipientId: grievance.citizen_id,
            grievanceId: grievance.id,
            kind: 'public_disclosure',
            level: MAX_AUTHORITY_LEVEL,
            message: `Grievance ${grievance.public_code} is now listed on the public Pending Too Long board.`,
          });

          result.disclosedIds.push(grievance.id);
          continue;
        }

        // Escalate from current_level -> nextLevel
        const fromLevel = grievance.current_level;
        const nextLevel = fromLevel + 1;
        const nextSlaDays = await store.getSlaDays(grievance.category_id, nextLevel);

        if (nextSlaDays === null) {
          throw new EscalationDomainError(
            'MISSING_SLA_POLICY',
            `Missing escalation_policies entry for category ${grievance.category_id} level ${nextLevel}`,
          );
        }

        const escKey = `esc:${grievance.id}:L${fromLevel}->L${nextLevel}:${grievance.level_entered_at.toISOString()}`;
        const authority = resolveNextAuthority({
          jurisdictionId: grievance.jurisdiction_id,
          departmentId: category.department_id,
          targetLevel: nextLevel,
          jurisdictions,
          officers,
          deptAdmins,
        });

        const inserted = await store.appendEventIdempotent({
          grievance_id: grievance.id,
          type: 'escalated',
          actor_id: null,
          from_level: fromLevel,
          to_level: nextLevel,
          note: authority.reason,
          idempotency_key: escKey,
          created_at: now,
        });

        if (!inserted) {
          result.skippedIds.push(grievance.id);
          continue;
        }

        const nextDueAt = addDays(now, nextSlaDays);
        await store.updateGrievance(grievance.id, {
          current_level: nextLevel,
          current_officer_id: authority.officer?.id ?? null,
          fallback_admin_id: authority.fallbackAdmin?.id ?? null,
          level_entered_at: now,
          due_at: nextDueAt,
        });

        if (authority.fallbackAdmin) {
          result.fallbackAdminAssignedIds.push(grievance.id);
          await notify?.({
            recipientType: 'dept_admin',
            recipientId: authority.fallbackAdmin.id,
            grievanceId: grievance.id,
            kind: 'escalated',
            level: nextLevel,
            message: `Fallback escalation for ${grievance.public_code} to Level ${nextLevel} (${authority.reason}).`,
          });
        } else if (authority.officer) {
          await notify?.({
            recipientType: 'officer',
            recipientId: authority.officer.id,
            grievanceId: grievance.id,
            kind: 'escalated',
            level: nextLevel,
            message: `Grievance ${grievance.public_code} escalated from Level ${fromLevel} to Level ${nextLevel}.`,
          });
        }

        await notify?.({
          recipientType: 'citizen',
          recipientId: grievance.citizen_id,
          grievanceId: grievance.id,
          kind: 'escalated',
          level: nextLevel,
          message: `Your grievance ${grievance.public_code} was escalated to ${LEVEL_LABELS[nextLevel] ?? `Level ${nextLevel}`}.`,
        });

        result.escalatedIds.push(grievance.id);
        continue;
      }

      // Case B: Not yet overdue -> check 50% and 90% SLA reminder thresholds
      const totalWindowMs = grievance.due_at.getTime() - grievance.level_entered_at.getTime();
      if (totalWindowMs <= 0) {
        result.skippedIds.push(grievance.id);
        continue;
      }

      const elapsedMs = now.getTime() - grievance.level_entered_at.getTime();
      const ratio = elapsedMs / totalWindowMs;
      const recipientId = grievance.current_officer_id ?? grievance.fallback_admin_id;
      const recipientType = grievance.current_officer_id ? 'officer' : 'dept_admin';

      if (ratio >= 0.5) {
        const key50 = `rem50:${grievance.id}:L${grievance.current_level}:${grievance.level_entered_at.toISOString()}`;
        const inserted50 = await store.appendEventIdempotent({
          grievance_id: grievance.id,
          type: 'reminder',
          actor_id: null,
          from_level: grievance.current_level,
          to_level: grievance.current_level,
          note: `50% SLA reminder at Level ${grievance.current_level}.`,
          idempotency_key: key50,
          created_at: now,
        });

        if (inserted50) {
          result.reminder50Ids.push(grievance.id);
          if (recipientId) {
            await notify?.({
              recipientType,
              recipientId,
              grievanceId: grievance.id,
              kind: 'reminder_50',
              level: grievance.current_level,
              message: `50% SLA reminder for grievance ${grievance.public_code} at Level ${grievance.current_level}.`,
            });
          }
        }
      }

      if (ratio >= 0.9) {
        const key90 = `rem90:${grievance.id}:L${grievance.current_level}:${grievance.level_entered_at.toISOString()}`;
        const inserted90 = await store.appendEventIdempotent({
          grievance_id: grievance.id,
          type: 'reminder',
          actor_id: null,
          from_level: grievance.current_level,
          to_level: grievance.current_level,
          note: `90% SLA urgent reminder at Level ${grievance.current_level}.`,
          idempotency_key: key90,
          created_at: now,
        });

        if (inserted90) {
          result.reminder90Ids.push(grievance.id);
          if (recipientId) {
            await notify?.({
              recipientType,
              recipientId,
              grievanceId: grievance.id,
              kind: 'reminder_90',
              level: grievance.current_level,
              message: `90% SLA urgent reminder for grievance ${grievance.public_code} at Level ${grievance.current_level}.`,
            });
          }
        }
      }
    }
  } finally {
    await store.releaseBatch?.(claimedIds);
  }

  return result;
}

/**
 * Pauses the SLA clock when an officer requests additional information (status -> need_info).
 */
export async function pauseGrievanceForNeedInfo(
  store: EscalationStore,
  params: { grievanceId: string; actorId: string; note: string; now?: Date },
): Promise<EscalationGrievance> {
  const now = params.now ?? new Date();
  const grievance = await store.getGrievanceById(params.grievanceId);
  if (!grievance) {
    throw new EscalationDomainError('NOT_FOUND', 'Grievance not found');
  }
  if (grievance.status !== 'open' && grievance.status !== 'in_progress') {
    throw new EscalationDomainError(
      'INVALID_STATE',
      `Cannot pause SLA from status '${grievance.status}'`,
    );
  }

  const updated = await store.updateGrievance(grievance.id, {
    status: 'need_info',
    sla_paused_at: now,
  });

  await store.appendEventIdempotent({
    grievance_id: grievance.id,
    type: 'status_change',
    actor_id: params.actorId,
    from_level: grievance.current_level,
    to_level: grievance.current_level,
    note: `SLA paused for need_info: ${params.note}`,
    created_at: now,
  });

  return updated;
}

/**
 * Resumes a paused SLA when the citizen replies, extending due_at by the exact paused duration.
 */
export async function resumeGrievanceFromNeedInfo(
  store: EscalationStore,
  params: { grievanceId: string; citizenId: string; replyNote: string; now?: Date },
): Promise<EscalationGrievance> {
  const now = params.now ?? new Date();
  const grievance = await store.getGrievanceById(params.grievanceId);
  if (!grievance) {
    throw new EscalationDomainError('NOT_FOUND', 'Grievance not found');
  }
  if (grievance.status !== 'need_info' || grievance.sla_paused_at === null) {
    throw new EscalationDomainError('INVALID_STATE', 'Grievance SLA is not currently paused');
  }

  const pausedMs = Math.max(0, now.getTime() - grievance.sla_paused_at.getTime());
  const extendedDueAt = new Date(grievance.due_at.getTime() + pausedMs);

  const updated = await store.updateGrievance(grievance.id, {
    status: 'in_progress',
    sla_paused_at: null,
    due_at: extendedDueAt,
  });

  await store.appendEventIdempotent({
    grievance_id: grievance.id,
    type: 'comment',
    actor_id: params.citizenId,
    from_level: grievance.current_level,
    to_level: grievance.current_level,
    note: `Citizen replied; SLA resumed (due_at extended by ${Math.round(pausedMs / MS_PER_DAY)}d): ${params.replyNote}`,
    created_at: now,
  });

  return updated;
}

/**
 * Marks a grievance resolved by an officer, stopping escalation and opening the 15-day confirm/reopen window.
 */
export async function resolveGrievance(
  store: EscalationStore,
  params: {
    grievanceId: string;
    actorId: string;
    note: string;
    now?: Date;
    hooks?: EscalationHooks;
  },
): Promise<EscalationGrievance> {
  const now = params.now ?? new Date();
  const grievance = await store.getGrievanceById(params.grievanceId);
  if (!grievance) {
    throw new EscalationDomainError('NOT_FOUND', 'Grievance not found');
  }
  if (grievance.status === 'closed' || grievance.status === 'resolved') {
    throw new EscalationDomainError(
      'INVALID_STATE',
      `Grievance is already '${grievance.status}'`,
    );
  }

  const updated = await store.updateGrievance(grievance.id, {
    status: 'resolved',
    resolved_at: now,
    sla_paused_at: null,
  });

  await store.appendEventIdempotent({
    grievance_id: grievance.id,
    type: 'resolved',
    actor_id: params.actorId,
    from_level: grievance.current_level,
    to_level: grievance.current_level,
    note: params.note,
    created_at: now,
  });

  await params.hooks?.notify?.({
    recipientType: 'citizen',
    recipientId: grievance.citizen_id,
    grievanceId: grievance.id,
    kind: 'resolved',
    level: grievance.current_level,
    message: `Grievance ${grievance.public_code} was marked resolved. You can confirm or reopen within ${REOPEN_WINDOW_DAYS} days.`,
  });

  return updated;
}

/**
 * Citizen confirms resolution, permanently closing the grievance.
 */
export async function confirmGrievanceResolution(
  store: EscalationStore,
  params: { grievanceId: string; citizenId: string; now?: Date },
): Promise<EscalationGrievance> {
  const now = params.now ?? new Date();
  const grievance = await store.getGrievanceById(params.grievanceId);
  if (!grievance) {
    throw new EscalationDomainError('NOT_FOUND', 'Grievance not found');
  }
  if (grievance.status !== 'resolved') {
    throw new EscalationDomainError('INVALID_STATE', 'Only resolved grievances can be confirmed');
  }

  const updated = await store.updateGrievance(grievance.id, {
    status: 'closed',
  });

  await store.appendEventIdempotent({
    grievance_id: grievance.id,
    type: 'status_change',
    actor_id: params.citizenId,
    from_level: grievance.current_level,
    to_level: grievance.current_level,
    note: 'Citizen confirmed resolution; grievance closed.',
    created_at: now,
  });

  return updated;
}

/**
 * Citizen reopens a resolved grievance within 15 days. Restarts SLA at current_level and logs 'reopened'.
 */
export async function reopenGrievance(
  store: EscalationStore,
  params: {
    grievanceId: string;
    citizenId: string;
    reason: string;
    now?: Date;
    hooks?: EscalationHooks;
  },
): Promise<EscalationGrievance> {
  const now = params.now ?? new Date();
  const grievance = await store.getGrievanceById(params.grievanceId);
  if (!grievance) {
    throw new EscalationDomainError('NOT_FOUND', 'Grievance not found');
  }
  if (grievance.status !== 'resolved' || grievance.resolved_at === null) {
    throw new EscalationDomainError('INVALID_STATE', 'Only resolved grievances can be reopened');
  }

  const elapsedSinceResolveMs = now.getTime() - grievance.resolved_at.getTime();
  if (elapsedSinceResolveMs > REOPEN_WINDOW_DAYS * MS_PER_DAY) {
    throw new EscalationDomainError(
      'REOPEN_WINDOW_EXPIRED',
      `Reopen window of ${REOPEN_WINDOW_DAYS} days has expired`,
    );
  }

  const slaDays = await store.getSlaDays(grievance.category_id, grievance.current_level);
  if (slaDays === null) {
    throw new EscalationDomainError(
      'MISSING_SLA_POLICY',
      `Missing escalation_policies entry for category ${grievance.category_id} level ${grievance.current_level}`,
    );
  }

  const updated = await store.updateGrievance(grievance.id, {
    status: 'open',
    resolved_at: null,
    sla_paused_at: null,
    level_entered_at: now,
    due_at: addDays(now, slaDays),
  });

  await store.appendEventIdempotent({
    grievance_id: grievance.id,
    type: 'reopened',
    actor_id: params.citizenId,
    from_level: grievance.current_level,
    to_level: grievance.current_level,
    note: `Citizen reopened within 15 days at Level ${grievance.current_level}: ${params.reason}`,
    created_at: now,
  });

  const officerRecipient = grievance.current_officer_id ?? grievance.fallback_admin_id;
  if (officerRecipient) {
    await params.hooks?.notify?.({
      recipientType: grievance.current_officer_id ? 'officer' : 'dept_admin',
      recipientId: officerRecipient,
      grievanceId: grievance.id,
      kind: 'reopened',
      level: grievance.current_level,
      message: `Grievance ${grievance.public_code} was reopened by the citizen at Level ${grievance.current_level}.`,
    });
  }

  return updated;
}

export const simulateDaysInputSchema = z.object({
  grievanceId: z.string().uuid(),
  days: z.number().positive().max(365),
});

/**
 * DEMO MODE ONLY: Advances a grievance's clock by shifting its timestamps backward by `days`
 * and runs the escalation state machine so judges can observe the full ladder in minutes.
 */
export async function simulateDaysForGrievance(
  store: EscalationStore,
  params: { grievanceId: string; days: number; now?: Date; hooks?: EscalationHooks },
): Promise<{ grievance: EscalationGrievance; batchResult: BatchResult }> {
  assertDemoModeAllowed();
  const parsed = simulateDaysInputSchema.parse({
    grievanceId: params.grievanceId,
    days: params.days,
  });

  const now = params.now ?? new Date();
  const grievance = await store.getGrievanceById(parsed.grievanceId);
  if (!grievance) {
    throw new EscalationDomainError('NOT_FOUND', 'Grievance not found');
  }

  const shiftMs = parsed.days * MS_PER_DAY;
  await store.updateGrievance(grievance.id, {
    level_entered_at: new Date(grievance.level_entered_at.getTime() - shiftMs),
    due_at: new Date(grievance.due_at.getTime() - shiftMs),
    sla_paused_at: grievance.sla_paused_at
      ? new Date(grievance.sla_paused_at.getTime() - shiftMs)
      : null,
    resolved_at: grievance.resolved_at
      ? new Date(grievance.resolved_at.getTime() - shiftMs)
      : null,
  });

  const batchResult = await runEscalationBatch(store, {
    batchSize: 50,
    now,
    hooks: params.hooks,
  });

  const refreshed = await store.getGrievanceById(grievance.id);
  return {
    grievance: refreshed ?? grievance,
    batchResult,
  };
}

// ---------------------------------------------------------------------------
// Supabase Store Adapter (Postgres + SELECT ... FOR UPDATE SKIP LOCKED RPC)
// ---------------------------------------------------------------------------

interface RawGrievanceRow {
  id: string;
  public_code: string;
  citizen_id: string;
  category_id: string;
  jurisdiction_id: string;
  title: string;
  status: GrievanceStatus;
  current_level: number;
  current_officer_id: string | null;
  fallback_admin_id: string | null;
  level_entered_at: string;
  due_at: string;
  sla_paused_at: string | null;
  resolved_at: string | null;
  public_disclosed_at: string | null;
  created_at: string;
}

function mapRowToGrievance(row: RawGrievanceRow): EscalationGrievance {
  return {
    id: row.id,
    public_code: row.public_code,
    citizen_id: row.citizen_id,
    category_id: row.category_id,
    jurisdiction_id: row.jurisdiction_id,
    title: row.title,
    status: row.status,
    current_level: row.current_level,
    current_officer_id: row.current_officer_id,
    fallback_admin_id: row.fallback_admin_id,
    level_entered_at: new Date(row.level_entered_at),
    due_at: new Date(row.due_at),
    sla_paused_at: row.sla_paused_at ? new Date(row.sla_paused_at) : null,
    resolved_at: row.resolved_at ? new Date(row.resolved_at) : null,
    public_disclosed_at: row.public_disclosed_at ? new Date(row.public_disclosed_at) : null,
    created_at: new Date(row.created_at),
  };
}

export function createSupabaseEscalationStore(): EscalationStore {
  const supabase = createAdminSupabaseClient();

  return {
    async claimBatch(batchSize, now) {
      const { data, error } = await supabase.rpc('claim_escalation_batch', {
        p_batch_size: batchSize,
        p_now: now.toISOString(),
      });
      if (error) throw new Error(`claim_escalation_batch failed: ${error.message}`);
      return ((data ?? []) as RawGrievanceRow[]).map(mapRowToGrievance);
    },

    async getGrievanceById(id) {
      const { data, error } = await supabase
        .from('grievances')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (error) throw new Error(`getGrievanceById failed: ${error.message}`);
      return data ? mapRowToGrievance(data as RawGrievanceRow) : null;
    },

    async updateGrievance(id, patch) {
      const dbPatch: Record<string, unknown> = { ...patch };
      for (const key of [
        'level_entered_at',
        'due_at',
        'sla_paused_at',
        'resolved_at',
        'public_disclosed_at',
        'created_at',
      ] as const) {
        if (key in patch) {
          const val = patch[key];
          dbPatch[key] = val instanceof Date ? val.toISOString() : val;
        }
      }

      const { data, error } = await supabase
        .from('grievances')
        .update(dbPatch)
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw new Error(`updateGrievance failed: ${error.message}`);
      return mapRowToGrievance(data as RawGrievanceRow);
    },

    async getCategory(categoryId) {
      const { data, error } = await supabase
        .from('categories')
        .select('id, department_id, name_en')
        .eq('id', categoryId)
        .maybeSingle();
      if (error) throw new Error(`getCategory failed: ${error.message}`);
      return (data as EscalationCategoryMeta | null) ?? null;
    },

    async getSlaDays(categoryId, level) {
      const { data, error } = await supabase
        .from('escalation_policies')
        .select('sla_days')
        .eq('category_id', categoryId)
        .eq('level', level)
        .maybeSingle();
      if (error) throw new Error(`getSlaDays failed: ${error.message}`);
      return (data as { sla_days: number } | null)?.sla_days ?? null;
    },

    async getJurisdictions() {
      const { data, error } = await supabase
        .from('jurisdictions')
        .select('id, parent_id, type, name');
      if (error) throw new Error(`getJurisdictions failed: ${error.message}`);
      return (data ?? []) as EscalationJurisdictionMeta[];
    },

    async getOfficers() {
      const { data, error } = await supabase
        .from('officers')
        .select('id, profile_id, department_id, jurisdiction_id, level, designation, email, office_type');
      if (error) throw new Error(`getOfficers failed: ${error.message}`);
      return (data ?? []) as EscalationOfficerMeta[];
    },

    async getDeptAdmins() {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, role')
        .in('role', ['dept_admin', 'super_admin']);
      if (error) throw new Error(`getDeptAdmins failed: ${error.message}`);
      return (data ?? []) as EscalationAdminMeta[];
    },

    async getCitizenDisplayInfo(citizenId) {
      const { data, error } = await supabase
        .from('profiles')
        .select('full_name, consent_public_identity')
        .eq('id', citizenId)
        .maybeSingle();
      if (error) throw new Error(`getCitizenDisplayInfo failed: ${error.message}`);
      return (data as { full_name: string; consent_public_identity: boolean } | null) ?? null;
    },

    async countEscalationEvents(grievanceId) {
      const { count, error } = await supabase
        .from('grievance_events')
        .select('id', { count: 'exact', head: true })
        .eq('grievance_id', grievanceId)
        .eq('type', 'escalated');
      if (error) throw new Error(`countEscalationEvents failed: ${error.message}`);
      return count ?? 0;
    },

    async appendEventIdempotent(event) {
      if (event.idempotency_key) {
        const { data, error } = await supabase
          .from('grievance_events')
          .upsert(
            {
              ...event,
              created_at: event.created_at.toISOString(),
            },
            { onConflict: 'idempotency_key', ignoreDuplicates: true },
          )
          .select('id');
        if (error) throw new Error(`appendEventIdempotent failed: ${error.message}`);
        return (data?.length ?? 0) > 0;
      }

      const { error } = await supabase.from('grievance_events').insert({
        ...event,
        created_at: event.created_at.toISOString(),
      });
      if (error) throw new Error(`appendEventIdempotent insert failed: ${error.message}`);
      return true;
    },

    async createMediaAlertDraftOnce(draft) {
      const { data, error } = await supabase
        .from('media_alerts')
        .upsert(
          {
            grievance_id: draft.grievance_id,
            sent_at: draft.sent_at.toISOString(),
            payload: draft.payload,
          },
          { onConflict: 'grievance_id', ignoreDuplicates: true },
        )
        .select('id');
      if (error) throw new Error(`createMediaAlertDraftOnce failed: ${error.message}`);
      return (data?.length ?? 0) > 0;
    },
  };
}
