import { NextResponse } from 'next/server';
import { getNotificationCentreStore } from '@/server/notifications';

export async function PATCH(
  _request: Request,
  context: { params: { id: string } },
) {
  const updated = await getNotificationCentreStore().markRead(context.params.id);
  if (!updated) {
    return NextResponse.json({ error: 'Notification not found' }, { status: 404 });
  }
  return NextResponse.json({ notification: updated });
}
