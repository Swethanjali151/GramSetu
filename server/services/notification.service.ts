import { dispatchNotification } from '@/server/notifications';

export interface OfficerNotificationPayload {
  complaintId: string;
  publicCode?: string;
  officerId: string;
  level: number;
  channel: 'in_app' | 'sms_stub' | 'email_stub';
}

/**
 * Delegates officer assignment notifications to the unified notifications service.
 */
export async function sendOfficerNotification(
  payload: OfficerNotificationPayload,
): Promise<{ delivered: boolean; payload: OfficerNotificationPayload }> {
  await dispatchNotification({
    kind: 'officer_assigned',
    recipientId: payload.officerId,
    recipientRole: 'officer',
    grievanceId: payload.complaintId,
    publicCode: payload.publicCode ?? payload.complaintId,
    level: payload.level,
  });

  return {
    delivered: true,
    payload,
  };
}
