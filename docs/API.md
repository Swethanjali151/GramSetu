# GramSetu API Reference (`docs/API.md`)

All endpoints validate payloads with **Zod**, use parameterised database queries, and enforce same-origin CSRF checks on state-changing (`POST`/`PATCH`) requests.

---

## Health & Citizen Endpoints

### `GET /api/health`

- **Auth:** Public
- **Response (`200`):** `{ ok: true, service: "gramsetu", timestamp: string }`

### `POST /api/auth/otp/request`

- **Auth:** Public (rate-limited: `15 requests / hour / IP`)
- **Body:** `{ phone: string }` (10-digit Indian mobile or E.164)
- **Response (`200`):** `{ phone, expiresAt, devCode? }` (`devCode` omitted in production)
- **Errors:** `400` invalid phone, `429` rate limit exceeded

### `POST /api/auth/otp/verify`

- **Auth:** Public
- **Body:** `{ phone: string, code: string }` (6 digits)
- **Response (`200`):** Sets HttpOnly `gramsetu_verified_phone` cookie and returns `{ verified: true, phone, verificationToken }`
- **Errors:** `400` expired, incorrect, or exceeded max 5 attempts

### `POST /api/routing/classify`

- **Auth:** Public
- **Body:** `{ description: string, village_jurisdiction_id?: uuid }`
- **Response (`200`):** `{ category_id, confidence, needs_confirmation, top_candidates }`

### `POST /api/grievances/check-duplicates`

- **Auth:** Public
- **Body:** `{ village_jurisdiction_id: uuid, category_id: uuid, description: string }`
- **Response (`200`):** `{ duplicates: Array<{ public_code, title, supporter_count, similarity, created_at }> }`

### `POST /api/grievances`

- **Auth:** OTP-verified phone cookie or `phone_verification_token` (`401` if unverified)
- **Rate Limits:** `5 / day / phone`, `20 / day / IP` (`429` with `Retry-After`)
- **Body:** `{ description, language: "en"|"hi"|"te", category_id?, village_jurisdiction_id, lat?, lng?, photo_data_url?, consent_public_identity, citizen_name?, phone_verification_token? }`
- **Upload Guard:** `photo_data_url` must be base64 JPEG, PNG, or WebP and `<= 300 KB`
- **Response (`201`):** `{ public_code, category_id, category_name_en, category_name_te, category_name_hi, officer_designation, deadline_iso, sla_days }`

### `GET /api/grievances/[code]`

- **Auth:** Public (`code` validated as `^GS-\d{4}-\d{6}$`)
- **Response (`200`):** Sanitised public tracking view + timeline events (no citizen PII or GPS)

### `POST /api/grievances/[code]/support`

- **Auth:** OTP-verified phone (`401` if unverified)
- **Response (`200`):** `{ public_code, supporter_count, already_supported }`

### `POST /api/grievances/[code]/flag`

- **Auth:** Staff session or OTP-verified phone (`401` if unauthenticated)
- **Body:** `{ reason: string }`
- **Response (`200`):** `{ ok: true, flagged }` (moves item to admin moderation queue and excludes from media alerts)

### `GET /api/grievances/pending`

- **Auth:** Public
- **Response (`200`):** `{ items }` (sanitised overdue Level-6 / `public_disclosure` items, excluding moderated items)

---

## Notification Centre

### `GET /api/notifications?recipientId=...`

- **Response (`200`):** `{ items }`

### `PATCH /api/notifications/[id]/read`

- **Response (`200`):** `{ notification }`

---

## Officer & Admin Endpoints (Server-Side RBAC Enforced)

### `POST /api/auth/demo-session`

- **Auth:** Non-production demo switcher (`403` when `NODE_ENV === "production"`)
- **Body:** `{ personaKey: string }`

### `GET /api/officer/grievances?status=&categoryId=&villageId=`

- **Auth:** Staff (`officer` / `dept_admin` / `super_admin`)
- **Response (`200`):** `{ actor, items }` (filtered to authorized level, department, and jurisdiction subtree, sorted by `due_at ASC`)

### `GET /api/officer/grievances/[id]`

- **Auth:** Staff (`403` if outside officer's level/department/jurisdiction)

### `POST /api/officer/grievances/[id]/action`

- **Auth:** Staff (`403` if outside jurisdiction/level/department)
- **Body:** Discriminated union (`acknowledge`, `request_info`, `update_status`, `add_comment`, `mark_resolved`) with optional `<= 300 KB` JPEG/PNG/WebP `photo_proof_url`
- **Audit:** Appends a `grievance_events` row on every action

### `POST /api/admin/reassign`

- **Auth:** `dept_admin` or `super_admin` (`403` otherwise)
- **Body:** `{ grievanceId, targetOfficerId, note }`

### `GET /api/admin/sla-policies` & `PATCH /api/admin/sla-policies`

- **Auth:** `dept_admin` or `super_admin`
- **`PATCH` Body:** `{ categoryId, level: 1..6, slaDays: 1..365, note }` (writes to `sla_policy_audit_logs`)

### `GET /api/admin/analytics` & `GET /api/admin/analytics/export`

- **Auth:** `dept_admin` or `super_admin`
- **`export` Response:** `text/csv` attachment (`gramsetu-analytics.csv`)

### `GET /api/admin/media-alerts` & `POST /api/admin/media-alerts/[id]/approve`

- **Auth:** `dept_admin` or `super_admin`
- **Behavior:** Approves draft and sends factual press note only to `media_contacts` where `opted_in = true`, enforcing `MEDIA_ALERT_DAILY_LIMIT` and moderation exclusion

### `GET /api/admin/moderation` & `POST /api/admin/moderation/[code]`

- **Auth:** `dept_admin` or `super_admin`
- **`POST` Body:** `{ decision: "clear" | "confirm_abuse", note }`

---

## Scheduled Cron & Demo Time Endpoints

### `GET /api/cron/escalate` & `POST /api/cron/escalate`

- **Auth:** `Authorization: Bearer <CRON_SECRET>` (`401` otherwise)
- **Behavior:** Runs idempotent `claim_escalation_batch` (`FOR UPDATE SKIP LOCKED`) escalation cycles

### `POST /api/admin/simulate-days` & `GET|POST /api/demo/escalation`

- **Auth / Guard:** Strictly blocked (`403`) in `production` or when `DEMO_MODE !== "true"` and `ENABLE_DEMO_MODE !== "true"`
