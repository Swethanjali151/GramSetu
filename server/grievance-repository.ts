import { randomUUID } from 'node:crypto';
import { addDays, differenceInDays, subDays } from 'date-fns';
import type { SessionUser } from '@/lib/auth/token';
import {
  buildSeedGrievances,
  FICTIONAL_CATEGORIES,
  FICTIONAL_JURISDICTIONS,
  FICTIONAL_OFFICERS,
} from '@/lib/data/fictional-seed';
import { createAdminSupabaseClient } from '@/lib/supabase/server';
import {
  getGlobalCostStore,
  type CostEntryRecord,
  type GrievanceCostSummary,
} from '@/server/cost-service';
import { findDuplicateComplaints, type DuplicateMatch } from '@/server/duplicates';
import { REOPEN_WINDOW_DAYS } from '@/server/escalation';
import {
  attachMediaToGrievance,
  canUserReadGrievanceMedia,
  generateSignedUrlForStoredMedia,
  listMediaForGrievance,
  type GrievanceAccessContext,
} from '@/server/media-service';
import {
  flagComplaintForModeration,
  isExcludedByModeration,
  resolveModerationReview,
  type ModeratedGrievanceEntry,
  type ModerationStatus,
} from '@/server/moderation';
import { dispatchNotification } from '@/server/notifications';
import { hashPhoneIdentifier } from '@/server/otp';
import { routeGrievance, type RoutingData } from '@/server/routing';
import type { StaffActor } from '@/server/staff-auth';
import { getStaffWorkspaceStore } from '@/server/staff-service';

export interface PublicTimelineEvent {
  id: string;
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
  from_level: number | null;
  to_level: number | null;
  note: string | null;
  created_at: string;
}

export interface PublicMediaPhotoItem {
  id: string;
  kind: 'before' | 'after';
  signedUrl: string;
  mimeType: string;
  createdAt: string;
}

export interface PublicGrievanceView {
  id?: string;
  public_code: string;
  category_id: string;
  category_name_en: string;
  category_name_te: string;
  category_name_hi: string;
  mandal_name: string;
  district_name: string;
  title: string;
  status:
    | 'open'
    | 'in_progress'
    | 'need_info'
    | 'resolved'
    | 'resolved_payment_pending'
    | 'closed'
    | 'public_disclosure';
  current_level: number;
  officer_designation: string;
  level_entered_at: string;
  due_at: string;
  days_left: number;
  days_overdue: number;
  resolved_at: string | null;
  citizen_confirmed_at: string | null;
  consent_public_identity: boolean;
  can_verify: boolean;
  before_photos: PublicMediaPhotoItem[];
  after_photos: PublicMediaPhotoItem[];
  cost_summary: GrievanceCostSummary | null;
  cost_entries: CostEntryRecord[];
  created_at: string;
  events: PublicTimelineEvent[];
}

export interface PendingDisclosureItem {
  public_code: string;
  category_name_en: string;
  category_name_te: string;
  category_name_hi: string;
  mandal_name: string;
  district_name: string;
  current_level: number;
  days_overdue: number;
  public_disclosed_at: string;
}

export interface CreateCitizenGrievanceInput {
  description: string;
  language: 'en' | 'hi' | 'te';
  category_id?: string | null;
  village_jurisdiction_id: string;
  lat?: number | null;
  lng?: number | null;
  photo_data_url?: string | null;
  before_media_ids?: string[];
  consent_public_identity: boolean;
  citizen_name?: string | null;
  citizen_id?: string | null;
  citizen_email?: string | null;
  citizen_phone?: string | null;
}

export interface CreateCitizenGrievanceResult {
  id: string;
  public_code: string;
  category_id: string;
  category_name_en: string;
  category_name_te: string;
  category_name_hi: string;
  officer_designation: string;
  deadline_iso: string;
  sla_days: number;
}

interface StoredPrototypeGrievance {
  id: string;
  public_code: string;
  citizen_id: string;
  citizen_email: string | null;
  citizen_phone: string | null;
  category_id: string;
  jurisdiction_id: string;
  title: string;
  description: string;
  language: 'en' | 'hi' | 'te';
  status: PublicGrievanceView['status'];
  current_level: number;
  current_officer_id: string | null;
  officer_designation: string;
  level_entered_at: Date;
  due_at: Date;
  sla_paused_at: Date | null;
  resolved_at: Date | null;
  citizen_confirmed_at: Date | null;
  public_disclosed_at: Date | null;
  created_at: Date;
  consent_public_identity: boolean;
  supporter_count: number;
  supporter_phone_hashes: Set<string>;
  moderation_status: ModerationStatus;
  flagged_reason: string | null;
  flagged_by: string | null;
  flagged_at: string | null;
  moderated_by: string | null;
  moderated_at: string | null;
  events: PublicTimelineEvent[];
}

interface PrototypeMemoryStore {
  seq: number;
  grievances: Map<string, StoredPrototypeGrievance>;
}

const DEFAULT_LEVEL1_SLA_DAYS = 7;

function hasLiveSupabaseConfig(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return Boolean(
    url &&
      serviceKey &&
      !url.includes('your-project-id') &&
      !url.includes('example.supabase.co') &&
      !serviceKey.includes('your-supabase-service-role-key'),
  );
}

function getPrototypeStore(): PrototypeMemoryStore {
  const globalObj = globalThis as typeof globalThis & {
    __gramsetuPrototypeStore?: PrototypeMemoryStore;
  };

  if (!globalObj.__gramsetuPrototypeStore) {
    const grievances = new Map<string, StoredPrototypeGrievance>();
    for (const sample of buildSeedGrievances()) {
      const officer = FICTIONAL_OFFICERS.find((o) => o.id === sample.current_officer_id);
      grievances.set(sample.public_code, {
        id: sample.id,
        public_code: sample.public_code,
        citizen_id: sample.citizen_id,
        citizen_email: null,
        citizen_phone: null,
        category_id: sample.category_id,
        jurisdiction_id: sample.jurisdiction_id,
        title: sample.title,
        description: sample.description,
        language: sample.language,
        status: sample.status,
        current_level: sample.current_level,
        current_officer_id: sample.current_officer_id,
        officer_designation:
          officer?.designation ?? 'Mandal Grievance Nodal Officer (Fictional)',
        level_entered_at: sample.level_entered_at,
        due_at: sample.due_at,
        sla_paused_at: sample.sla_paused_at,
        resolved_at: sample.resolved_at,
        citizen_confirmed_at: null,
        public_disclosed_at: sample.public_disclosed_at,
        created_at: sample.created_at,
        consent_public_identity: false,
        supporter_count: sample.supporter_count,
        supporter_phone_hashes: new Set(),
        moderation_status: 'clean',
        flagged_reason: null,
        flagged_by: null,
        flagged_at: null,
        moderated_by: null,
        moderated_at: null,
        events: sample.events.map((e) => ({
          id: e.id,
          type: e.type,
          from_level: e.from_level,
          to_level: e.to_level,
          note: e.note,
          created_at: e.created_at.toISOString(),
        })),
      });
    }

    globalObj.__gramsetuPrototypeStore = {
      seq: 100,
      grievances,
    };
  }

  return globalObj.__gramsetuPrototypeStore;
}

function resolveMandalAndDistrict(jurisdictionId: string): {
  mandalName: string;
  districtName: string;
} {
  const map = new Map(FICTIONAL_JURISDICTIONS.map((j) => [j.id, j]));
  let cursor: string | null = jurisdictionId;
  let mandalName = 'Kothapalle Mandal';
  let districtName = 'Nallamala Valley District';
  const visited = new Set<string>();

  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    const node = map.get(cursor);
    if (!node) break;
    if (node.type === 'mandal') mandalName = node.name;
    if (node.type === 'district') districtName = node.name;
    cursor = node.parent_id;
  }

  return { mandalName, districtName };
}

export function getSeedRoutingData(): RoutingData {
  return {
    categories: FICTIONAL_CATEGORIES,
    jurisdictions: FICTIONAL_JURISDICTIONS,
    officers: FICTIONAL_OFFICERS,
  };
}

export function listVillages() {
  const jurMap = new Map(FICTIONAL_JURISDICTIONS.map((j) => [j.id, j]));
  return FICTIONAL_JURISDICTIONS.filter((j) => j.type === 'village').map((v) => {
    const mandal = v.parent_id ? jurMap.get(v.parent_id) : undefined;
    const district = mandal?.parent_id ? jurMap.get(mandal.parent_id) : undefined;
    return {
      id: v.id,
      name: v.name,
      mandalName: mandal?.name ?? '',
      districtName: district?.name ?? '',
    };
  });
}

export async function createCitizenGrievance(
  input: CreateCitizenGrievanceInput,
): Promise<CreateCitizenGrievanceResult> {
  const routingData = getSeedRoutingData();
  const routing = await routeGrievance(
    {
      description: input.description,
      category_id: input.category_id ?? undefined,
      village_jurisdiction_id: input.village_jurisdiction_id,
    },
    { data: routingData },
  );

  const category =
    FICTIONAL_CATEGORIES.find((c) => c.id === routing.category_id) ?? FICTIONAL_CATEGORIES[0]!;
  const officer = FICTIONAL_OFFICERS.find((o) => o.id === routing.assigned_officer_id);
  const officerDesignation =
    officer?.designation ?? 'Mandal Grievance Nodal Officer (Fictional)';

  const now = new Date();
  const slaDays = DEFAULT_LEVEL1_SLA_DAYS;
  let effectiveDueAt = addDays(now, slaDays);
  let effectiveSlaDays = slaDays;

  if (hasLiveSupabaseConfig()) {
    try {
      const supabase = createAdminSupabaseClient();
      const { data: policy } = await supabase
        .from('escalation_policies')
        .select('sla_days')
        .eq('category_id', category.id)
        .eq('level', 1)
        .maybeSingle();

      const dbSlaDays = (policy as { sla_days?: number } | null)?.sla_days;
      if (typeof dbSlaDays === 'number' && dbSlaDays > 0) {
        effectiveSlaDays = dbSlaDays;
        effectiveDueAt = addDays(now, dbSlaDays);
      }
    } catch {
      // Fall back to default Level 1 SLA
    }
  }

  const store = getPrototypeStore();
  store.seq += 1;
  const grievanceId = randomUUID();
  const code = `GS-${now.getUTCFullYear()}-${String(store.seq).padStart(6, '0')}`;
  const title = input.description.trim().slice(0, 80);
  const citizenId = input.citizen_id ?? '00000000-0000-4000-8000-000000000001';

  const initialEvents: PublicTimelineEvent[] = [
    {
      id: `evt-${code}-1`,
      type: 'created',
      from_level: null,
      to_level: 1,
      note: 'Complaint recorded',
      created_at: now.toISOString(),
    },
    {
      id: `evt-${code}-2`,
      type: 'routed',
      from_level: null,
      to_level: 1,
      note: routing.reasoning,
      created_at: now.toISOString(),
    },
    {
      id: `evt-${code}-3`,
      type: 'assigned',
      from_level: null,
      to_level: 1,
      note: `Assigned to ${officerDesignation}`,
      created_at: now.toISOString(),
    },
  ];

  if (input.before_media_ids && input.before_media_ids.length > 0) {
    attachMediaToGrievance({
      mediaIds: input.before_media_ids,
      grievanceId,
      uploadedBy: citizenId,
      expectedKind: 'before',
    });
  }

  store.grievances.set(code, {
    id: grievanceId,
    public_code: code,
    citizen_id: citizenId,
    citizen_email: input.citizen_email ?? null,
    citizen_phone: input.citizen_phone ?? null,
    category_id: category.id,
    jurisdiction_id: input.village_jurisdiction_id,
    title,
    description: input.description,
    language: input.language,
    status: 'open',
    current_level: 1,
    current_officer_id: routing.assigned_officer_id,
    officer_designation: officerDesignation,
    level_entered_at: now,
    due_at: effectiveDueAt,
    sla_paused_at: null,
    resolved_at: null,
    citizen_confirmed_at: null,
    public_disclosed_at: null,
    created_at: now,
    consent_public_identity: input.consent_public_identity,
    supporter_count: 1,
    supporter_phone_hashes: new Set(),
    moderation_status: 'clean',
    flagged_reason: null,
    flagged_by: null,
    flagged_at: null,
    moderated_by: null,
    moderated_at: null,
    events: initialEvents,
  });

  // Mirror immediately into officer/admin workspace store
  const staffStore = getStaffWorkspaceStore();
  staffStore.grievances.set(grievanceId, {
    id: grievanceId,
    public_code: code,
    citizen_id: citizenId,
    category_id: category.id,
    department_id: category.department_id,
    jurisdiction_id: input.village_jurisdiction_id,
    title,
    description: input.description,
    language: input.language,
    status: 'open',
    current_level: 1,
    current_officer_id: routing.assigned_officer_id,
    level_entered_at: now,
    due_at: effectiveDueAt,
    sla_paused_at: null,
    resolved_at: null,
    created_at: now,
    events: initialEvents.map((e) => ({
      id: e.id,
      grievance_id: grievanceId,
      type: e.type,
      actor_id: citizenId,
      from_level: e.from_level,
      to_level: e.to_level,
      note: e.note,
      attachment_urls: [],
      created_at: e.created_at,
    })),
  });

  return {
    id: grievanceId,
    public_code: code,
    category_id: category.id,
    category_name_en: category.name_en,
    category_name_te: category.name_te,
    category_name_hi: category.name_hi,
    officer_designation: officerDesignation,
    deadline_iso: effectiveDueAt.toISOString(),
    sla_days: effectiveSlaDays,
  };
}

function findStaffRecordByCode(publicCode: string) {
  const staffStore = getStaffWorkspaceStore();
  for (const s of Array.from(staffStore.grievances.values())) {
    if (s.public_code === publicCode) return s;
  }
  return null;
}

function syncPrototypeWithStaff(local: StoredPrototypeGrievance): void {
  const staffRec = findStaffRecordByCode(local.public_code);
  if (!staffRec) return;
  local.id = staffRec.id;
  local.status = staffRec.status;
  local.current_level = staffRec.current_level;
  local.current_officer_id = staffRec.current_officer_id;
  if (staffRec.current_officer_id) {
    const off = FICTIONAL_OFFICERS.find((o) => o.id === staffRec.current_officer_id);
    if (off) local.officer_designation = off.designation;
  }
  local.level_entered_at = staffRec.level_entered_at;
  local.due_at = staffRec.due_at;
  local.sla_paused_at = staffRec.sla_paused_at;
  local.resolved_at = staffRec.resolved_at;
  if (staffRec.events.length > local.events.length) {
    local.events = staffRec.events.map((e) => ({
      id: e.id,
      type: e.type,
      from_level: e.from_level,
      to_level: e.to_level,
      note: e.note,
      created_at: e.created_at,
    }));
  }
}

export async function buildGrievanceViewFromStored(
  local: StoredPrototypeGrievance,
  viewer: SessionUser | null = null,
  now = new Date(),
): Promise<PublicGrievanceView> {
  syncPrototypeWithStaff(local);

  const category =
    FICTIONAL_CATEGORIES.find((c) => c.id === local.category_id) ?? FICTIONAL_CATEGORIES[0]!;
  const { mandalName, districtName } = resolveMandalAndDistrict(local.jurisdiction_id);
  const diff = differenceInDays(local.due_at, now);
  const daysLeft = Math.max(0, diff);
  const daysOverdue = Math.max(0, differenceInDays(now, local.due_at));

  const isOwner = Boolean(viewer && viewer.id === local.citizen_id);
  const canReadPhotos = canUserReadGrievanceMedia(
    viewer,
    {
      citizenId: local.citizen_id,
      categoryId: local.category_id,
      jurisdictionId: local.jurisdiction_id,
      currentLevel: local.current_level,
      currentOfficerId: local.current_officer_id,
      consentPublicIdentity: local.consent_public_identity,
    },
    { allowPublicIfConsented: true },
  );

  const beforePhotos: PublicMediaPhotoItem[] = [];
  const afterPhotos: PublicMediaPhotoItem[] = [];

  if (canReadPhotos) {
    const mediaList = listMediaForGrievance(local.id);
    for (const m of mediaList) {
      if (m.kind !== 'before' && m.kind !== 'after') continue;
      const signedUrl = await generateSignedUrlForStoredMedia(m);
      const item: PublicMediaPhotoItem = {
        id: m.id,
        kind: m.kind,
        signedUrl,
        mimeType: m.mimeType,
        createdAt: m.createdAt,
      };
      if (m.kind === 'before') beforePhotos.push(item);
      else afterPhotos.push(item);
    }
  }

  const isResolvedLike =
    local.status === 'resolved' ||
    local.status === 'resolved_payment_pending' ||
    local.status === 'closed';
  const costStore = getGlobalCostStore();
  const costSummary = isResolvedLike ? (costStore.summaries.get(local.id) ?? null) : null;
  const costEntries =
    isResolvedLike && (isOwner || viewer?.role === 'officer' || viewer?.role === 'dept_admin' || viewer?.role === 'super_admin')
      ? [...(costStore.entries.get(local.id) ?? [])]
      : [];

  const withinVerifyWindow =
    local.resolved_at !== null
      ? differenceInDays(now, local.resolved_at) <= REOPEN_WINDOW_DAYS
      : true;
  const canVerify =
    isOwner &&
    (local.status === 'resolved' || local.status === 'resolved_payment_pending') &&
    withinVerifyWindow;

  return {
    id: local.id,
    public_code: local.public_code,
    category_id: category.id,
    category_name_en: category.name_en,
    category_name_te: category.name_te,
    category_name_hi: category.name_hi,
    mandal_name: mandalName,
    district_name: districtName,
    title: local.title,
    status: local.status,
    current_level: local.current_level,
    officer_designation: local.officer_designation,
    level_entered_at: local.level_entered_at.toISOString(),
    due_at: local.due_at.toISOString(),
    days_left: daysLeft,
    days_overdue: daysOverdue,
    resolved_at: local.resolved_at ? local.resolved_at.toISOString() : null,
    citizen_confirmed_at: local.citizen_confirmed_at
      ? local.citizen_confirmed_at.toISOString()
      : null,
    consent_public_identity: local.consent_public_identity,
    can_verify: canVerify,
    before_photos: beforePhotos,
    after_photos: afterPhotos,
    cost_summary: costSummary,
    cost_entries: costEntries,
    created_at: local.created_at.toISOString(),
    events: local.events,
  };
}

export async function getPublicGrievanceByCode(
  rawCode: string,
  viewer: SessionUser | null = null,
): Promise<PublicGrievanceView | null> {
  const code = rawCode.trim().toUpperCase();
  if (!code) return null;

  const store = getPrototypeStore();
  const local = store.grievances.get(code);
  const now = new Date();

  if (local) {
    return buildGrievanceViewFromStored(local, viewer, now);
  }

  if (hasLiveSupabaseConfig()) {
    const supabase = createAdminSupabaseClient();
    const { data } = await supabase
      .from('public_grievances')
      .select('*')
      .eq('public_code', code)
      .maybeSingle();

    if (!data) return null;

    const row = data as {
      id: string;
      public_code: string;
      category_id: string;
      category_name_en: string;
      category_name_te: string;
      category_name_hi: string;
      mandal_name: string | null;
      district_name: string | null;
      title: string;
      status: PublicGrievanceView['status'];
      current_level: number;
      level_entered_at: string;
      due_at: string;
      created_at: string;
      consent_public_identity?: boolean;
      cost_estimated?: number | null;
      cost_sanctioned?: number | null;
      cost_spent?: number | null;
      cost_pending?: number | null;
    };

    const { data: eventsData } = await supabase
      .from('grievance_events')
      .select('id, type, from_level, to_level, note, created_at')
      .eq('grievance_id', row.id)
      .order('created_at', { ascending: true });

    const dueAt = new Date(row.due_at);
    const hasCosts = row.cost_estimated !== null && row.cost_estimated !== undefined;
    return {
      id: row.id,
      public_code: row.public_code,
      category_id: row.category_id,
      category_name_en: row.category_name_en,
      category_name_te: row.category_name_te,
      category_name_hi: row.category_name_hi,
      mandal_name: row.mandal_name ?? 'Unknown Mandal',
      district_name: row.district_name ?? 'Unknown District',
      title: row.title,
      status: row.status,
      current_level: row.current_level,
      officer_designation: `Level ${row.current_level} Officer`,
      level_entered_at: row.level_entered_at,
      due_at: row.due_at,
      days_left: Math.max(0, differenceInDays(dueAt, now)),
      days_overdue: Math.max(0, differenceInDays(now, dueAt)),
      resolved_at: null,
      citizen_confirmed_at: null,
      consent_public_identity: Boolean(row.consent_public_identity),
      can_verify: false,
      before_photos: [],
      after_photos: [],
      cost_summary: hasCosts
        ? {
            grievance_id: row.id,
            estimated: Number(row.cost_estimated ?? 0),
            sanctioned: Number(row.cost_sanctioned ?? 0),
            spent: Number(row.cost_spent ?? 0),
            pending: Number(row.cost_pending ?? 0),
            explanation: null,
            closed_pending_reason: null,
            updated_at: row.created_at,
          }
        : null,
      cost_entries: [],
      created_at: row.created_at,
      events: (eventsData ?? []) as PublicTimelineEvent[],
    };
  }

  return null;
}

export function getGrievanceAccessContextById(grievanceId: string): GrievanceAccessContext | null {
  const store = getPrototypeStore();
  for (const g of Array.from(store.grievances.values())) {
    syncPrototypeWithStaff(g);
    if (g.id === grievanceId) {
      return {
        citizenId: g.citizen_id,
        categoryId: g.category_id,
        jurisdictionId: g.jurisdiction_id,
        currentLevel: g.current_level,
        currentOfficerId: g.current_officer_id,
        consentPublicIdentity: g.consent_public_identity,
      };
    }
  }
  const staffMatch = getStaffWorkspaceStore().grievances.get(grievanceId);
  if (staffMatch) {
    return {
      citizenId: staffMatch.citizen_id ?? '00000000-0000-4000-8000-000000000001',
      categoryId: staffMatch.category_id,
      jurisdictionId: staffMatch.jurisdiction_id,
      currentLevel: staffMatch.current_level,
      currentOfficerId: staffMatch.current_officer_id,
      consentPublicIdentity: false,
    };
  }
  return null;
}

export async function listCitizenOwnGrievances(
  citizen: SessionUser,
): Promise<PublicGrievanceView[]> {
  const store = getPrototypeStore();
  const matches: StoredPrototypeGrievance[] = [];

  for (const g of Array.from(store.grievances.values())) {
    if (g.citizen_id === citizen.id) {
      matches.push(g);
    }
  }

  matches.sort((a, b) => b.created_at.getTime() - a.created_at.getTime());
  return Promise.all(matches.map((g) => buildGrievanceViewFromStored(g, citizen)));
}

export async function verifyCitizenGrievanceResolution(params: {
  publicCode: string;
  citizen: SessionUser;
  decision: 'confirm' | 'reopen';
  reason?: string;
  reopenMediaId?: string | null;
  now?: Date;
}): Promise<PublicGrievanceView> {
  const code = params.publicCode.trim().toUpperCase();
  const store = getPrototypeStore();
  const local = store.grievances.get(code);
  if (!local) {
    throw new Error('Grievance not found');
  }

  syncPrototypeWithStaff(local);

  if (local.citizen_id !== params.citizen.id) {
    throw new Error('Forbidden: only the citizen who filed this grievance can verify it.');
  }

  if (local.status !== 'resolved' && local.status !== 'resolved_payment_pending') {
    throw new Error('Only resolved grievances can be confirmed or reopened.');
  }

  const now = params.now ?? new Date();
  if (local.resolved_at && differenceInDays(now, local.resolved_at) > REOPEN_WINDOW_DAYS) {
    throw new Error(`Verification window (${REOPEN_WINDOW_DAYS} days) has expired.`);
  }

  const staffStore = getStaffWorkspaceStore();
  const staffRec = staffStore.grievances.get(local.id);

  if (params.decision === 'confirm') {
    const costSummary = getGlobalCostStore().summaries.get(local.id) ?? null;
    const hasPendingBalance = (costSummary?.pending ?? 0) > 0;
    local.citizen_confirmed_at = now;
    if (!hasPendingBalance) {
      local.status = 'closed';
      if (staffRec) staffRec.status = 'closed';
    }
    const evt: PublicTimelineEvent = {
      id: `evt-${code}-confirm-${Date.now()}`,
      type: 'status_change',
      from_level: local.current_level,
      to_level: local.current_level,
      note: hasPendingBalance
        ? 'Citizen confirmed physical work resolved (awaiting pending payment clearance).'
        : 'Citizen confirmed resolution and closed grievance.',
      created_at: now.toISOString(),
    };
    local.events.push(evt);
    if (staffRec) {
      staffRec.events.push({
        ...evt,
        grievance_id: staffRec.id,
        actor_id: params.citizen.id,
        attachment_urls: [],
      });
    }
  } else {
    const reason = params.reason?.trim() ?? '';
    if (reason.length < 3) {
      throw new Error('Please explain why the work is not fixed before reopening.');
    }

    if (params.reopenMediaId) {
      attachMediaToGrievance({
        mediaIds: [params.reopenMediaId],
        grievanceId: local.id,
        uploadedBy: params.citizen.id,
        expectedKind: 'before',
      });
    }

    const slaDays =
      staffStore.slaPolicies.get(`${local.category_id}:${local.current_level}`) ??
      DEFAULT_LEVEL1_SLA_DAYS;
    const nextDueAt = addDays(now, slaDays);

    local.status = 'open';
    local.resolved_at = null;
    local.citizen_confirmed_at = null;
    local.sla_paused_at = null;
    local.level_entered_at = now;
    local.due_at = nextDueAt;

    if (staffRec) {
      staffRec.status = 'open';
      staffRec.resolved_at = null;
      staffRec.sla_paused_at = null;
      staffRec.level_entered_at = now;
      staffRec.due_at = nextDueAt;
    }

    const evt: PublicTimelineEvent = {
      id: `evt-${code}-reopen-${Date.now()}`,
      type: 'reopened',
      from_level: local.current_level,
      to_level: local.current_level,
      note: `Citizen reopened within ${REOPEN_WINDOW_DAYS} days: ${reason}`,
      created_at: now.toISOString(),
    };
    local.events.push(evt);
    if (staffRec) {
      staffRec.events.push({
        ...evt,
        grievance_id: staffRec.id,
        actor_id: params.citizen.id,
        attachment_urls: params.reopenMediaId
          ? [`/api/media/signed/${params.reopenMediaId}`]
          : [],
      });
    }

    const officer = FICTIONAL_OFFICERS.find((o) => o.id === local.current_officer_id);
    if (officer) {
      await dispatchNotification({
        kind: 'officer_assigned',
        recipientId: officer.id,
        recipientRole: 'officer',
        recipientEmail: officer.email,
        grievanceId: local.id,
        publicCode: local.public_code,
        officerDesignation: officer.designation,
        level: local.current_level,
        note: `Citizen reopened complaint: ${reason}`,
      });
    }
  }

  return buildGrievanceViewFromStored(local, params.citizen, now);
}

export function notifyCitizenGrievanceResolved(publicCode: string, note: string): Promise<void> {
  const store = getPrototypeStore();
  const local = store.grievances.get(publicCode.trim().toUpperCase());
  if (!local) return Promise.resolve();
  syncPrototypeWithStaff(local);

  return dispatchNotification({
    kind: 'citizen_resolved',
    recipientId: local.citizen_id,
    recipientRole: 'citizen',
    recipientEmail: local.citizen_email,
    recipientPhone: local.citizen_phone,
    grievanceId: local.id,
    publicCode: local.public_code,
    officerDesignation: local.officer_designation,
    level: local.current_level,
    note,
  }).then(() => undefined);
}

export async function listPublicPendingTooLong(): Promise<PendingDisclosureItem[]> {
  const now = new Date();

  if (hasLiveSupabaseConfig()) {
    const supabase = createAdminSupabaseClient();
    const { data } = await supabase
      .from('public_grievances')
      .select(
        'public_code, category_name_en, category_name_te, category_name_hi, mandal_name, district_name, current_level, due_at, public_disclosed_at, is_pending_too_long',
      )
      .eq('is_pending_too_long', true)
      .order('due_at', { ascending: true });

    if (data && data.length > 0) {
      return data.map((row) => {
        const r = row as {
          public_code: string;
          category_name_en: string;
          category_name_te: string;
          category_name_hi: string;
          mandal_name: string | null;
          district_name: string | null;
          current_level: number;
          due_at: string;
          public_disclosed_at: string | null;
        };
        return {
          public_code: r.public_code,
          category_name_en: r.category_name_en,
          category_name_te: r.category_name_te,
          category_name_hi: r.category_name_hi,
          mandal_name: r.mandal_name ?? 'Unknown Mandal',
          district_name: r.district_name ?? 'Unknown District',
          current_level: r.current_level,
          days_overdue: Math.max(1, differenceInDays(now, new Date(r.due_at))),
          public_disclosed_at: r.public_disclosed_at ?? r.due_at,
        };
      });
    }
  }

  const store = getPrototypeStore();
  const items: PendingDisclosureItem[] = [];

  for (const g of Array.from(store.grievances.values())) {
    if (isExcludedByModeration(g.moderation_status)) continue;

    const isOverdue =
      g.status === 'public_disclosure' ||
      (g.current_level === 6 &&
        g.status !== 'resolved' &&
        g.status !== 'resolved_payment_pending' &&
        g.status !== 'closed' &&
        g.due_at < now);

    if (!isOverdue) continue;

    const category =
      FICTIONAL_CATEGORIES.find((c) => c.id === g.category_id) ?? FICTIONAL_CATEGORIES[0]!;
    const { mandalName, districtName } = resolveMandalAndDistrict(g.jurisdiction_id);

    items.push({
      public_code: g.public_code,
      category_name_en: category.name_en,
      category_name_te: category.name_te,
      category_name_hi: category.name_hi,
      mandal_name: mandalName,
      district_name: districtName,
      current_level: g.current_level,
      days_overdue: Math.max(1, differenceInDays(now, g.due_at)),
      public_disclosed_at: (g.public_disclosed_at ?? g.due_at).toISOString(),
    });
  }

  return items;
}

export function checkDuplicateCitizenGrievances(params: {
  villageId: string;
  categoryId: string;
  description: string;
}): DuplicateMatch[] {
  const store = getPrototypeStore();
  return findDuplicateComplaints(
    params,
    Array.from(store.grievances.values()).filter((g) => !isExcludedByModeration(g.moderation_status)),
  );
}

export function supportExistingCitizenGrievance(params: {
  publicCode: string;
  supporterPhone: string;
}): {
  public_code: string;
  supporter_count: number;
  already_supported: boolean;
} {
  const code = params.publicCode.trim().toUpperCase();
  const store = getPrototypeStore();
  const g = store.grievances.get(code);
  if (!g) {
    throw new Error('Grievance not found');
  }

  const phoneHash = hashPhoneIdentifier(params.supporterPhone);
  if (g.supporter_phone_hashes.has(phoneHash)) {
    return {
      public_code: g.public_code,
      supporter_count: g.supporter_count,
      already_supported: true,
    };
  }

  g.supporter_phone_hashes.add(phoneHash);
  g.supporter_count += 1;
  g.events.push({
    id: `evt-${code}-sup-${g.supporter_count}`,
    type: 'comment',
    from_level: g.current_level,
    to_level: g.current_level,
    note: `Another citizen supported this existing complaint (total supporters: ${g.supporter_count}).`,
    created_at: new Date().toISOString(),
  });

  return {
    public_code: g.public_code,
    supporter_count: g.supporter_count,
    already_supported: false,
  };
}

export function flagCitizenGrievance(params: {
  publicCode: string;
  actorId: string;
  reason: string;
}): ModeratedGrievanceEntry {
  const code = params.publicCode.trim().toUpperCase();
  const store = getPrototypeStore();
  const g = store.grievances.get(code);
  if (!g) {
    throw new Error('Grievance not found');
  }

  flagComplaintForModeration(g, { actorId: params.actorId, reason: params.reason });
  g.events.push({
    id: `evt-${code}-flag-${Date.now()}`,
    type: 'status_change',
    from_level: g.current_level,
    to_level: g.current_level,
    note: `Flagged for admin moderation: ${params.reason}`,
    created_at: new Date().toISOString(),
  });

  return {
    public_code: g.public_code,
    title: g.title,
    category_id: g.category_id,
    jurisdiction_id: g.jurisdiction_id,
    moderation_status: g.moderation_status,
    flagged_reason: g.flagged_reason,
    flagged_by: g.flagged_by,
    flagged_at: g.flagged_at,
    moderated_by: g.moderated_by,
    moderated_at: g.moderated_at,
  };
}

export function listModerationQueue(): ModeratedGrievanceEntry[] {
  const store = getPrototypeStore();
  const queue: ModeratedGrievanceEntry[] = [];
  for (const g of Array.from(store.grievances.values())) {
    if (g.moderation_status === 'flagged' || g.moderation_status === 'confirmed_abuse') {
      queue.push({
        public_code: g.public_code,
        title: g.title,
        category_id: g.category_id,
        jurisdiction_id: g.jurisdiction_id,
        moderation_status: g.moderation_status,
        flagged_reason: g.flagged_reason,
        flagged_by: g.flagged_by,
        flagged_at: g.flagged_at,
        moderated_by: g.moderated_by,
        moderated_at: g.moderated_at,
      });
    }
  }
  return queue;
}

export function moderateGrievanceItem(
  publicCode: string,
  actor: StaffActor,
  decision: { decision: 'clear' | 'confirm_abuse'; note: string },
): ModeratedGrievanceEntry {
  const code = publicCode.trim().toUpperCase();
  const store = getPrototypeStore();
  const g = store.grievances.get(code);
  if (!g) {
    throw new Error('Grievance not found');
  }

  resolveModerationReview(g, actor, decision);
  g.events.push({
    id: `evt-${code}-mod-${Date.now()}`,
    type: 'status_change',
    from_level: g.current_level,
    to_level: g.current_level,
    note: `Moderation decision (${decision.decision}): ${decision.note}`,
    created_at: new Date().toISOString(),
  });

  return {
    public_code: g.public_code,
    title: g.title,
    category_id: g.category_id,
    jurisdiction_id: g.jurisdiction_id,
    moderation_status: g.moderation_status,
    flagged_reason: g.flagged_reason,
    flagged_by: g.flagged_by,
    flagged_at: g.flagged_at,
    moderated_by: g.moderated_by,
    moderated_at: g.moderated_at,
  };
}
