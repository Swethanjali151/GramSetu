# Security & Privacy (`docs/SECURITY_AND_PRIVACY.md`)

> **Prototype Disclaimer:** GramSetu is an independent prototype and not an official government portal. All seed officers, departments, villages, and media outlets are fictional.

---

## 1. Data Collected

| Data Element                            | Purpose                                                | Publicly Visible?                                                               |
| --------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------- |
| Citizen mobile number                   | OTP verification & daily rate limiting (`5/day/phone`) | **No** (stored/hashed with HMAC-SHA256 for deduplication; never shown publicly) |
| Citizen name                            | Optional reporter attribution                          | **No**, unless `consent_public_identity = true`                                 |
| Problem description, category, language | Department classification & officer action             | Title/category shown on public tracker; citizen identity stripped               |
| Village / Mandal / District             | Jurisdiction routing & analytics                       | Public tracker & media alerts show **Mandal / District only**                   |
| Optional GPS coordinates (`lat`, `lng`) | Field inspection pinpoint for assigned officer         | **No** (excluded from `public_grievances` and `media_alerts`)                   |
| Optional photo attachment               | Visual proof of problem or resolution                  | Client-compressed JPEG/PNG/WebP (`<= 300 KB`); excluded from public lists       |
| Audit events (`grievance_events`)       | Accountability timeline                                | Sanitised event types/dates shown; actor PII omitted publicly                   |

---

## 2. Data Retention

- **Phone OTP Challenges (`phone_otp_challenges`)**: Expire after **10 minutes** (`OTP_EXPIRY_MS`) and limit verification to 5 attempts.
- **Verified Phone Session Cookies (`gramsetu_verified_phone`)**: HttpOnly, `SameSite=Lax`, expire after **24 hours**.
- **Grievances & Audit Logs (`grievances`, `grievance_events`, `sla_policy_audit_logs`)**: Retained as an append-only accountability record (`UPDATE` and `DELETE` on audit logs are blocked by Postgres triggers and revoked privileges).
- **Supporter Records (`grievance_supporters`)**: Store only an HMAC-SHA256 `supporter_phone_hash` paired with `grievance_id` to prevent duplicate +1 votes without storing raw phone numbers in the supporter table.

---

## 3. Who Can See What (Access Matrix)

| Role                | `grievances`                                            | `public_grievances`              | `grievance_events`               | `media_contacts` / `media_alerts`                             | Moderation / Admin                            |
| ------------------- | ------------------------------------------------------- | -------------------------------- | -------------------------------- | ------------------------------------------------------------- | --------------------------------------------- |
| **Public / Anon**   | Blocked (`REVOKE ALL`)                                  | Read sanitised view (no PII/GPS) | Blocked                          | Blocked                                                       | Blocked                                       |
| **Citizen**         | Own rows only (`citizen_id = auth.uid()`)               | Read sanitised view              | Events for own grievances only   | Blocked                                                       | Can flag abuse (if OTP-verified)              |
| **Officer (L1–L6)** | Assigned level + department + jurisdiction subtree only | Read sanitised view              | Events for accessible grievances | Blocked                                                       | Can flag abuse                                |
| **Dept Admin**      | All rows in their department                            | Read sanitised view              | Department events                | Review & approve drafts                                       | Reassign, edit SLAs (audited), moderate flags |
| **Super Admin**     | All rows                                                | Read sanitised view              | All events                       | Full access                                                   | Full moderation, analytics, CSV export        |
| **Opted-in Media**  | Blocked                                                 | Read sanitised view              | Blocked                          | Receive approved factual press notes only (`opted_in = true`) | Blocked                                       |

---

## 4. Security Controls Checklist

- **Phone OTP Before Filing**: `POST /api/auth/otp/request` + `POST /api/auth/otp/verify` issue an HMAC-signed HttpOnly token required by `POST /api/grievances` and `POST /api/grievances/[code]/support`.
- **Rate Limiting**: `server/rateLimit.ts` enforces **5 complaints/day/phone**, **20 complaints/day/IP**, and **15 OTP requests/hour/IP** (`429` + `Retry-After`).
- **Duplicate Consolidation**: `server/duplicates.ts` checks same-village, same-category open grievances from the past 30 days and offers `"Support this existing complaint"`, increasing `supporter_count` and escalation priority.
- **Moderation & Media Exclusion**: `server/moderation.ts` & `server/mediaAlert.ts` exclude `'flagged'` and `'confirmed_abuse'` complaints from public overdue lists and media alerts until cleared by an admin.
- **Input Validation**: All API routes validate params and JSON payloads with **Zod**.
- **Parameterised Queries**: All Supabase/Postgres operations use bound RPC/PostgREST parameters (zero string-interpolated SQL).
- **Upload Validation**: `lib/validation/upload.ts` enforces base64 `image/jpeg`, `image/png`, or `image/webp` only (blocking SVG/HTML XSS) and a **300 KB** decoded byte cap.
- **CSRF Protection**: `checkSameOriginCsrf` rejects cross-origin `POST`/`PATCH`/`DELETE` requests when `Origin` does not match `Host`, paired with `SameSite=Lax` HttpOnly cookies.
- **HTTP Security Headers**: Configured in `next.config.mjs` (`Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`).
- **Secrets & Audit Immutability**: `.gitignore` blocks `.env*`; `grievance_events` and `sla_policy_audit_logs` enforce immutability via Postgres triggers.

---

## 5. Known Prototype Limitations

1. **In-Memory Fallback Stores**: When running locally without live Supabase/Redis credentials, OTP challenges, rate-limit buckets, and prototype submissions live in Node process memory (`globalThis`) and reset on server restart. For multi-instance production deployment, back `RateLimiter` and `OtpStore` with Redis or Postgres.
2. **Mock OTP & SMS/WhatsApp Providers**: `MockOtpProvider` and `MockSmsWhatsappProvider` are development stubs; production requires integrating a real SMS gateway (e.g., Supabase Phone Auth / MSG91 / Twilio).
3. **Photo EXIF Stripping**: Client-side `<canvas>` re-encoding strips most EXIF metadata when compressed, though direct API callers should still rely on server-side re-encoding before storing public photos in object storage.
4. **Demo Controls**: `ENABLE_DEMO_MODE`, `DEMO_TIME_MULTIPLIER`, `/api/admin/simulate-days`, and `/api/auth/demo-session` are strictly disabled whenever `NODE_ENV === 'production'`.
