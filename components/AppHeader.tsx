import { getLocale, getTranslations } from 'next-intl/server';
import { AppHeaderNavClient } from '@/components/AppHeaderNavClient';
import { DEFAULT_LOCALE, isLocale } from '@/lib/i18n/locales';
import { resolveSessionUser } from '@/server/auth-session';

export async function AppHeader() {
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const tCommon = await getTranslations('common');
  const tHome = await getTranslations('home');
  const tUi = await getTranslations('ui');
  const tAuth = await getTranslations('auth');
  const user = await resolveSessionUser();

  const isStaff =
    user?.role === 'officer' || user?.role === 'dept_admin' || user?.role === 'super_admin';

  const navLinks = [
    { href: '/report', label: tHome('submitButton') },
    ...(!isStaff ? [{ href: '/my-complaints', label: tAuth('myComplaintsLink') }] : []),
    { href: '/track', label: tHome('trackButton') },
    { href: '/pending', label: tCommon('pendingLink') },
    ...(isStaff ? [{ href: '/officer', label: tHome('officerLink') }] : []),
    ...(user?.role === 'dept_admin' || user?.role === 'super_admin'
      ? [{ href: '/admin', label: tHome('adminLink') }]
      : []),
  ];

  return (
    <AppHeaderNavClient
      appName={tCommon('appName')}
      locale={locale}
      languageLabel={tCommon('languageLabel')}
      notificationsLabel={tUi('notificationsLink')}
      navLinks={navLinks}
      user={user ? { fullName: user.fullName, role: user.role } : null}
    />
  );
}
