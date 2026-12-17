import { z } from 'zod';
import { createAdminSupabaseClient } from '@/lib/supabase/server';

export const LOW_CONFIDENCE_THRESHOLD = 0.5;

export interface RoutingCategory {
  id: string;
  department_id: string;
  name_en: string;
  name_te: string;
  name_hi: string;
  keywords: string[];
}

export interface RoutingJurisdiction {
  id: string;
  parent_id: string | null;
  type: 'village' | 'mandal' | 'district' | 'state';
  name: string;
}

export interface RoutingOfficer {
  id: string;
  department_id: string | null;
  jurisdiction_id: string;
  level: number;
  designation?: string;
}

export interface RoutingData {
  categories: RoutingCategory[];
  jurisdictions: RoutingJurisdiction[];
  officers: RoutingOfficer[];
}

export interface CategoryCandidate {
  category_id: string;
  department_id: string;
  name_en: string;
  name_te: string;
  name_hi: string;
  confidence: number;
  matched_keywords: string[];
}

export interface RoutingResult {
  category_id: string;
  department_id: string;
  confidence: number;
  matched_keywords: string[];
  assigned_officer_id: string | null;
  reasoning: string;
  needs_confirmation: boolean;
  top_candidates: CategoryCandidate[];
}

export type LlmRoutingFallback = (input: {
  description: string;
  candidates: CategoryCandidate[];
  categories: RoutingCategory[];
}) => Promise<{ category_id: string; confidence: number; reasoning: string } | null>;

export const routingInputSchema = z.object({
  description: z.string().trim().min(1, 'Complaint description is required').max(4000),
  category_id: z.string().uuid().optional().nullable(),
  village_jurisdiction_id: z.string().uuid('Valid village jurisdiction id is required'),
});

export type RoutingInput = z.infer<typeof routingInputSchema>;

const ASCII_TOKEN_RE = /^[a-z0-9]+$/;

/**
 * Normalizes multilingual text (English, Telugu, Hindi) while preserving
 * Indic combining vowel signs (\p{M}) so Devanagari and Telugu words stay intact.
 */
export function normalizeText(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\u200C\u200D]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Produces a transliteration-tolerant canonical form for ASCII Latin tokens
 * (e.g., "gaddha" -> "gada", "paani" -> "pani", "neellu" -> "nilu").
 */
export function canonicalizeLatinToken(token: string): string {
  if (!ASCII_TOKEN_RE.test(token)) {
    return token;
  }

  let stem = token
    .replace(/ph/g, 'f')
    .replace(/kh/g, 'k')
    .replace(/gh/g, 'g')
    .replace(/bh/g, 'b')
    .replace(/dh/g, 'd')
    .replace(/th/g, 't')
    .replace(/aa+/g, 'a')
    .replace(/ee+/g, 'i')
    .replace(/oo+/g, 'u')
    .replace(/([a-z])\1+/g, '$1');

  if (stem.length >= 5 && stem.endsWith('s') && !stem.endsWith('ss')) {
    stem = stem.slice(0, -1);
  }
  return stem;
}

/**
 * Strips a trailing Indic virama or vowel mark so inflected forms like
 * "కరెంటు" / "కరెంట్" or "गड्ढे" / "गड्ढा" share a common stem.
 */
function stripTrailingIndicSign(token: string): string {
  return token.replace(/[\u093E-\u094D\u0C3E-\u0C4D]+$/u, '');
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const alen = a.length;
  const blen = b.length;
  if (Math.abs(alen - blen) > 1) return 2;

  const prev = Array.from({ length: blen + 1 }, (_, j) => j);
  for (let i = 1; i <= alen; i++) {
    let currDiag = prev[0] ?? 0;
    prev[0] = i;
    for (let j = 1; j <= blen; j++) {
      const temp = prev[j] ?? 0;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      prev[j] = Math.min((prev[j] ?? 0) + 1, (prev[j - 1] ?? 0) + 1, currDiag + cost);
      currDiag = temp;
    }
  }
  return prev[blen] ?? 2;
}

interface TokenSet {
  normalizedSentence: string;
  tokens: string[];
  canonicalTokens: string[];
  indicStems: string[];
}

function buildTokenSet(description: string): TokenSet {
  const normalizedSentence = normalizeText(description);
  const tokens = normalizedSentence ? normalizedSentence.split(' ') : [];
  const canonicalTokens = tokens.map(canonicalizeLatinToken);
  const indicStems = tokens.map(stripTrailingIndicSign);
  return { normalizedSentence, tokens, canonicalTokens, indicStems };
}

function matchKeywordWeight(keyword: string, tokenSet: TokenSet): number {
  const normKw = normalizeText(keyword);
  if (!normKw) return 0;

  if (normKw.includes(' ')) {
    if (` ${tokenSet.normalizedSentence} `.includes(` ${normKw} `)) {
      return 2.0;
    }
    const kwCanonicalPhrase = normKw.split(' ').map(canonicalizeLatinToken).join(' ');
    const sentenceCanonicalPhrase = tokenSet.canonicalTokens.join(' ');
    if (` ${sentenceCanonicalPhrase} `.includes(` ${kwCanonicalPhrase} `)) {
      return 1.75;
    }
    return 0;
  }

  if (ASCII_TOKEN_RE.test(normKw)) {
    const kwCanon = canonicalizeLatinToken(normKw);
    for (let i = 0; i < tokenSet.tokens.length; i++) {
      const tok = tokenSet.tokens[i] ?? '';
      const canonTok = tokenSet.canonicalTokens[i] ?? '';
      if (tok === normKw || canonTok === kwCanon) {
        return 1.0;
      }
      if (normKw.length >= 5 && tok.length >= 5 && levenshtein(canonTok, kwCanon) <= 1) {
        return 0.85;
      }
    }
    return 0;
  }

  const kwStem = stripTrailingIndicSign(normKw);
  for (let i = 0; i < tokenSet.tokens.length; i++) {
    const tok = tokenSet.tokens[i] ?? '';
    const tokStem = tokenSet.indicStems[i] ?? '';
    if (tok === normKw) {
      return 1.0;
    }
    if (kwStem.length >= 2 && (tok.startsWith(normKw) || tokStem.startsWith(kwStem))) {
      return 0.9;
    }
    if (kwStem.length >= 4 && tokStem.length >= 4 && levenshtein(tokStem, kwStem) <= 1) {
      return 0.85;
    }
  }
  return 0;
}

function roundConfidence(value: number): number {
  return Math.round(Math.max(0, Math.min(1, value)) * 100) / 100;
}

/**
 * Scores every category deterministically from normalized multilingual keyword matches.
 */
export function scoreCategories(
  description: string,
  categories: RoutingCategory[],
): CategoryCandidate[] {
  const tokenSet = buildTokenSet(description);

  const scored = categories.map((category) => {
    let rawScore = 0;
    const matchedKeywords: string[] = [];

    for (const kw of category.keywords) {
      const weight = matchKeywordWeight(kw, tokenSet);
      if (weight > 0) {
        rawScore += weight;
        matchedKeywords.push(kw);
      }
    }

    return { category, rawScore, matchedKeywords };
  });

  scored.sort((a, b) => b.rawScore - a.rawScore);

  const topScore = scored[0]?.rawScore ?? 0;
  const secondScore = scored[1]?.rawScore ?? 0;

  return scored.map((entry, idx) => {
    if (topScore === 0 || entry.rawScore === 0) {
      return {
        category_id: entry.category.id,
        department_id: entry.category.department_id,
        name_en: entry.category.name_en,
        name_te: entry.category.name_te,
        name_hi: entry.category.name_hi,
        confidence: 0,
        matched_keywords: entry.matchedKeywords,
      };
    }

    const strength = 1 - Math.exp(-0.85 * entry.rawScore);
    const competitor = idx === 0 ? secondScore : topScore;
    const dominance = entry.rawScore / (entry.rawScore + 0.8 * competitor);
    const confidence = roundConfidence(strength * dominance);

    return {
      category_id: entry.category.id,
      department_id: entry.category.department_id,
      name_en: entry.category.name_en,
      name_te: entry.category.name_te,
      name_hi: entry.category.name_hi,
      confidence,
      matched_keywords: entry.matchedKeywords,
    };
  });
}

/**
 * Walks up the jurisdictions tree from the citizen's village until a Level 1
 * officer matching the target department is found.
 */
export function findLevel1Officer(
  villageJurisdictionId: string,
  departmentId: string,
  jurisdictions: RoutingJurisdiction[],
  officers: RoutingOfficer[],
): {
  officer: RoutingOfficer | null;
  matchedJurisdiction: RoutingJurisdiction | null;
  hops: number;
} {
  const jurisdictionMap = new Map(jurisdictions.map((j) => [j.id, j]));
  const visited = new Set<string>();

  let currentId: string | null = villageJurisdictionId;
  let hops = 0;

  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const jurisdiction: RoutingJurisdiction | null = jurisdictionMap.get(currentId) ?? null;

    const officer = officers.find(
      (o) => o.level === 1 && o.department_id === departmentId && o.jurisdiction_id === currentId,
    );

    if (officer) {
      return { officer, matchedJurisdiction: jurisdiction, hops };
    }

    currentId = jurisdiction?.parent_id ?? null;
    hops += 1;
  }

  return { officer: null, matchedJurisdiction: null, hops };
}

async function defaultLlmFallback(input: {
  description: string;
  candidates: CategoryCandidate[];
  categories: RoutingCategory[];
}): Promise<{ category_id: string; confidence: number; reasoning: string } | null> {
  const apiKey = process.env.CLASSIFIER_API_KEY;
  if (!apiKey) {
    return null;
  }

  try {
    const allowedList = input.categories
      .map((c) => `${c.id}: ${c.name_en} (${c.name_te} / ${c.name_hi})`)
      .join('\n');

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'Classify the village grievance into exactly one category_id from the allowed list. Return JSON: {"category_id":"...","confidence":0.0-1.0,"reasoning":"..."}.',
          },
          {
            role: 'user',
            content: `Allowed categories:\n${allowedList}\n\nComplaint:\n${input.description}`,
          },
        ],
      }),
    });

    if (!response.ok) return null;
    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = json.choices?.[0]?.message?.content;
    if (!content) return null;

    const parsed = z
      .object({
        category_id: z.string().uuid(),
        confidence: z.number().min(0).max(1),
        reasoning: z.string().min(1),
      })
      .safeParse(JSON.parse(content));

    if (!parsed.success) return null;
    const exists = input.categories.some((c) => c.id === parsed.data.category_id);
    if (!exists) return null;

    return parsed.data;
  } catch {
    return null;
  }
}

/**
 * Loads routing metadata from Supabase using the server admin client.
 */
export async function loadRoutingDataFromSupabase(): Promise<RoutingData> {
  const supabase = createAdminSupabaseClient();

  const [catRes, jurRes, offRes] = await Promise.all([
    supabase.from('categories').select('id, department_id, name_en, name_te, name_hi, keywords'),
    supabase.from('jurisdictions').select('id, parent_id, type, name'),
    supabase
      .from('officers')
      .select('id, department_id, jurisdiction_id, level, designation')
      .eq('level', 1),
  ]);

  if (catRes.error) throw new Error(`Failed to load categories: ${catRes.error.message}`);
  if (jurRes.error) throw new Error(`Failed to load jurisdictions: ${jurRes.error.message}`);
  if (offRes.error) throw new Error(`Failed to load officers: ${offRes.error.message}`);

  return {
    categories: (catRes.data ?? []) as RoutingCategory[],
    jurisdictions: (jurRes.data ?? []) as RoutingJurisdiction[],
    officers: (offRes.data ?? []) as RoutingOfficer[],
  };
}

export interface RouteGrievanceOptions {
  data?: RoutingData;
  llmRoutingEnabled?: boolean;
  llmFallback?: LlmRoutingFallback;
}

/**
 * Classifies a citizen complaint (Telugu, Hindi, or English) and routes it to
 * the matching department and lowest-available Level 1 officer in the jurisdiction tree.
 */
export async function routeGrievance(
  rawInput: RoutingInput,
  options: RouteGrievanceOptions = {},
): Promise<RoutingResult> {
  const input = routingInputSchema.parse(rawInput);
  const data = options.data ?? (await loadRoutingDataFromSupabase());

  if (data.categories.length === 0) {
    throw new Error('Cannot route grievance: no categories configured');
  }

  const ranked = scoreCategories(input.description, data.categories);
  const topThree = ranked.slice(0, 3);

  // 1. Honor explicit user category selection if provided and valid
  if (input.category_id) {
    const chosen = data.categories.find((c) => c.id === input.category_id);
    if (chosen) {
      const candidateMatch = ranked.find((c) => c.category_id === chosen.id);
      const officerLookup = findLevel1Officer(
        input.village_jurisdiction_id,
        chosen.department_id,
        data.jurisdictions,
        data.officers,
      );

      const officerNote = officerLookup.officer
        ? `Assigned Level 1 officer at ${officerLookup.matchedJurisdiction?.type ?? 'jurisdiction'} '${officerLookup.matchedJurisdiction?.name ?? ''}' (hops: ${officerLookup.hops}).`
        : 'No Level 1 officer found in jurisdiction tree.';

      return {
        category_id: chosen.id,
        department_id: chosen.department_id,
        confidence: 1,
        matched_keywords: candidateMatch?.matched_keywords ?? [],
        assigned_officer_id: officerLookup.officer?.id ?? null,
        reasoning: `User explicitly selected category '${chosen.name_en}'. ${officerNote}`,
        needs_confirmation: false,
        top_candidates: topThree,
      };
    }
  }

  // 2. Deterministic keyword & phrase classification
  let best = ranked[0]!;
  let llmUsedNote = '';

  // 3. Optional LLM fallback when confidence < 0.5 and LLM_ROUTING=true
  const llmEnabled = options.llmRoutingEnabled ?? process.env.LLM_ROUTING === 'true';
  if (best.confidence < LOW_CONFIDENCE_THRESHOLD && llmEnabled) {
    const fallbackFn = options.llmFallback ?? defaultLlmFallback;
    const llmResult = await fallbackFn({
      description: input.description,
      candidates: topThree,
      categories: data.categories,
    });

    if (llmResult) {
      const llmCategory = data.categories.find((c) => c.id === llmResult.category_id);
      if (llmCategory) {
        const matched = ranked.find((r) => r.category_id === llmCategory.id);
        best = {
          category_id: llmCategory.id,
          department_id: llmCategory.department_id,
          name_en: llmCategory.name_en,
          name_te: llmCategory.name_te,
          name_hi: llmCategory.name_hi,
          confidence: roundConfidence(llmResult.confidence),
          matched_keywords: matched?.matched_keywords ?? [],
        };
        llmUsedNote = ` LLM fallback refined classification (${llmResult.reasoning}).`;
      }
    }
  }

  const needsConfirmation = best.confidence < LOW_CONFIDENCE_THRESHOLD;
  const officerLookup = findLevel1Officer(
    input.village_jurisdiction_id,
    best.department_id,
    data.jurisdictions,
    data.officers,
  );

  const kwSummary =
    best.matched_keywords.length > 0
      ? `Matched keywords: [${best.matched_keywords.join(', ')}].`
      : 'No category keywords matched.';

  const confirmSummary = needsConfirmation
    ? ` Confidence (${best.confidence}) is below ${LOW_CONFIDENCE_THRESHOLD}; returning top 3 categories for user confirmation.`
    : '';

  const officerSummary = officerLookup.officer
    ? ` Assigned Level 1 officer at ${officerLookup.matchedJurisdiction?.type ?? 'jurisdiction'} '${officerLookup.matchedJurisdiction?.name ?? ''}' (hops: ${officerLookup.hops}).`
    : ' No Level 1 officer found in jurisdiction hierarchy.';

  return {
    category_id: best.category_id,
    department_id: best.department_id,
    confidence: best.confidence,
    matched_keywords: best.matched_keywords,
    assigned_officer_id: officerLookup.officer?.id ?? null,
    reasoning: `${kwSummary}${llmUsedNote}${confirmSummary}${officerSummary}`.trim(),
    needs_confirmation: needsConfirmation,
    top_candidates: topThree,
  };
}
