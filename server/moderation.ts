import { z } from 'zod';
import { assertAdminRole, type StaffActor } from '@/server/staff-auth';

export type ModerationStatus = 'clean' | 'flagged' | 'confirmed_abuse' | 'cleared';

export const flagGrievanceSchema = z.object({
  reason: z.string().trim().min(5, 'Please provide a clear reason for flagging').max(500),
});

export const moderateDecisionSchema = z.object({
  decision: z.enum(['clear', 'confirm_abuse']),
  note: z.string().trim().min(3).max(500),
});

export interface ModeratedGrievanceEntry {
  public_code: string;
  title: string;
  category_id: string;
  jurisdiction_id: string;
  moderation_status: ModerationStatus;
  flagged_reason: string | null;
  flagged_by: string | null;
  flagged_at: string | null;
  moderated_by: string | null;
  moderated_at: string | null;
}

export function isExcludedByModeration(status: ModerationStatus | undefined): boolean {
  return status === 'flagged' || status === 'confirmed_abuse';
}

export function flagComplaintForModeration(
  entry: ModeratedGrievanceEntry,
  params: { actorId: string; reason: string; now?: Date },
): ModeratedGrievanceEntry {
  const parsed = flagGrievanceSchema.parse({ reason: params.reason });
  const now = (params.now ?? new Date()).toISOString();

  entry.moderation_status = 'flagged';
  entry.flagged_reason = parsed.reason;
  entry.flagged_by = params.actorId;
  entry.flagged_at = now;
  return entry;
}

export function resolveModerationReview(
  entry: ModeratedGrievanceEntry,
  actor: StaffActor,
  rawDecision: { decision: 'clear' | 'confirm_abuse'; note: string },
  now = new Date(),
): ModeratedGrievanceEntry {
  assertAdminRole(actor, ['dept_admin', 'super_admin']);
  const parsed = moderateDecisionSchema.parse(rawDecision);

  entry.moderation_status = parsed.decision === 'clear' ? 'cleared' : 'confirmed_abuse';
  entry.moderated_by = actor.profileId;
  entry.moderated_at = now.toISOString();
  return entry;
}
