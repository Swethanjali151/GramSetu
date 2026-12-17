import { redirect } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { MyComplaintsClient } from '@/components/MyComplaintsClient';
import { Breadcrumbs, Card } from '@/components/ui';
import { DEFAULT_LOCALE, isLocale } from '@/lib/i18n/locales';
import { resolveSessionUser } from '@/server/auth-session';
import { listCitizenOwnGrievances } from '@/server/grievance-repository';

export default async function MyComplaintsPage() {
  const user = await resolveSessionUser();
  if (!user) {
    redirect('/login?next=/my-complaints');
  }

  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const t = await getTranslations('myComplaints');
  const tCommon = await getTranslations('common');
  const complaints = await listCitizenOwnGrievances(user);

  return (
    <main id="main-content" className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-8 sm:py-12">
      <Breadcrumbs items={[{ label: tCommon('backHome'), href: '/' }, { label: t('pageTitle') }]} />

      <Card padding="lg">
        <h1 className="type-32 text-ink">{t('pageTitle')}</h1>
        <p className="type-14 mt-1.5 text-muted">{t('pageSubtitle', { name: user.fullName })}</p>
      </Card>

      <MyComplaintsClient locale={locale} complaints={complaints} />
    </main>
  );
}
