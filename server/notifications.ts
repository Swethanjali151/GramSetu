import { z } from 'zod';

export type CitizenNotificationEvent =
  | 'citizen_received'
  | 'citizen_assigned'
  | 'citizen_status_update'
  | 'citizen_escalated'
  | 'citizen_resolved';

export type OfficerNotificationEvent =
  | 'officer_assigned'
  | 'officer_reminder_50'
  | 'officer_reminder_90'
  | 'officer_escalated_to_you';

export type NotificationEventKind = CitizenNotificationEvent | OfficerNotificationEvent;

export interface InAppNotification {
  id: string;
  recipient_id: string;
  recipient_role: 'citizen' | 'officer' | 'dept_admin' | 'super_admin';
  grievance_id: string;
  public_code: string;
  kind: NotificationEventKind;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

export interface DeliveryReceipt {
  channel: 'in_app' | 'email' | 'sms_mock' | 'whatsapp_mock';
  recipient: string;
  status: 'sent' | 'mocked' | 'skipped' | 'failed';
  providerMessageId?: string;
}

export interface EmailPayload {
  to: string;
  subject: string;
  text: string;
}

export interface EmailProvider {
  sendEmail(payload: EmailPayload): Promise<DeliveryReceipt>;
}

export interface SmsWhatsappProvider {
  readonly providerName: string;
  sendSms(phone: string, text: string): Promise<DeliveryReceipt>;
  sendWhatsapp(phone: string, text: string): Promise<DeliveryReceipt>;
}

export const notificationInputSchema = z.object({
  kind: z.enum([
    'citizen_received',
    'citizen_assigned',
    'citizen_status_update',
    'citizen_escalated',
    'citizen_resolved',
    'officer_assigned',
    'officer_reminder_50',
    'officer_reminder_90',
    'officer_escalated_to_you',
  ]),
  recipientId: z.string().min(1),
  recipientRole: z.enum(['citizen', 'officer', 'dept_admin', 'super_admin']),
  recipientEmail: z.string().email().optional().nullable(),
  recipientPhone: z.string().min(6).max(20).optional().nullable(),
  grievanceId: z.string().min(1),
  publicCode: z.string().min(1),
  officerDesignation: z.string().optional(),
  level: z.number().int().min(1).max(6).optional(),
  statusLabel: z.string().optional(),
  note: z.string().optional(),
});

export type DispatchNotificationInput = z.infer<typeof notificationInputSchema>;

/**
 * Resend REST API email adapter.
 * Falls back cleanly to 'skipped' when RESEND_API_KEY is not configured.
 */
export function createResendEmailProvider(options?: {
  apiKey?: string;
  fromEmail?: string;
  fetchImpl?: typeof fetch;
}): EmailProvider {
  const apiKey = options?.apiKey ?? process.env.RESEND_API_KEY;
  const fromEmail =
    options?.fromEmail ?? process.env.RESEND_FROM_EMAIL ?? 'GramSetu <noreply@gramsetu.example>';
  const fetchFn = options?.fetchImpl ?? fetch;

  return {
    async sendEmail(payload) {
      if (!apiKey) {
        return {
          channel: 'email',
          recipient: payload.to,
          status: 'skipped',
        };
      }

      try {
        const res = await fetchFn('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [payload.to],
            subject: payload.subject,
            text: payload.text,
          }),
        });

        if (!res.ok) {
          return {
            channel: 'email',
            recipient: payload.to,
            status: 'failed',
          };
        }

        const data = (await res.json().catch(() => ({}))) as { id?: string };
        return {
          channel: 'email',
          recipient: payload.to,
          status: 'sent',
          providerMessageId: data.id,
        };
      } catch {
        return {
          channel: 'email',
          recipient: payload.to,
          status: 'failed',
        };
      }
    },
  };
}

/**
 * Clearly stubbed SMS & WhatsApp mock provider for hackathon demo use.
 * Records deterministic mock delivery receipts without calling paid telecom gateways.
 */
export class MockSmsWhatsappProvider implements SmsWhatsappProvider {
  readonly providerName = 'MockSmsWhatsappProvider (Demo Stub)';
  readonly sentLog: Array<{ channel: 'sms_mock' | 'whatsapp_mock'; phone: string; text: string }> =
    [];

  async sendSms(phone: string, text: string): Promise<DeliveryReceipt> {
    this.sentLog.push({ channel: 'sms_mock', phone, text });
    return {
      channel: 'sms_mock',
      recipient: phone,
      status: 'mocked',
      providerMessageId: `mock-sms-${this.sentLog.length}`,
    };
  }

  async sendWhatsapp(phone: string, text: string): Promise<DeliveryReceipt> {
    this.sentLog.push({ channel: 'whatsapp_mock', phone, text });
    return {
      channel: 'whatsapp_mock',
      recipient: phone,
      status: 'mocked',
      providerMessageId: `mock-wa-${this.sentLog.length}`,
    };
  }
}

export interface NotificationStore {
  saveNotification(item: InAppNotification): Promise<void>;
  listForRecipient(recipientId?: string): Promise<InAppNotification[]>;
  markRead(notificationId: string, recipientId?: string): Promise<InAppNotification | null>;
}

export function createInMemoryNotificationStore(seed = false): NotificationStore {
  const items: InAppNotification[] = seed
    ? [
        {
          id: 'notif-sample-1',
          recipient_id: '11111111-aaaa-4aaa-8aaa-000000000001',
          recipient_role: 'officer',
          grievance_id: 'g-1',
          public_code: 'GS-2026-000001',
          kind: 'officer_assigned',
          title: 'New assignment: GS-2026-000001',
          body: 'Grievance GS-2026-000001 has been assigned to your Level 1 queue.',
          read_at: null,
          created_at: new Date().toISOString(),
        },
        {
          id: 'notif-sample-2',
          recipient_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
          recipient_role: 'citizen',
          grievance_id: 'g-1',
          public_code: 'GS-2026-000001',
          kind: 'citizen_assigned',
          title: 'Officer assigned: GS-2026-000001',
          body: 'Your complaint GS-2026-000001 is assigned to Village Water Technician (Fictional).',
          read_at: null,
          created_at: new Date().toISOString(),
        },
      ]
    : [];

  return {
    async saveNotification(item) {
      items.unshift(item);
    },
    async listForRecipient(recipientId) {
      if (!recipientId) return [...items];
      return items.filter((n) => n.recipient_id === recipientId);
    },
    async markRead(notificationId, recipientId) {
      const target = items.find(
        (n) => n.id === notificationId && (!recipientId || n.recipient_id === recipientId),
      );
      if (!target) return null;
      target.read_at = new Date().toISOString();
      return { ...target };
    },
  };
}

export function getNotificationCentreStore(): NotificationStore {
  const globalObj = globalThis as typeof globalThis & {
    __gramsetuNotificationStore?: NotificationStore;
  };
  if (!globalObj.__gramsetuNotificationStore) {
    globalObj.__gramsetuNotificationStore = createInMemoryNotificationStore(true);
  }
  return globalObj.__gramsetuNotificationStore;
}

function formatNotificationContent(input: DispatchNotificationInput): {
  title: string;
  body: string;
} {
  const code = input.publicCode;
  switch (input.kind) {
    case 'citizen_received':
      return {
        title: `Complaint received: ${code}`,
        body: `Your complaint ${code} has been recorded by GramSetu.`,
      };
    case 'citizen_assigned':
      return {
        title: `Officer assigned: ${code}`,
        body: `Your complaint ${code} is assigned to ${input.officerDesignation ?? 'a Level 1 officer'}.`,
      };
    case 'citizen_status_update':
      return {
        title: `Status update: ${code}`,
        body: `Complaint ${code} status is now '${input.statusLabel ?? 'updated'}'.${input.note ? ` Note: ${input.note}` : ''}`,
      };
    case 'citizen_escalated':
      return {
        title: `Complaint escalated: ${code}`,
        body: `Your complaint ${code} moved automatically to Level ${input.level ?? 2} because the previous deadline passed.`,
      };
    case 'citizen_resolved':
      return {
        title: `Complaint resolved: ${code}`,
        body: `Complaint ${code} has been marked resolved. You may confirm or reopen it within 15 days.`,
      };
    case 'officer_assigned':
      return {
        title: `New assignment: ${code}`,
        body: `Grievance ${code} has been assigned to you at Level ${input.level ?? 1}.`,
      };
    case 'officer_reminder_50':
      return {
        title: `50% SLA reminder: ${code}`,
        body: `Half of the Level ${input.level ?? 1} resolution window for ${code} has elapsed.`,
      };
    case 'officer_reminder_90':
      return {
        title: `90% SLA urgent reminder: ${code}`,
        body: `90% of the Level ${input.level ?? 1} resolution window for ${code} has elapsed. Action is due soon.`,
      };
    case 'officer_escalated_to_you':
      return {
        title: `Escalated to you: ${code}`,
        body: `Grievance ${code} has been escalated to your Level ${input.level ?? 2} queue.`,
      };
  }
}

export interface DispatchOptions {
  store?: NotificationStore;
  emailProvider?: EmailProvider;
  smsWhatsappProvider?: SmsWhatsappProvider;
  now?: Date;
}

/**
 * Dispatches a citizen or officer notification to:
 * 1. In-app Notification Centre
 * 2. Resend Email (when recipientEmail & RESEND_API_KEY are configured)
 * 3. Stubbed SMS & WhatsApp Mock Provider (when recipientPhone is provided)
 */
export async function dispatchNotification(
  rawInput: DispatchNotificationInput,
  options: DispatchOptions = {},
): Promise<{
  notification: InAppNotification;
  deliveries: DeliveryReceipt[];
}> {
  const input = notificationInputSchema.parse(rawInput);
  const store = options.store ?? getNotificationCentreStore();
  const emailProvider = options.emailProvider ?? createResendEmailProvider();
  const smsWhatsapp = options.smsWhatsappProvider ?? new MockSmsWhatsappProvider();
  const now = options.now ?? new Date();

  const { title, body } = formatNotificationContent(input);

  const notification: InAppNotification = {
    id: `notif-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
    recipient_id: input.recipientId,
    recipient_role: input.recipientRole,
    grievance_id: input.grievanceId,
    public_code: input.publicCode,
    kind: input.kind,
    title,
    body,
    read_at: null,
    created_at: now.toISOString(),
  };

  await store.saveNotification(notification);

  const deliveries: DeliveryReceipt[] = [
    {
      channel: 'in_app',
      recipient: input.recipientId,
      status: 'sent',
      providerMessageId: notification.id,
    },
  ];

  if (input.recipientEmail) {
    deliveries.push(
      await emailProvider.sendEmail({
        to: input.recipientEmail,
        subject: title,
        text: body,
      }),
    );
  }

  if (input.recipientPhone) {
    deliveries.push(await smsWhatsapp.sendSms(input.recipientPhone, `${title} — ${body}`));
    deliveries.push(await smsWhatsapp.sendWhatsapp(input.recipientPhone, `${title} — ${body}`));
  }

  return { notification, deliveries };
}
