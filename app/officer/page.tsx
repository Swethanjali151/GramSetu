import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { OfficerDashboardClient } from '@/components/OfficerDashboardClient';
import { Breadcrumbs, Card } from '@/components/ui';
import { getDashboardPathForRole } from '@/lib/auth/token';
import { FICTIONAL_CATEGORIES, FICTIONAL_JURISDICTIONS } from '@/lib/data/fictional-seed';
import { resolveSessionUser } from '@/server/auth-session';

export default async function OfficerPage() {
  const user = await resolveSessionUser();
  if (!user) {
    redirect('/login?next=/officer');
  }
  if (user.role === 'citizen') {
    redirect(getDashboardPathForRole(user.role));
  }

  const tCommon = await getTranslations('common');
  const tHome = await getTranslations('home');

  const categories = FICTIONAL_CATEGORIES.map((c) => ({ id: c.id, label: c.name_en }));
  const villages = FICTIONAL_JURISDICTIONS.filter((j) => j.type === 'village').map((v) => ({
    id: v.id,
    label: v.name,
  }));

  return (
    <main
      id="main-content"
      className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-12"
    >
      <Breadcrumbs
        items={[{ label: tCommon('backHome'), href: '/' }, { label: tHome('officerLink') }]}
      />
      <Card padding="lg">
        <h1 className="type-32 text-ink">Officer Workbench</h1>
        <p className="type-14 mt-1.5 max-w-[65ch] text-muted">
          Review jurisdiction-assigned grievances sorted by deadline, inspect SLA urgency, and log
          verified resolution photos and INR expenditure.
        </p>
      </Card>
      <OfficerDashboardClient categories={categories} villages={villages} />
    </main>
  );
}
