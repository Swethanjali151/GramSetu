import { NextResponse } from 'next/server';
import { AuthRequiredError, requireSessionUser } from '@/server/auth-session';
import { getNotificationCentreStore } from '@/server/notifications';

export async function GET(request: Request) {
  try {
    const user = await requireSessionUser();
    const { searchParams } = new URL(request.url);
    const requestedRecipientId = searchParams.get('recipientId') || undefined;
    const recipientId =
      user.role === 'super_admin' ? requestedRecipientId : user.id;
    const items = await getNotificationCentreStore().listForRecipient(recipientId);
    return NextResponse.json({ items });
  } catch (err) {
    if (err instanceof AuthRequiredError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
}
