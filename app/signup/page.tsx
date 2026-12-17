import { redirect } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { AuthFlow } from '@/components/AuthFlow';
import { Breadcrumbs, Card } from '@/components/ui';
import { getDashboardPathForRole } from '@/lib/auth/token';
import { DEFAULT_LOCALE, isLocale } from '@/lib/i18n/locales';
import { resolveSessionUser } from '@/server/auth-session';
import { listVillages } from '@/server/grievance-repository';

export default async function SignupPage({
  searchParams,
}: {
  searchParams: { next?: string };
}) {
  const user = await resolveSessionUser();
  if (user) {
    redirect(searchParams.next || getDashboardPathForRole(user.role));
  }

  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const t = await getTranslations('auth');
  const tCommon = await getTranslations('common');
  const villages = listVillages();

  return (
    <main id="main-content" className="mx-auto flex max-w-lg flex-col px-4 py-8 sm:py-12">
      <Breadcrumbs items={[{ label: tCommon('backHome'), href: '/' }, { label: t('navSignup') }]} />
      <Card padding="lg">
        <h1 className="type-24 text-ink">{t('signupTitle')}</h1>
        <p className="type-14 mt-1.5 text-muted">{t('signupSubtitle')}</p>
        <div className="mt-6">
          <AuthFlow
            mode="signup"
            locale={locale}
            villages={villages}
            nextPath={searchParams.next}
            allowDemoQuickLogin={process.env.NODE_ENV !== 'production'}
          />
        </div>
      </Card>
    </main>
  );
}
