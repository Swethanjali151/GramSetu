import { Bell } from 'lucide-react';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Badge, Breadcrumbs, Card, EmptyState } from '@/components/ui';
import { resolveSessionUser } from '@/server/auth-session';
import { getNotificationCentreStore } from '@/server/notifications';

export default async function NotificationsPage() {
  const user = await resolveSessionUser();
  if (!user) {
    redirect('/login?next=/notifications');
  }

  const tCommon = await getTranslations('common');
  const tUi = await getTranslations('ui');
  const items = await getNotificationCentreStore().listForRecipient(
    user.role === 'super_admin' ? undefined : user.id,
  );

  return (
    <main id="main-content" className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8 sm:py-12">
      <Breadcrumbs
        items={[{ label: tCommon('backHome'), href: '/' }, { label: tUi('notificationsLink') }]}
      />

      <Card padding="lg">
        <h1 className="type-32 text-ink">In-App Notification Centre</h1>
        <p className="type-14 mt-1.5 text-muted">
          Citizen and officer status alerts mirrored alongside email and SMS/WhatsApp logs.
        </p>
      </Card>

      {items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" aria-hidden="true" />}
          title="No notifications yet"
          description="Updates appear here when grievances are assigned, resolved, or escalated."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <li key={item.id}>
              <Card className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge tone="brand">{item.recipient_role}</Badge>
                    <span className="text-sm font-semibold text-ink tabular-nums">
                      {item.public_code}
                    </span>
                  </div>
                  <span className="text-sm text-muted tabular-nums">
                    {new Date(item.created_at).toLocaleString()}
                  </span>
                </div>
                <p className="text-base font-semibold text-ink">{item.title}</p>
                <p className="text-sm text-muted">{item.body}</p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
