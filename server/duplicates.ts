import { differenceInDays } from 'date-fns';
import { normalizeText } from '@/server/routing';

export const DUPLICATE_WINDOW_DAYS = 30;
export const DUPLICATE_SIMILARITY_THRESHOLD = 0.45;

export interface DuplicateCandidateSource {
  public_code: string;
  category_id: string;
  jurisdiction_id: string;
  title: string;
  description: string;
  status: string;
  supporter_count: number;
  created_at: Date;
}

export interface DuplicateMatch {
  public_code: string;
  title: string;
  supporter_count: number;
  similarity: number;
  created_at: string;
}

function buildTokenSet(text: string): Set<string> {
  const norm = normalizeText(text);
  const words = norm.split(' ').filter((w) => w.length >= 2);
  return new Set(words);
}

/**
 * Computes Jaccard token similarity between two multilingual descriptions.
 */
export function computeTextSimilarity(a: string, b: string): number {
  const setA = buildTokenSet(a);
  const setB = buildTokenSet(b);
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : Math.round((intersection / union) * 100) / 100;
}

/**
 * Finds active complaints in the same village & category within the last 30 days
 * whose description closely matches the new submission.
 */
export function findDuplicateComplaints(
  params: {
    villageId: string;
    categoryId: string;
    description: string;
    now?: Date;
    threshold?: number;
  },
  existing: DuplicateCandidateSource[],
): DuplicateMatch[] {
  const now = params.now ?? new Date();
  const threshold = params.threshold ?? DUPLICATE_SIMILARITY_THRESHOLD;
  const matches: DuplicateMatch[] = [];

  for (const g of existing) {
    if (g.jurisdiction_id !== params.villageId) continue;
    if (g.category_id !== params.categoryId) continue;
    if (g.status === 'resolved' || g.status === 'closed') continue;
    if (differenceInDays(now, g.created_at) > DUPLICATE_WINDOW_DAYS) continue;

    const similarity = computeTextSimilarity(params.description, g.description);
    if (similarity >= threshold) {
      matches.push({
        public_code: g.public_code,
        title: g.title,
        supporter_count: g.supporter_count,
        similarity,
        created_at: g.created_at.toISOString(),
      });
    }
  }

  matches.sort((a, b) => b.similarity - a.similarity);
  return matches;
}
