import { buildFactualMediaPressNote } from '@/server/mediaAlert';

export interface MediaPressNoteInput {
  complaintCode: string;
  categoryName: string;
  mandalName: string;
  districtName: string;
  submittedAt: Date;
  escalationCount: number;
  citizenName?: string;
  consentPublicIdentity: boolean;
}

/**
 * Delegates to the fixed factual press-note template in server/mediaAlert.ts.
 */
export function buildFactualPressNoteDraft(input: MediaPressNoteInput): string {
  const history = Array.from({ length: Math.max(0, input.escalationCount) }, (_, idx) => ({
    fromLevel: idx + 1,
    toLevel: idx + 2,
    date: input.submittedAt,
  }));

  return buildFactualMediaPressNote({
    publicCode: input.complaintCode,
    categoryName: input.categoryName,
    mandalName: input.mandalName,
    districtName: input.districtName,
    filedAt: input.submittedAt,
    daysPending: 0,
    escalationHistory: history,
    trackingUrl: `http://localhost:3000/track?code=${encodeURIComponent(input.complaintCode)}`,
    consentPublicIdentity: input.consentPublicIdentity,
    citizenName: input.citizenName,
  });
}
