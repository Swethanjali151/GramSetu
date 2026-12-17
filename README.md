# GramSetu

> **Independent prototype. Not an official government portal.**
> All officers, departments, villages, and records are fictional seed data. No government logos or emblems are used.

---

## Problem

Rural citizens often do not know which government department or field officer is responsible for solving a local issue—such as damaged roads, broken handpumps, transformer outages, ration card denial, pension delays, school roof leaks, or missing primary health staff. As a result, villagers carry paper petitions directly to senior political leaders, bypassing local procedures while complaints stall with no deadline or accountability.

## Solution

**GramSetu** is a mobile-first, low-literacy-friendly grievance portal in **Telugu, Hindi, and English** that:

1. Accepts complaints via **voice or text**, compressed photos, and village/GPS selection after **OTP phone verification**.
2. Automatically classifies the complaint and routes it to the responsible **Level 1 field officer** for that village/mandal/district.
3. Enforces a **database-configurable, time-bound escalation ladder** (`7d → 7d → 7d → 45d → 60d → 30d` defaults) with an immutable audit trail, `need_info` SLA pauses, duplicate consolidation (`Support this existing complaint`), and factual post-Level-6 public disclosures.

---

## Key Features

- **Low-Literacy Citizen Flow (`/`, `/report`, `/track`, `/pending`, `/explainer`)**: Large icon cards, Telugu/Hindi/English Web Speech API voice input, client-side slow-3G image compression (`<= 300 KB`), and public status tracking with a visual escalation ladder.
- **Hybrid Multilingual Classifier (`server/routing.ts`)**: Offline Unicode/transliteration-tolerant keyword & phrase scorer across Telugu, Hindi, and English; surfaces top 3 icon choices when confidence `< 0.5` and optionally supports `LLM_ROUTING=true`.
- **Idempotent Escalation Engine (`server/escalation.ts`)**: `SELECT ... FOR UPDATE SKIP LOCKED` batch processing, 50%/90% reminders, `dept_admin` fallback, 15-day citizen reopen window, and factual `public_disclosure` media drafts.
- **Officer & Admin Dashboards (`/officer`, `/admin`)**: Due-date sorted queue with urgency colors (`green > 50%`, `amber < 50%`, `red < 10%`, `overdue`), photo-proof actions, audited SLA policy editor, officer performance metrics, village heatmap, and CSV export.
- **Hardening & Privacy**: Phone OTP, rate limiting (`5/day/phone`, `20/day/IP`), duplicate support priority boost, abuse moderation queue (excludes flagged items from media alerts), strict RLS, Zod validation, CSRF guard, and CSP headers.

---

## Screenshots

Capture screenshots locally after `npm run dev` (with `DEMO_MODE=true`) or from your deployed Vercel URL and place them under `docs/screenshots/`:

- `docs/screenshots/01-landing-multilingual.png` — Landing page (`/`) with prototype banner, language switcher, and track box
- `docs/screenshots/02-report-voice-category.png` — 4-step report flow (`/report`) in Telugu/Hindi/English
- `docs/screenshots/03-track-ladder.png` — Public complaint tracker (`/track`) showing escalation ladder and timeline
- `docs/screenshots/04-officer-workbench.png` — Officer queue (`/officer`) with color-coded SLA countdowns
- `docs/screenshots/05-admin-analytics-demo.png` — Super Admin analytics (`/admin`) and live escalation demo (`/demo`)

---

## Architecture Diagram

```mermaid
flowchart LR
    Citizen["Citizen UI (Telugu, Hindi, English)"] -->|"Submit / Track Complaint (Zod + OTP + Rate Limit)"| API["Next.js App Router API Routes"]
    Officer["Officer Dashboard"] -->|"Due-Date Queue & Audited Actions"| API
    Admin["Admin Dashboard"] -->|"Analytics, SLA Config & Moderation"| API

    API -->|"Parameterised Queries + RLS"| DB["Supabase (Postgres)"]
    DB -->|"FOR UPDATE SKIP LOCKED Batches"| Scheduler["Escalation Scheduler (/api/cron/escalate)"]
    Scheduler -->|"Assign Next Tier & Append Audit"| DB
    Scheduler -->|"In-App, Resend Email, Mock SMS/WA"| Notifier["Notification Service"]
    Scheduler -->|"Past Level 6 Disclosure (Moderation Checked)"| Media["Media Notifier (Fixed Factual Template)"]
    Media -->|"Admin Approved + Opted-in Contacts Only"| OptedIn["Opted-in Media Contacts"]
```

---

## Quick Setup (4 Commands)

Requires **Node.js 20 LTS** and **Git**:

```bash
git clone <your-repo-url>
cd GramSetu
npm install && cp .env.example .env.local
npm run dev
```

_(On Windows PowerShell, replace `cp .env.example .env.local` with `Copy-Item .env.example .env.local`.)_
Open [http://localhost:3000](http://localhost:3000) (or [http://localhost:3000/demo](http://localhost:3000/demo) after setting `DEMO_MODE=true` in `.env.local`).

---

## Environment Variables (`.env.example`)

| Variable                         | Required     | Default                               | Purpose                                                           |
| -------------------------------- | ------------ | ------------------------------------- | ----------------------------------------------------------------- |
| `NEXT_PUBLIC_APP_URL`            | Yes          | `http://localhost:3000`               | Public base URL used in media press-note links                    |
| `NEXT_PUBLIC_DEFAULT_LOCALE`     | Yes          | `en`                                  | Default UI locale (`en`, `hi`, or `te`)                           |
| `NEXT_PUBLIC_SUPABASE_URL`       | For Supabase | Placeholder in `.env.example`         | Supabase project URL                                              |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`  | For Supabase | Placeholder in `.env.example`         | Supabase browser anon key                                         |
| `SUPABASE_SERVICE_ROLE_KEY`      | For Supabase | Placeholder in `.env.example`         | Server-only key for cron & admin services                         |
| `CRON_SECRET`                    | Yes (prod)   | Random string                         | Bearer token authorizing `/api/cron/escalate`                     |
| `RESEND_API_KEY`                 | Optional     | Empty                                 | Enables real email delivery via Resend REST API                   |
| `RESEND_FROM_EMAIL`              | Optional     | `GramSetu <noreply@gramsetu.example>` | Sender address for Resend emails                                  |
| `MEDIA_ALERT_REQUIRES_APPROVAL`  | Optional     | `true`                                | Requires admin approval before sending media alerts               |
| `MEDIA_ALERT_DAILY_LIMIT`        | Optional     | `10`                                  | Max media alert dispatches per UTC day                            |
| `DEMO_MODE` / `ENABLE_DEMO_MODE` | Optional     | `false`                               | Enables `/demo` panel & time simulation (blocked in `production`) |
| `DEMO_TIME_MULTIPLIER`           | Optional     | `1`                                   | Clock speed multiplier in non-production demo mode                |
| `LLM_ROUTING`                    | Optional     | `false`                               | Enables LLM fallback when keyword confidence `< 0.5`              |
| `CLASSIFIER_API_KEY`             | Optional     | Empty                                 | API key used only if `LLM_ROUTING=true`                           |

---

## Demo Credentials & Personas (100% Fictional)

In local/non-production runs, GramSetu includes built-in fictional demo personas and mock OTP verification (never enabled in `NODE_ENV=production`):

- **Citizen OTP Demo**: Enter any 10-digit mobile number (e.g. `9876543210`) in Step 3 of `/report`, click **Send OTP**, and enter the displayed 6-digit demo OTP code.
- **Staff Persona Switcher (`/officer` and `/admin`)**: Click any fictional persona button in the `DEMO MODE` bar (backed by an HMAC-signed HttpOnly cookie):
  - `Officer: Water (Chintalapudi Village)` — Level 1 Rural Water Supply
  - `Officer: Roads (Kothapalle Mandal)` — Level 1 Roads and Buildings
  - `Dept Admin: Rural Water` — Reassigns & edits SLAs for Rural Water Supply
  - `Super Admin` — Full analytics, moderation queue, media approval, and CSV export
- **Sample Tracking IDs**: `GS-2026-000001` (Level 1 Open) and `GS-2026-000002` (Level 6 `Pending Too Long`).

---

## Test Commands

```bash
npm run lint          # ESLint check
npm run format:check  # Prettier formatting check
npm run typecheck     # TypeScript strict check
npm test              # Vitest unit & security tests
npm run build         # Next.js production build
npm run test:e2e      # Playwright E2E (run `npx playwright install chromium` once first)
npm run test:rls      # Live Supabase SDK citizen isolation test (needs real .env.local keys)
```

Database RLS proof script (transactional `BEGIN ... ROLLBACK` against Postgres/Supabase):

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_citizen_isolation.sql
```

---

## Documentation

- [docs/ARCHITECTURE.md](file:///c:/Users/kchak/GramSetu/docs/ARCHITECTURE.md) — System architecture and Mermaid data flow
- [docs/ESCALATION_POLICY.md](file:///c:/Users/kchak/GramSetu/docs/ESCALATION_POLICY.md) — Escalation ladder, rationale, and SLA safeguards
- [docs/ESCALATION_STATE_MACHINE.md](file:///c:/Users/kchak/GramSetu/docs/ESCALATION_STATE_MACHINE.md) — State machine diagram
- [docs/ROUTING_EVAL.md](file:///c:/Users/kchak/GramSetu/docs/ROUTING_EVAL.md) — Multilingual routing evaluation and honest failure analysis
- [docs/SECURITY_AND_PRIVACY.md](file:///c:/Users/kchak/GramSetu/docs/SECURITY_AND_PRIVACY.md) — Data inventory, retention, RBAC matrix, and controls
- [docs/API.md](file:///c:/Users/kchak/GramSetu/docs/API.md) — Full API route reference

---

## Known Limitations

1. **In-Memory Prototype Fallbacks**: Without live Supabase/Redis credentials, prototype submissions, OTP challenges, and rate-limit buckets are stored in Node process memory (`globalThis`) and reset on server restart.
2. **Mock Messaging Gateways**: `MockOtpProvider` and `MockSmsWhatsappProvider` are development stubs; real SMS/WhatsApp delivery requires integrating a registered telecom/DLT provider.
3. **Rule-Based Routing Edge Cases**: Indirect symptom-only phrasing without domain keywords or cross-language Romanized homographs (e.g. `"badi"`) drops confidence below `0.5` and relies on the top-3 icon confirmation UI (or optional `LLM_ROUTING=true`).
4. **Browser Voice Support**: Web Speech API voice input works primarily in Chromium-based mobile/desktop browsers; unsupported browsers gracefully fall back to text input.

---

## What Would Be Needed to Integrate with Real Government Systems

1. **Official Identity & Staff SSO**: Replace mock OTP and demo staff personas with DigiLocker / JanParichay SSO for officers and TRAI DLT-registered SMS OTP gateways for citizens.
2. **Authoritative Jurisdiction & Officer Master Sync**: Sync `jurisdictions` against India's **Local Government Directory (LGD)** codes and pull active officer postings/transfers from NIC HRMS/eOffice directories.
3. **Bidirectional Department Connectors**: Map categories and SLA policies to existing state grievance portals (e.g. CPGRAMS / Spandana / Prajavani) via signed webhooks and idempotency keys.
4. **Compliance, Audit & Accessibility Certification**: Complete GIGW 3.0 / WCAG 2.1 AA audit, CERT-In empanelled VAPT security testing, EXIF metadata stripping on object-storage uploads, and Indian data-residency hosting.
