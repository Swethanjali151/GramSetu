'use client';

import { ArrowRight, Camera, FilePlus2, Inbox } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Badge, buttonClasses, Card, EmptyState } from '@/components/ui';
import { formatInrCurrency } from '@/lib/format/currency';
import type { Locale } from '@/lib/i18n/locales';
import type { PublicGrievanceView } from '@/server/grievance-repository';

interface MyComplaintsClientProps {
  locale: Locale;
  complaints: PublicGrievanceView[];
}

function getLocalizedCategory(g: PublicGrievanceView, locale: Locale): string {
  if (locale === 'te') return g.category_name_te;
  if (locale === 'hi') return g.category_name_hi;
  return g.category_name_en;
}

export function MyComplaintsClient({ locale, complaints }: MyComplaintsClientProps) {
  const t = useTranslations('myComplaints');
  const tCommon = useTranslations('common');
  const tHome = useTranslations('home');

  return (
    <div className="flex flex-col gap-5">
      <div className="flex justify-end">
        <Link href="/report" className={buttonClasses('primary', 'md')}>
          <FilePlus2 className="h-4 w-4" aria-hidden="true" />
          <span>{tHome('submitButton')}</span>
        </Link>
      </div>

      {complaints.length === 0 ? (
        <EmptyState
          icon={<Inbox className="h-6 w-6" aria-hidden="true" />}
          title={t('emptyTitle')}
          description={t('emptyHint')}
          action={
            <Link href="/report" className={buttonClasses('primary', 'md')}>
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
              <span>{tHome('submitButton')}</span>
            </Link>
          }
        />
      ) : (
        <ul className="flex flex-col gap-4">
          {complaints.map((item) => (
            <li key={item.public_code}>
              <Card className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-semibold text-ink tabular-nums">
                      {item.public_code}
                    </span>
                    <Badge
                      tone={
                        item.status === 'resolved' || item.status === 'closed'
                          ? 'success'
                          : item.status === 'public_disclosure'
                            ? 'danger'
                            : 'brand'
                      }
                    >
                      {tCommon(`statuses.${item.status}`)}
                    </Badge>
                  </div>
                  <span className="text-sm font-medium text-muted tabular-nums">
                    {tCommon('levelLabel', { level: item.current_level })}
                  </span>
                </div>

                <div>
                  <p className="type-18 font-semibold text-ink">{item.title}</p>
                  <p className="type-14 mt-1 text-muted">
                    {getLocalizedCategory(item, locale)} · {item.officer_designation}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-subtle px-4 py-3 text-sm font-medium">
                  <span className="text-ink tabular-nums">
                    {item.days_overdue > 0
                      ? tCommon('daysOverdue', { count: item.days_overdue })
                      : tCommon('daysLeft', { count: item.days_left })}
                  </span>
                  {item.cost_summary ? (
                    <span className="text-brand tabular-nums">
                      {t('spentLabel')}: {formatInrCurrency(item.cost_summary.spent)} ·{' '}
                      {t('pendingLabel')}: {formatInrCurrency(item.cost_summary.pending)}
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 text-sm text-muted tabular-nums">
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {item.before_photos.length} / {item.after_photos.length}
                    </span>
                  </span>
                  <Link
                    href={`/track?code=${encodeURIComponent(item.public_code)}`}
                    className={buttonClasses(item.can_verify ? 'primary' : 'secondary', 'sm')}
                  >
                    <span>{item.can_verify ? t('verifyNowButton') : t('viewTrackButton')}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
