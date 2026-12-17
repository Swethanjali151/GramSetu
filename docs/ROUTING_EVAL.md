# GramSetu Routing Evaluation (`docs/ROUTING_EVAL.md`)

> **Execution Status:** `node` / `npm` was not available in the workspace environment when this report was written, so `npm test` (`tests/unit/routing.test.ts`) has **not been executed yet**. The analysis below is a deterministic trace of the 30 test cases in `tests/unit/routing.test.ts` against `server/routing.ts` and `lib/data/fictional-seed.ts`. Once you run `npm test`, update the **Observed Run** section with the actual Vitest output.

## Classifier Design Summary

- **Offline hybrid engine** (`server/routing.ts`):
  1. Unicode-preserving normalization (`NFC`, lowercase, strips `\u200C`/`\u200D` zero-width joiners and punctuation while keeping Indic vowel marks `\p{M}`).
  2. Transliteration canonicalization (`ph→f`, `kh→k`, `aa→a`, `ee→i`, `oo→u`, collapsed double letters) + Levenshtein-1 tolerance for Latin tokens (`>= 5` chars) and trailing-matra stem/Levenshtein-1 matching for Telugu & Hindi (`>= 4` chars).
  3. Ambiguity-aware confidence scoring: combines score strength `1 - exp(-0.85 * topScore)` with runner-up margin `topScore / (topScore + 0.8 * secondScore)`. Any result with `confidence < 0.5` flags `needs_confirmation = true` and returns `top_candidates` (top 3) for large icon confirmation buttons.
  4. Optional LLM fallback (`LLM_ROUTING=true` + `CLASSIFIER_API_KEY`) only runs when `confidence < 0.5`; the system runs offline without it.
  5. Level 1 officer lookup (`findLevel1Officer`) walks `jurisdictions.parent_id` upward (`village → mandal → district → state`) with cycle protection.

## Test Suite Coverage (30 Cases in `tests/unit/routing.test.ts`)

| Group                            | Cases | Languages    | Expected Outcome                                                                                       |
| -------------------------------- | ----- | ------------ | ------------------------------------------------------------------------------------------------------ |
| Road Damage (#1–#3)              | 3     | EN, HI, TE   | Routed to Road Damage → Mandal Roads Officer (`confidence >= 0.5`)                                     |
| Drinking Water (#4–#6)           | 3     | EN, HI, TE   | Routed to Drinking Water → Village Water Officer (`0` hops)                                            |
| Streetlight (#7–#9)              | 3     | EN, HI, TE   | Routed to Streetlight Failure → Mandal Lighting Supervisor                                             |
| Electricity Outage (#10–#12)     | 3     | EN, HI, TE   | Routed to Electricity Outage → Mandal Line Inspector                                                   |
| Ration Card (#13–#15)            | 3     | EN, HI, TE   | Routed to Ration Card & PDS → Mandal Civil Supplies Inspector                                          |
| Pension Delay (#16–#18)          | 3     | EN, HI, TE   | Routed to Pension Delay → Mandal Welfare Officer                                                       |
| School Building (#19–#21)        | 3     | EN, HI, TE   | Routed to School Building → District Coordinator (`2` hops), including competing `पानी` keyword in #20 |
| Hospital & PHC Staff (#22–#24)   | 3     | EN, HI, TE   | Routed to Hospital & PHC Staff → District PHC Officer (`2` hops)                                       |
| Transliteration & Typos (#25)    | 1     | Romanized HI | `karent` + `transfarmer` → Electricity Outage                                                          |
| Ambiguous / Low Confidence (#26) | 1     | EN           | `"Water near the main road"` → tie drops `confidence < 0.5`, returns top 3                             |
| Out-of-Vocabulary Failure (#27)  | 1     | EN           | Indirect complaint returns `confidence = 0` (`needs_confirmation = true`)                              |
| Explicit Category Override (#28) | 1     | EN           | User-chosen `category_id` returns `confidence = 1`                                                     |
| Jurisdiction Tree Walk (#29)     | 1     | —            | Verifies `0`, `1`, `2`-hop officer resolution and missing-ID `null` guard                              |
| LLM Fallback Gate (#30)          | 1     | EN           | Verifies LLM stays off when `LLM_ROUTING=false` and activates only below `0.5` when `true`             |

## Honest Failure Modes & Limitations

1. **Indirect / symptom-only complaints fail offline matching (Case #27):**
   - Input: `"At night nobody can walk safely in our colony"` (intended: Streetlight Failure).
   - Offline result: `confidence = 0`, `matched_keywords = []`. Without explicit lighting keywords, keyword scoring cannot infer intent and intentionally falls back to top-3 user confirmation (or `LLM_ROUTING=true`).
2. **Equal-weight cross-category ambiguity (Case #26):**
   - Input: `"Water near the main road"` (could be a burst water pipe or waterlogging on a damaged road).
   - Offline result: `drinking_water` (`1.0`) ties `road_damage` (`1.0`), yielding `confidence ≈ 0.32 < 0.5`. The classifier refuses to auto-route blindly and returns the top 3 categories for citizen confirmation.
3. **Cross-language Romanized homographs:**
   - `"badi"` means _school_ in Telugu (`బడి`) and _big_ in Hindi (`बड़ी`). A Romanized Hindi phrase like `"badi samasya hai, pani nahi aa raha"` triggers both `school_building` (`badi`) and `drinking_water` (`pani`), reducing confidence below `0.5` instead of cleanly picking water.
4. **Unseen regional phrasing / multi-word inflections:**
   - Multi-word phrases (e.g., `"రేషన్ కార్డు"`) require exact space-delimited phrase matching unless single-word keywords (like `"రేషన్"` or `"బియ్యం"`) are also present. Unseen Telugu phrases such as `"చౌక ధరల దుకాణం మూసి ఉంది"` (_fair price shop is closed_) will miss (`confidence = 0`) until added to `categories.keywords[]`.
5. **No semantic negation handling:**
   - Negative mentions like `"not a water issue, power is out"` still award `1.0` to `"water"` alongside `"power"`, slightly lowering margin dominance.

## Observed Run

- **Status:** Pending local execution (`node` / `npm` not installed in current shell).
- **Command to execute and verify:**
  ```powershell
  npm test
  ```
