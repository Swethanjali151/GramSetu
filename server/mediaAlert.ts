import { differenceInDays, format, startOfDay } from 'date-fns';
import { z } from 'zod';
import { isExcludedByModeration, type ModerationStatus } from '@/server/moderation';
import { createResendEmailProvider, type EmailProvider } from '@/server/notifications';

export const MEDIA_ALERT_TEMPLATE_VERSION = 'factual-v1';

export interface EscalationHistoryEntry {
  fromLevel: number;
  toLevel: number;
  date: Date;
}

export interface MediaPressNoteInput {
  publicCode: string;
  categoryName: string;
  mandalName: string;
  districtName: string;
  filedAt: Date;
  daysPending: number;
  escalationHistory: EscalationHistoryEntry[];
  trackingUrl: string;
  consentPublicIdentity: boolean;
  citizenName?: string | null;
}

export interface MediaContactRecord {
  id: string;
  name: string;
  email: string;
  opted_in: boolean;
}

export interface MediaAlertRecord {
  id: string;
  grievance_id: string;
  public_code: string;
  status: 'draft' | 'approved' | 'sent' | 'rate_limited';
  sent_at: string;
  approved_by: string | null;
  approved_at: string | null;
  recipients_count: number;
  payload: {
    template_version: string;
    public_code: string;
    category_name: string;
    mandal_name: string;
    district_name: string;
    date_filed: string;
    days_pending: number;
    escalation_history: Array<{ from_level: number; to_level: number; date: string }>;
    tracking_url: string;
    press_note_text: string;
    recipient_ids: string[];
  };
}

export interface MediaAlertTriggerInput {
  grievanceId: string;
  publicCode: string;
  status: 'open' | 'in_progress' | 'need_info' | 'resolved' | 'closed' | 'public_disclosure';
  moderationStatus?: ModerationStatus;
  currentLevel: number;
  categoryName: string;
  mandalName: string;
  districtName: string;
  filedAt: Date;
  escalationHistory: EscalationHistoryEntry[];
  consentPublicIdentity: boolean;
  citizenName?: string | null;
}

export interface MediaAlertStore {
  findByGrievanceId(grievanceId: string): Promise<MediaAlertRecord | null>;
  findById(alertId: string): Promise<MediaAlertRecord | null>;
  listAll(): Promise<MediaAlertRecord[]>;
  listOptedInContacts(): Promise<MediaContactRecord[]>;
  countSentOnUtcDay(now: Date): Promise<number>;
  saveAlert(alert: MediaAlertRecord): Promise<void>;
  updateAlert(alertId: string, patch: Partial<MediaAlertRecord>): Promise<MediaAlertRecord>;
}

export class MediaAlertError extends Error {
  constructor(
    public readonly code:
      | 'NOT_PUBLIC_DISCLOSURE'
      | 'NOT_FOUND'
      | 'RATE_LIMITED'
      | 'MODERATION_EXCLUDED',
    message: string,
  ) {
    super(message);
    this.name = 'MediaAlertError';
  }
}

export const mediaTriggerSchema = z.object({
  grievanceId: z.string().min(1),
  publicCode: z.string().min(1),
  status: z.enum(['open', 'in_progress', 'need_info', 'resolved', 'closed', 'public_disclosure']),
  moderationStatus: z.enum(['clean', 'flagged', 'confirmed_abuse', 'cleared']).default('clean'),
  currentLevel: z.number().int().min(1).max(6),
  categoryName: z.string().min(1),
  mandalName: z.string().min(1),
  districtName: z.string().min(1),
  filedAt: z.date(),
  escalationHistory: z.array(
    z.object({
      fromLevel: z.number().int().min(1).max(6),
      toLevel: z.number().int().min(1).max(6),
      date: z.date(),
    }),
  ),
  consentPublicIdentity: z.boolean(),
  citizenName: z.string().optional().nullable(),
});

/**
 * Fixed factual template (no LLM, no adjectives, no blame, no unverified claims).
 * Strips all citizen identity unless consentPublicIdentity is explicitly true.
 */
export function buildFactualMediaPressNote(input: MediaPressNoteInput): string {
  const filedDate = format(input.filedAt, 'yyyy-MM-dd');
  const historyLines =
    input.escalationHistory.length > 0
      ? input.escalationHistory.map(
          (entry) =>
            `- Level ${entry.fromLevel} to Level ${entry.toLevel}: ${format(entry.date, 'yyyy-MM-dd')}`,
        )
      : ['- No prior escalation steps recorded'];

  const identityLine =
    input.consentPublicIdentity && input.citizenName && input.citizenName.trim().length > 0
      ? `Reporter Identity: ${input.citizenName.trim()}`
      : 'Reporter Identity: Citizen identity withheld (privacy protected)';

  return [
    `PUBLIC GRIEVANCE STATUS RECORD — ${input.publicCode}`,
    `Category: ${input.categoryName}`,
    `Jurisdiction: ${input.mandalName}, ${input.districtName}`,
    `Date Filed: ${filedDate}`,
    `Days Pending: ${Math.max(0, input.daysPending)}`,
    'Escalation History:',
    ...historyLines,
    identityLine,
    `Public Tracking Link: ${input.trackingUrl}`,
  ].join('\n');
}

export function requiresMediaHumanApproval(): boolean {
  return process.env.MEDIA_ALERT_REQUIRES_APPROVAL !== 'false';
}

export function getDailyMediaAlertLimit(): number {
  const parsed = Number(process.env.MEDIA_ALERT_DAILY_LIMIT ?? '10');
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 10;
}

export function createInMemoryMediaAlertStore(
  initialContacts: MediaContactRecord[] = [
    {
      id: 'media-1',
      name: 'Gramin Sandesh Desk (Fictional)',
      email: 'desk.sandesh@example.test',
      opted_in: true,
    },
    {
      id: 'media-2',
      name: 'Deccan Rural Dispatch (Fictional)',
      email: 'rural.dispatch@example.test',
      opted_in: true,
    },
    {
      id: 'media-3',
      name: 'Opted-Out Outlet (Fictional)',
      email: 'opted.out@example.test',
      opted_in: false,
    },
  ],
): MediaAlertStore {
  const alerts = new Map<string, MediaAlertRecord>();
  const contacts = [...initialContacts];

  return {
    async findByGrievanceId(grievanceId) {
      for (const alert of alerts.values()) {
        if (alert.grievance_id === grievanceId) return { ...alert };
      }
      return null;
    },
    async findById(alertId) {
      const found = alerts.get(alertId);
      return found ? { ...found } : null;
    },
    async listAll() {
      return Array.from(alerts.values()).map((a) => ({ ...a }));
    },
    async listOptedInContacts() {
      return contacts.filter((c) => c.opted_in);
    },
    async countSentOnUtcDay(now) {
      const dayStart = startOfDay(now).getTime();
      let count = 0;
      for (const alert of alerts.values()) {
        if (alert.status === 'sent' && new Date(alert.sent_at).getTime() >= dayStart) {
          count += 1;
        }
      }
      return count;
    },
    async saveAlert(alert) {
      alerts.set(alert.id, { ...alert });
    },
    async updateAlert(alertId, patch) {
      const existing = alerts.get(alertId);
      if (!existing) throw new MediaAlertError('NOT_FOUND', 'Media alert not found');
      const next = { ...existing, ...patch };
      alerts.set(alertId, next);
      return { ...next };
    },
  };
}

export function getGlobalMediaAlertStore(): MediaAlertStore {
  const globalObj = globalThis as typeof globalThis & {
    __gramsetuMediaAlertStore?: MediaAlertStore;
  };
  if (!globalObj.__gramsetuMediaAlertStore) {
    globalObj.__gramsetuMediaAlertStore = createInMemoryMediaAlertStore();
  }
  return globalObj.__gramsetuMediaAlertStore;
}

export interface MediaAlertOptions {
  store?: MediaAlertStore;
  emailProvider?: EmailProvider;
  appUrl?: string;
  requiresApproval?: boolean;
  autoApproveInDemo?: boolean;
  dailyLimit?: number;
  now?: Date;
}

/**
 * Generates (and optionally auto-approves & sends in demo mode) a factual media alert
 * strictly when a grievance reaches `public_disclosure`.
 * Enforces de-duplication per grievance, opted-in filtering, and daily rate limits.
 */
export async function processPublicDisclosureMediaAlert(
  rawInput: MediaAlertTriggerInput,
  options: MediaAlertOptions = {},
): Promise<{
  outcome: 'draft_created' | 'sent' | 'duplicate_skipped' | 'rate_limited';
  alert: MediaAlertRecord;
}> {
  const input = mediaTriggerSchema.parse(rawInput);

  if (isExcludedByModeration(input.moderationStatus)) {
    throw new MediaAlertError(
      'MODERATION_EXCLUDED',
      `Grievance ${input.publicCode} is '${input.moderationStatus}' and excluded from media alerts until cleared by an admin.`,
    );
  }

  if (input.status !== 'public_disclosure' || input.currentLevel < 6) {
    throw new MediaAlertError(
      'NOT_PUBLIC_DISCLOSURE',
      'Media alerts can only be generated after a grievance reaches public_disclosure.',
    );
  }

  const store = options.store ?? getGlobalMediaAlertStore();
  const existing = await store.findByGrievanceId(input.grievanceId);
  if (existing) {
    return { outcome: 'duplicate_skipped', alert: existing };
  }

  const now = options.now ?? new Date();
  const appUrl =
    options.appUrl ?? process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  const trackingUrl = `${appUrl.replace(/\/$/, '')}/track?code=${encodeURIComponent(input.publicCode)}`;
  const daysPending = Math.max(0, differenceInDays(now, input.filedAt));

  const pressNoteText = buildFactualMediaPressNote({
    publicCode: input.publicCode,
    categoryName: input.categoryName,
    mandalName: input.mandalName,
    districtName: input.districtName,
    filedAt: input.filedAt,
    daysPending,
    escalationHistory: input.escalationHistory,
    trackingUrl,
    consentPublicIdentity: input.consentPublicIdentity,
    citizenName: input.citizenName,
  });

  const alert: MediaAlertRecord = {
    id: `media-alert-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
    grievance_id: input.grievanceId,
    public_code: input.publicCode,
    status: 'draft',
    sent_at: now.toISOString(),
    approved_by: null,
    approved_at: null,
    recipients_count: 0,
    payload: {
      template_version: MEDIA_ALERT_TEMPLATE_VERSION,
      public_code: input.publicCode,
      category_name: input.categoryName,
      mandal_name: input.mandalName,
      district_name: input.districtName,
      date_filed: format(input.filedAt, 'yyyy-MM-dd'),
      days_pending: daysPending,
      escalation_history: input.escalationHistory.map((e) => ({
        from_level: e.fromLevel,
        to_level: e.toLevel,
        date: format(e.date, 'yyyy-MM-dd'),
      })),
      tracking_url: trackingUrl,
      press_note_text: pressNoteText,
      recipient_ids: [],
    },
  };

  await store.saveAlert(alert);

  const requiresApproval = options.requiresApproval ?? requiresMediaHumanApproval();
  const isDemoAutoApprove =
    options.autoApproveInDemo ??
    (process.env.NODE_ENV !== 'production' && process.env.ENABLE_DEMO_MODE === 'true');

  if (requiresApproval && !isDemoAutoApprove) {
    return { outcome: 'draft_created', alert };
  }

  const sendResult = await approveAndSendMediaAlert(store, alert.id, 'demo-auto-approver', {
    emailProvider: options.emailProvider,
    dailyLimit: options.dailyLimit,
    now,
  });

  return sendResult;
}

/**
 * Approves a pending media alert draft and dispatches it strictly to opted-in contacts,
 * respecting the daily rate limit.
 */
export async function approveAndSendMediaAlert(
  store: MediaAlertStore,
  alertId: string,
  approvedBy: string,
  options: {
    emailProvider?: EmailProvider;
    dailyLimit?: number;
    moderationStatus?: ModerationStatus;
    now?: Date;
  } = {},
): Promise<{
  outcome: 'sent' | 'rate_limited' | 'duplicate_skipped';
  alert: MediaAlertRecord;
}> {
  const now = options.now ?? new Date();
  if (isExcludedByModeration(options.moderationStatus)) {
    throw new MediaAlertError(
      'MODERATION_EXCLUDED',
      `Media alert ${alertId} cannot be dispatched while moderation status is '${options.moderationStatus}'.`,
    );
  }
  const alert = await store.findById(alertId);
  if (!alert) {
    throw new MediaAlertError('NOT_FOUND', 'Media alert draft not found');
  }

  if (alert.status === 'sent') {
    return { outcome: 'duplicate_skipped', alert };
  }

  const dailyLimit = options.dailyLimit ?? getDailyMediaAlertLimit();
  const sentToday = await store.countSentOnUtcDay(now);
  if (sentToday >= dailyLimit) {
    const rateLimited = await store.updateAlert(alert.id, {
      status: 'rate_limited',
    });
    return { outcome: 'rate_limited', alert: rateLimited };
  }

  const optedInContacts = await store.listOptedInContacts();
  const emailProvider = options.emailProvider ?? createResendEmailProvider();
  const subject = `Public Grievance Status Record: ${alert.public_code}`;

  for (const contact of optedInContacts) {
    await emailProvider.sendEmail({
      to: contact.email,
      subject,
      text: alert.payload.press_note_text,
    });
  }

  const updated = await store.updateAlert(alert.id, {
    status: 'sent',
    sent_at: now.toISOString(),
    approved_by: approvedBy,
    approved_at: now.toISOString(),
    recipients_count: optedInContacts.length,
    payload: {
      ...alert.payload,
      recipient_ids: optedInContacts.map((c) => c.id),
    },
  });

  return { outcome: 'sent', alert: updated };
}
