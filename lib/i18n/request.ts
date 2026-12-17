import { cookies } from 'next/headers';
import { getRequestConfig } from 'next-intl/server';
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE_NAME, type Locale } from './locales';

export default getRequestConfig(async () => {
  const cookieStore = cookies();
  const cookieLocale = cookieStore.get(LOCALE_COOKIE_NAME)?.value;
  const envDefault = process.env.NEXT_PUBLIC_DEFAULT_LOCALE;

  const fallback: Locale = isLocale(envDefault) ? envDefault : DEFAULT_LOCALE;
  const locale: Locale = isLocale(cookieLocale) ? cookieLocale : fallback;

  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
