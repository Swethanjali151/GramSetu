import { describe, expect, it, vi } from 'vitest';
import {
  approveAndSendMediaAlert,
  buildFactualMediaPressNote,
  createInMemoryMediaAlertStore,
  MediaAlertError,
  processPublicDisclosureMediaAlert,
} from '@/server/mediaAlert';
import {
  createInMemoryNotificationStore,
  createResendEmailProvider,
  dispatchNotification,
  MockSmsWhatsappProvider,
  type CitizenNotificationEvent,
  type OfficerNotificationEvent,
} from '@/server/notifications';

describe('notifications service (in-app, Resend email, mock SMS/WhatsApp)', () => {
  it('supports all citizen and officer notification events and mirrors them in-app + mock SMS/WhatsApp', async () => {
    const store = createInMemoryNotificationStore(false);
    const smsWhatsapp = new MockSmsWhatsappProvider();
    const sentEmails: string[] = [];

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'resend-msg-1' }),
    }) as unknown as typeof fetch;

    const emailProvider = createResendEmailProvider({
      apiKey: 're_test_dummy_key',
      fromEmail: 'GramSetu <noreply@example.test>',
      fetchImpl: mockFetch,
    });

    const citizenEvents: CitizenNotificationEvent[] = [
      'citizen_received',
      'citizen_assigned',
      'citizen_status_update',
      'citizen_escalated',
      'citizen_resolved',
    ];
    const officerEvents: OfficerNotificationEvent[] = [
      'officer_assigned',
      'officer_reminder_50',
      'officer_reminder_90',
      'officer_escalated_to_you',
    ];

    for (const kind of citizenEvents) {
      const res = await dispatchNotification(
        {
          kind,
          recipientId: 'citizen-1',
          recipientRole: 'citizen',
          recipientEmail: 'citizen1@example.test',
          recipientPhone: '+919000000001',
          grievanceId: 'g-1',
          publicCode: 'GS-2026-000001',
          officerDesignation: 'Mandal Water Engineer (Fictional)',
          level: 2,
          statusLabel: 'in_progress',
        },
        { store, emailProvider, smsWhatsappProvider: smsWhatsapp },
      );
      expect(res.deliveries.map((d) => d.channel)).toEqual([
        'in_app',
        'email',
        'sms_mock',
        'whatsapp_mock',
      ]);
      sentEmails.push(res.notification.title);
    }

    for (const kind of officerEvents) {
      await dispatchNotification(
        {
          kind,
          recipientId: 'officer-1',
          recipientRole: 'officer',
          recipientEmail: 'officer1@example.test',
          recipientPhone: '+919000000002',
          grievanceId: 'g-1',
          publicCode: 'GS-2026-000001',
          level: 2,
        },
        { store, emailProvider, smsWhatsappProvider: smsWhatsapp },
      );
    }

    expect(sentEmails).toHaveLength(5);
    expect(mockFetch).toHaveBeenCalledTimes(9);
    expect(smsWhatsapp.sentLog).toHaveLength(18); // 9 SMS + 9 WhatsApp mocks

    const citizenInbox = await store.listForRecipient('citizen-1');
    expect(citizenInbox).toHaveLength(5);
    const read = await store.markRead(citizenInbox[0]!.id, 'citizen-1');
    expect(read?.read_at).not.toBeNull();
  });

  it('skips Resend email gracefully when RESEND_API_KEY is unset', async () => {
    const emailProvider = createResendEmailProvider({ apiKey: '' });
    const receipt = await emailProvider.sendEmail({
      to: 'test@example.test',
      subject: 'Hello',
      text: 'Body',
    });
    expect(receipt.status).toBe('skipped');
  });
});

describe('mediaAlert service (factual template, privacy, opted-in, approval, rate limit)', () => {
  const filedAt = new Date('2026-06-01T00:00:00Z');
  const now = new Date('2026-12-17T00:00:00Z');

  it('rejects triggering media alerts before public_disclosure', async () => {
    const store = createInMemoryMediaAlertStore();
    await expect(
      processPublicDisclosureMediaAlert(
        {
          grievanceId: 'g-open',
          publicCode: 'GS-2026-000099',
          status: 'open',
          currentLevel: 3,
          categoryName: 'Road Damage',
          mandalName: 'Kothapalle Mandal',
          districtName: 'Nallamala Valley District',
          filedAt,
          escalationHistory: [],
          consentPublicIdentity: false,
          citizenName: 'Sita Devi',
        },
        { store, now },
      ),
    ).rejects.toBeInstanceOf(MediaAlertError);
  });

  it('leaks NO citizen personal data when consentPublicIdentity is false, and includes name when true', () => {
    const hiddenNote = buildFactualMediaPressNote({
      publicCode: 'GS-2026-000002',
      categoryName: 'Road Damage',
      mandalName: 'Kothapalle Mandal',
      districtName: 'Nallamala Valley District',
      filedAt,
      daysPending: 199,
      escalationHistory: [
        { fromLevel: 1, toLevel: 2, date: new Date('2026-06-08T00:00:00Z') },
        { fromLevel: 5, toLevel: 6, date: new Date('2026-11-17T00:00:00Z') },
      ],
      trackingUrl: 'https://gramsetu.example/track?code=GS-2026-000002',
      consentPublicIdentity: false,
      citizenName: 'Confidential Citizen Name',
    });

    expect(hiddenNote).not.toContain('Confidential Citizen Name');
    expect(hiddenNote).toContain('Citizen identity withheld');
    expect(hiddenNote).toContain('Road Damage');
    expect(hiddenNote).toContain('Kothapalle Mandal, Nallamala Valley District');
    expect(hiddenNote).toContain('Date Filed: 2026-06-01');
    expect(hiddenNote).toContain('Days Pending: 199');
    expect(hiddenNote).toContain('Level 1 to Level 2: 2026-06-08');
    expect(hiddenNote).toContain('https://gramsetu.example/track?code=GS-2026-000002');

    const consentedNote = buildFactualMediaPressNote({
      publicCode: 'GS-2026-000002',
      categoryName: 'Road Damage',
      mandalName: 'Kothapalle Mandal',
      districtName: 'Nallamala Valley District',
      filedAt,
      daysPending: 199,
      escalationHistory: [],
      trackingUrl: 'https://gramsetu.example/track?code=GS-2026-000002',
      consentPublicIdentity: true,
      citizenName: 'Fictional Consented Citizen',
    });
    expect(consentedNote).toContain('Reporter Identity: Fictional Consented Citizen');
  });

  it('requires admin approval by default, sends only to opted_in=true contacts, deduplicates, and rate limits per day', async () => {
    const store = createInMemoryMediaAlertStore();
    const sentTo: string[] = [];
    const emailProvider = {
      async sendEmail(payload: { to: string }) {
        sentTo.push(payload.to);
        return { channel: 'email' as const, recipient: payload.to, status: 'sent' as const };
      },
    };

    // 1. Default requiresApproval = true -> creates draft, sends 0 emails
    const draftRes = await processPublicDisclosureMediaAlert(
      {
        grievanceId: 'g-disc-1',
        publicCode: 'GS-2026-000101',
        status: 'public_disclosure',
        currentLevel: 6,
        categoryName: 'Drinking Water Supply',
        mandalName: 'Kothapalle Mandal',
        districtName: 'Nallamala Valley District',
        filedAt,
        escalationHistory: [{ fromLevel: 1, toLevel: 2, date: new Date('2026-06-08T00:00:00Z') }],
        consentPublicIdentity: false,
        citizenName: 'Hidden Name',
      },
      { store, emailProvider, requiresApproval: true, autoApproveInDemo: false, now },
    );

    expect(draftRes.outcome).toBe('draft_created');
    expect(sentTo).toHaveLength(0);

    // 2. Duplicate trigger for same grievance -> skipped
    const dupRes = await processPublicDisclosureMediaAlert(
      {
        grievanceId: 'g-disc-1',
        publicCode: 'GS-2026-000101',
        status: 'public_disclosure',
        currentLevel: 6,
        categoryName: 'Drinking Water Supply',
        mandalName: 'Kothapalle Mandal',
        districtName: 'Nallamala Valley District',
        filedAt,
        escalationHistory: [],
        consentPublicIdentity: false,
      },
      { store, emailProvider, requiresApproval: true, autoApproveInDemo: false, now },
    );
    expect(dupRes.outcome).toBe('duplicate_skipped');

    // 3. Admin approves -> sends ONLY to opted_in = true contacts (2 of 3)
    const approved = await approveAndSendMediaAlert(store, draftRes.alert.id, 'admin-1', {
      emailProvider,
      dailyLimit: 2,
      now,
    });
    expect(approved.outcome).toBe('sent');
    expect(approved.alert.recipients_count).toBe(2);
    expect(sentTo).toEqual(['desk.sandesh@example.test', 'rural.dispatch@example.test']);
    expect(sentTo).not.toContain('opted.out@example.test');

    // 4. Demo auto-approve sends second grievance (count = 2), 3rd hits dailyLimit = 2
    const second = await processPublicDisclosureMediaAlert(
      {
        grievanceId: 'g-disc-2',
        publicCode: 'GS-2026-000102',
        status: 'public_disclosure',
        currentLevel: 6,
        categoryName: 'Road Damage',
        mandalName: 'Kothapalle Mandal',
        districtName: 'Nallamala Valley District',
        filedAt,
        escalationHistory: [],
        consentPublicIdentity: false,
      },
      { store, emailProvider, autoApproveInDemo: true, dailyLimit: 2, now },
    );
    expect(second.outcome).toBe('sent');

    const thirdRateLimited = await processPublicDisclosureMediaAlert(
      {
        grievanceId: 'g-disc-3',
        publicCode: 'GS-2026-000103',
        status: 'public_disclosure',
        currentLevel: 6,
        categoryName: 'Electricity Outage',
        mandalName: 'Kothapalle Mandal',
        districtName: 'Nallamala Valley District',
        filedAt,
        escalationHistory: [],
        consentPublicIdentity: false,
      },
      { store, emailProvider, autoApproveInDemo: true, dailyLimit: 2, now },
    );
    expect(thirdRateLimited.outcome).toBe('rate_limited');
    expect(sentTo).toHaveLength(4); // 2 recipients * 2 sent alerts, 0 on rate-limited 3rd
  });
});
