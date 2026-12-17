import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { AdminDashboardClient } from '@/components/AdminDashboardClient';
import { Breadcrumbs, Card } from '@/components/ui';
import { getDashboardPathForRole } from '@/lib/auth/token';
import { FICTIONAL_CATEGORIES, FICTIONAL_OFFICERS } from '@/lib/data/fictional-seed';
import { resolveSessionUser } from '@/server/auth-session';
import { getStaffWorkspaceStore } from '@/server/staff-service';

export default async function AdminPage() {
  const user = await resolveSessionUser();
  if (!user) {
    redirect('/login?next=/admin');
  }
  if (user.role !== 'dept_admin' && user.role !== 'super_admin') {
    redirect(getDashboardPathForRole(user.role));
  }

  const tCommon = await getTranslations('common');
  const tHome = await getTranslations('home');

  const store = getStaffWorkspaceStore();
  const grievances = Array.from(store.grievances.values()).map((g) => ({
    id: g.id,
    public_code: g.public_code,
    title: g.title,
  }));
  const officers = FICTIONAL_OFFICERS.map((o) => ({
    id: o.id,
    designation: o.designation,
  }));
  const categories = FICTIONAL_CATEGORIES.map((c) => ({
    id: c.id,
    name: c.name_en,
  }));

  return (
    <main
      id="main-content"
      className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-12"
    >
      <Breadcrumbs
        items={[{ label: tCommon('backHome'), href: '/' }, { label: tHome('adminLink') }]}
      />
      <Card padding="lg">
        <h1 className="type-32 text-ink">Admin &amp; Analytics Console</h1>
        <p className="type-14 mt-1.5 max-w-[65ch] text-muted">
          Manage officer assignments, configure per-category SLA durations, moderate flagged items,
          and monitor department expenditure and village bottlenecks.
        </p>
      </Card>
      <AdminDashboardClient officers={officers} grievances={grievances} categories={categories} />
    </main>
  );
}
