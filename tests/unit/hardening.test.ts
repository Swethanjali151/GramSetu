import { subDays } from 'date-fns';
import { describe, expect, it } from 'vitest';
import { validatePhotoDataUrl } from '@/lib/validation/upload';
import { findDuplicateComplaints } from '@/server/duplicates';
import { computeEscalationPriorityScore } from '@/server/escalation';
import {
  flagCitizenGrievance,
  listModerationQueue,
  listPublicPendingTooLong,
  moderateGrievanceItem,
  supportExistingCitizenGrievance,
} from '@/server/grievance-repository';
import {
  approveAndSendMediaAlert,
  createInMemoryMediaAlertStore,
  MediaAlertError,
  processPublicDisclosureMediaAlert,
} from '@/server/mediaAlert';
import {
  createInMemoryOtpStore,
  MockOtpProvider,
  requestPhoneOtp,
  verifyPhoneOtp,
  verifyPhoneToken,
} from '@/server/otp';
import {
  createInMemoryRateLimiter,
  MAX_COMPLAINTS_PER_PHONE_PER_DAY,
} from '@/server/rateLimit';
import { checkSameOriginCsrf } from '@/server/security';
import { FICTIONAL_STAFF_PERSONAS } from '@/server/staff-auth';

describe('OTP phone verification hardening', () => {
  it('issues mock OTP, rejects wrong/expired codes, and returns verifiable token on match', async () => {
    const store = createInMemoryOtpStore();
    const provider = new MockOtpProvider();
    const now = new Date('2026-12-17T10:00:00Z');

    const req = await requestPhoneOtp('9876543210', {
      store,
      provider,
      now,
      fixedCode: '654321',
    });
    expect(req.phone).toBe('+919876543210');
    expect(req.devCode).toBe('654321');

    const bad = await verifyPhoneOtp('9876543210', '000000', { store, now });
    expect(bad.ok).toBe(false);

    const expired = await verifyPhoneOtp('9876543210', '654321', {
      store,
      now: new Date(now.getTime() + 11 * 60 * 1000),
    });
    expect(expired.ok).toBe(false);

    const good = await verifyPhoneOtp('9876543210', '654321', { store, now });
    expect(good.ok).toBe(true);
    if (good.ok) {
      expect(verifyPhoneToken(good.token)).toBe('+919876543210');
      expect(verifyPhoneToken(`${good.token}tamper`)).toBeNull();
    }
  });
});

describe('Rate limiting per user (phone) and per IP', () => {
  it('allows up to 5 complaints per phone per day and blocks the 6th with Retry-After', () => {
    const limiter = createInMemoryRateLimiter();
    const dayMs = 24 * 60 * 60 * 1000;
    const now = new Date('2026-12-17T12:00:00Z');

    for (let i = 0; i < MAX_COMPLAINTS_PER_PHONE_PER_DAY; i++) {
      const res = limiter.consume('phone:hash1', MAX_COMPLAINTS_PER_PHONE_PER_DAY, dayMs, now);
      expect(res.allowed).toBe(true);
    }

    const blocked = limiter.consume('phone:hash1', MAX_COMPLAINTS_PER_PHONE_PER_DAY, dayMs, now);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // Different phone or next day is allowed
    const otherPhone = limiter.consume('phone:hash2', MAX_COMPLAINTS_PER_PHONE_PER_DAY, dayMs, now);
    expect(otherPhone.allowed).toBe(true);

    const nextDay = limiter.consume(
      'phone:hash1',
      MAX_COMPLAINTS_PER_PHONE_PER_DAY,
      dayMs,
      new Date(now.getTime() + dayMs + 1000),
    );
    expect(nextDay.allowed).toBe(true);
  });
});

describe('Duplicate detection, supporter deduplication, and priority boost', () => {
  it('detects similar open complaints in the same village & category within 30 days and supports them', () => {
    const now = new Date('2026-12-17T12:00:00Z');
    const existing = [
      {
        public_code: 'GS-2026-000001',
        category_id: '30000000-0000-4000-8000-000000000002',
        jurisdiction_id: '10000000-0000-4000-8000-000000001001',
        title: 'Handpump repair near primary school',
        description: 'Handpump near primary school has no water.',
        status: 'open',
        supporter_count: 1,
        created_at: subDays(now, 3),
      },
      {
        public_code: 'GS-2026-000099',
        category_id: '30000000-0000-4000-8000-000000000002',
        jurisdiction_id: '10000000-0000-4000-8000-000000001001',
        title: 'Old resolved pump',
        description: 'Handpump near primary school has no water.',
        status: 'resolved',
        supporter_count: 4,
        created_at: subDays(now, 2),
      },
      {
        public_code: 'GS-2026-000088',
        category_id: '30000000-0000-4000-8000-000000000002',
        jurisdiction_id: '10000000-0000-4000-8000-000000001002', // different village
        title: 'Different village pump',
        description: 'Handpump near primary school has no water.',
        status: 'open',
        supporter_count: 1,
        created_at: subDays(now, 2),
      },
    ];

    const matches = findDuplicateComplaints(
      {
        villageId: '10000000-0000-4000-8000-000000001001',
        categoryId: '30000000-0000-4000-8000-000000000002',
        description: 'Primary school handpump has no water for days',
        now,
      },
      existing,
    );

    expect(matches).toHaveLength(1);
    expect(matches[0]?.public_code).toBe('GS-2026-000001');

    // Supporting existing complaint increments supporter_count once per verified phone
    const firstSupport = supportExistingCitizenGrievance({
      publicCode: 'GS-2026-000001',
      supporterPhone: '+919876543210',
    });
    expect(firstSupport.already_supported).toBe(false);
    expect(firstSupport.supporter_count).toBe(2);

    const repeatSupport = supportExistingCitizenGrievance({
      publicCode: 'GS-2026-000001',
      supporterPhone: '+919876543210',
    });
    expect(repeatSupport.already_supported).toBe(true);
    expect(repeatSupport.supporter_count).toBe(2);

    // Higher supporter count increases escalation priority score
    const singlePriority = computeEscalationPriorityScore(
      { supporter_count: 1, due_at: subDays(now, 1) },
      now,
    );
    const boostedPriority = computeEscalationPriorityScore(
      { supporter_count: 5, due_at: subDays(now, 1) },
      now,
    );
    expect(boostedPriority).toBeGreaterThan(singlePriority);
  });
});

describe('Upload MIME/size validation & CSRF guard', () => {
  it('allows small JPEG/PNG/WebP data URLs and rejects SVG XSS or oversized files', () => {
    const validPng = `data:image/png;base64,${Buffer.from('fake-png-bytes').toString('base64')}`;
    expect(validatePhotoDataUrl(validPng).ok).toBe(true);

    const svgXss = `data:image/svg+xml;base64,${Buffer.from('<svg onload="alert(1)"/>').toString('base64')}`;
    expect(validatePhotoDataUrl(svgXss).ok).toBe(false);

    const huge = `data:image/jpeg;base64,${Buffer.alloc(350 * 1024, 1).toString('base64')}`;
    expect(validatePhotoDataUrl(huge).ok).toBe(false);
  });

  it('blocks cross-origin POST requests while allowing same-origin POST requests', () => {
    const crossOriginReq = new Request('http://localhost:3000/api/grievances', {
      method: 'POST',
      headers: { host: 'localhost:3000', origin: 'https://evil.example' },
    });
    expect(checkSameOriginCsrf(crossOriginReq)?.status).toBe(403);

    const sameOriginReq = new Request('http://localhost:3000/api/grievances', {
      method: 'POST',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
    });
    expect(checkSameOriginCsrf(sameOriginReq)).toBeNull();
  });
});

describe('Abuse flagging & moderation exclusion rule', () => {
  it('excludes flagged complaints from Pending Too Long and media alerts until cleared by an admin', async () => {
    const superAdmin = FICTIONAL_STAFF_PERSONAS['super-admin']!;
    const mediaStore = createInMemoryMediaAlertStore();
    const filedAt = new Date('2026-06-01T00:00:00Z');

    // 1. Flag GS-2026-000002 (which is at public_disclosure)
    const flagged = flagCitizenGrievance({
      publicCode: 'GS-2026-000002',
      actorId: superAdmin.profileId,
      reason: 'Suspected duplicate spam report pending verification',
    });
    expect(flagged.moderation_status).toBe('flagged');
    expect(listModerationQueue().some((i) => i.public_code === 'GS-2026-000002')).toBe(true);

    // Excluded from public Pending Too Long board
    const pendingWhileFlagged = await listPublicPendingTooLong();
    expect(pendingWhileFlagged.some((i) => i.public_code === 'GS-2026-000002')).toBe(false);

    // Excluded from media alert creation AND approval dispatch
    await expect(
      processPublicDisclosureMediaAlert(
        {
          grievanceId: 'g-flagged',
          publicCode: 'GS-2026-000002',
          status: 'public_disclosure',
          moderationStatus: 'flagged',
          currentLevel: 6,
          categoryName: 'Road Damage',
          mandalName: 'Kothapalle Mandal',
          districtName: 'Nallamala Valley District',
          filedAt,
          escalationHistory: [],
          consentPublicIdentity: false,
        },
        { store: mediaStore },
      ),
    ).rejects.toMatchObject({ code: 'MODERATION_EXCLUDED' });

    await expect(
      approveAndSendMediaAlert(mediaStore, 'any-id', superAdmin.profileId, {
        moderationStatus: 'flagged',
      }),
    ).rejects.toBeInstanceOf(MediaAlertError);

    // 2. Admin clears GS-2026-000002 -> restored to Pending Too Long & allowed for media alerts
    const cleared = moderateGrievanceItem('GS-2026-000002', superAdmin, {
      decision: 'clear',
      note: 'Verified genuine culvert washout',
    });
    expect(cleared.moderation_status).toBe('cleared');

    const pendingAfterClear = await listPublicPendingTooLong();
    expect(pendingAfterClear.some((i) => i.public_code === 'GS-2026-000002')).toBe(true);

    const mediaAfterClear = await processPublicDisclosureMediaAlert(
      {
        grievanceId: 'g-cleared',
        publicCode: 'GS-2026-000002',
        status: 'public_disclosure',
        moderationStatus: 'cleared',
        currentLevel: 6,
        categoryName: 'Road Damage',
        mandalName: 'Kothapalle Mandal',
        districtName: 'Nallamala Valley District',
        filedAt,
        escalationHistory: [],
        consentPublicIdentity: false,
      },
      { store: mediaStore, requiresApproval: true, autoApproveInDemo: false },
    );
    expect(mediaAfterClear.outcome).toBe('draft_created');
  });
});
