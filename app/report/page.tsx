import { redirect } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { ReportFlow } from '@/components/ReportFlow';
import { Breadcrumbs, Card } from '@/components/ui';
import { DEFAULT_LOCALE, isLocale } from '@/lib/i18n/locales';
import { resolveSessionUser } from '@/server/auth-session';
import { listVillages } from '@/server/grievance-repository';

export default async function ReportPage() {
  const user = await resolveSessionUser();
  if (!user) {
    redirect('/login?next=/report');
  }

  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const t = await getTranslations('report');
  const tCommon = await getTranslations('common');
  const villages = listVillages();

  return (
    <main id="main-content" className="mx-auto flex max-w-2xl flex-col px-4 py-8 sm:py-12">
      <Breadcrumbs items={[{ label: tCommon('backHome'), href: '/' }, { label: t('pageTitle') }]} />
      <Card padding="lg">
        <h1 className="type-32 mb-6 text-ink">{t('pageTitle')}</h1>
        <ReportFlow
          locale={locale}
          villages={villages}
          currentUser={{
            id: user.id,
            fullName: user.fullName,
            phone: user.phone,
            villageId: user.villageId,
            consentPublicIdentity: user.consentPublicIdentity,
          }}
        />
      </Card>
    </main>
  );
}
