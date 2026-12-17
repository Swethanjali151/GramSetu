import { ArrowUpRight, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { Badge, Breadcrumbs, Card, EmptyState } from '@/components/ui';
import { DEFAULT_LOCALE, isLocale, type Locale } from '@/lib/i18n/locales';
import {
  listPublicPendingTooLong,
  type PendingDisclosureItem,
} from '@/server/grievance-repository';

function getCategoryLabel(item: PendingDisclosureItem, locale: Locale): string {
  if (locale === 'te') return item.category_name_te;
  if (locale === 'hi') return item.category_name_hi;
  return item.category_name_en;
}

export default async function PendingTooLongPage() {
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const t = await getTranslations('pending');
  const tCommon = await getTranslations('common');

  const items = await listPublicPendingTooLong();

  return (
    <main id="main-content" className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-8 sm:py-12">
      <Breadcrumbs
        items={[{ label: tCommon('backHome'), href: '/' }, { label: tCommon('pendingLink') }]}
      />

      <Card padding="lg" className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="type-32 text-ink">{t('pageTitle')}</h1>
          <p className="type-16 max-w-[65ch] text-muted">{t('subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-accent/40 bg-accent-soft px-4 py-3 text-sm font-medium text-ink">
          <span>{t('privacyBanner')}</span>
          <Link href="/explainer" className="font-semibold text-accent underline">
            {tCommon('explainerLink')}
          </Link>
        </div>
      </Card>

      {items.length === 0 ? (
        <EmptyState
          icon={<ShieldAlert className="h-6 w-6" aria-hidden="true" />}
          title={t('emptyState')}
        />
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((item) => (
            <Card
              key={item.public_code}
              className="flex flex-col gap-3 transition-shadow duration-150 hover:shadow-md sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex flex-col gap-1">
                <Link
                  href={`/track?code=${encodeURIComponent(item.public_code)}`}
                  className="inline-flex items-center gap-1 text-lg font-semibold text-brand underline hover:text-brand-hover tabular-nums"
                >
                  <span>{item.public_code}</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <p className="type-16 font-semibold text-ink">{getCategoryLabel(item, locale)}</p>
                <p className="type-14 text-muted">
                  {t('colMandal')}: {item.mandal_name}, {item.district_name}
                </p>
              </div>
              <div className="flex flex-col items-start gap-1.5 sm:items-end">
                <Badge tone="danger">
                  <span className="tabular-nums">
                    {tCommon('daysOverdue', { count: item.days_overdue })}
                  </span>
                </Badge>
                <span className="text-sm font-medium text-muted tabular-nums">
                  {t('colLevel')}: {tCommon('levelLabel', { level: item.current_level })}
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </main>
  );
}
