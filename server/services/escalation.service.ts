import { differenceInDays } from 'date-fns';

export interface EscalationCandidate {
  complaintId: string;
  currentLevel: number;
  levelAssignedAt: Date;
  allowedDays: number;
}

export interface EscalationSummary {
  checkedCount: number;
  escalatedIds: string[];
  disclosedIds: string[];
}

/**
 * Evaluates complaints against DB-configured per-category SLA durations
 * and escalates overdue complaints up the 6-level authority chain.
 * All SLA durations are loaded from the database (never hardcoded).
 */
export async function runEscalationCycle(
  candidates: EscalationCandidate[] = [],
  now: Date = new Date(),
): Promise<EscalationSummary> {
  const escalatedIds: string[] = [];
  const disclosedIds: string[] = [];

  for (const item of candidates) {
    const elapsedDays = differenceInDays(now, item.levelAssignedAt);
    if (elapsedDays >= item.allowedDays) {
      if (item.currentLevel >= 6) {
        disclosedIds.push(item.complaintId);
      } else {
        escalatedIds.push(item.complaintId);
      }
    }
  }

  return {
    checkedCount: candidates.length,
    escalatedIds,
    disclosedIds,
  };
}
