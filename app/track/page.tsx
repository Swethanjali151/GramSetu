import { CheckCircle2, Clock, IndianRupee, Lock, RotateCcw, Search } from 'lucide-react';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { BeforeAfterSlider } from '@/components/BeforeAfterSlider';
import { CitizenVerifyPanel } from '@/components/CitizenVerifyPanel';
import { EscalationLadder } from '@/components/EscalationLadder';
import { Badge, Breadcrumbs, Card, Timeline } from '@/components/ui';
import { buttonClasses } from '@/components/ui/buttonStyles';
import { formatInrCurrency } from '@/lib/format/currency';
import { DEFAULT_LOCALE, isLocale, type Locale } from '@/lib/i18n/locales';
import { resolveSessionUser } from '@/server/auth-session';
import { getPublicGrievanceByCode, type PublicGrievanceView } from '@/server/grievance-repository';

function getLocalizedCategory(g: PublicGrievanceView, locale: Locale): string {
  if (locale === 'te') return g.category_name_te;
  if (locale === 'hi') return g.category_name_hi;
  return g.category_name_en;
}

export default async function TrackPage({ searchParams }: { searchParams: { code?: string } }) {
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const t = await getTranslations('track');
  const tCommon = await getTranslations('common');
  const tTransparency = await getTranslations('transparency');
  const tVerify = await getTranslations('verification');
  const viewer = await resolveSessionUser();

  const queryCode = (searchParams.code ?? '').trim();
  const grievance = queryCode ? await getPublicGrievanceByCode(queryCode, viewer) : null;

  const formattedDeadline = grievance
    ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(grievance.due_at))
    : '';

  return (
    <main id="main-content" className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-8 sm:py-12">
      <Breadcrumbs items={[{ label: tCommon('backHome'), href: '/' }, { label: t('pageTitle') }]} />

      <Card padding="lg" className="flex flex-col gap-5">
        <h1 className="type-32 text-ink">{t('pageTitle')}</h1>

        <form action="/track" method="get" className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex flex-1 flex-col gap-1.5">
            <label htmlFor="track-code-input" className="text-sm font-medium text-ink">
              {t('searchLabel')}
            </label>
            <input
              id="track-code-input"
              name="code"
              type="text"
              defaultValue={queryCode}
              placeholder={t('searchPlaceholder')}
              required
              className="ds-focus min-h-[48px] w-full rounded-sm border border-line bg-surface px-3.5 py-2.5 text-base text-ink placeholder:text-muted/70"
            />
          </div>
          <button type="submit" className={buttonClasses('primary', 'md')}>
            <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t('searchButton')}</span>
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
          <span>{t('samplePrompt')}</span>
          <Link
            href="/track?code=GS-2026-000001"
            className="ds-focus rounded-sm border border-line bg-subtle px-3 py-1.5 text-sm font-medium text-brand hover:border-brand tabular-nums"
          >
            GS-2026-000001
          </Link>
          <Link
            href="/track?code=GS-2026-000002"
            className="ds-focus rounded-sm border border-line bg-subtle px-3 py-1.5 text-sm font-medium text-accent hover:border-accent tabular-nums"
          >
            GS-2026-000002
          </Link>
        </div>

        {queryCode && !grievance ? (
          <p
            role="alert"
            className="rounded-md border border-danger bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
          >
            {t('notFound', { code: queryCode })}
          </p>
        ) : null}
      </Card>

      {grievance ? (
        <div className="flex flex-col gap-6">
          <Card
            padding="lg"
            aria-labelledby="status-summary-heading"
            className="flex flex-col gap-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="status-summary-heading" className="type-20 text-ink">
                {t('summaryTitle')}
              </h2>
              <Badge
                tone={
                  grievance.status === 'public_disclosure'
                    ? 'danger'
                    : grievance.status === 'resolved' || grievance.status === 'closed'
                      ? 'success'
                      : 'brand'
                }
              >
                {tCommon(`statuses.${grievance.status}`)}
              </Badge>
            </div>

            <dl className="grid grid-cols-1 gap-4 rounded-md border border-line bg-subtle p-4 sm:grid-cols-2">
              <div>
                <dt className="type-12 font-semibold uppercase tracking-wider text-muted">
                  {t('codeLabel')}
                </dt>
                <dd className="type-20 mt-1 text-ink tabular-nums" data-testid="tracked-code">
                  {grievance.public_code}
                </dd>
              </div>
              <div>
                <dt className="type-12 font-semibold uppercase tracking-wider text-muted">
                  {t('categoryLabel')}
                </dt>
                <dd className="type-16 mt-1 font-semibold text-ink">
                  {getLocalizedCategory(grievance, locale)}
                </dd>
              </div>
              <div>
                <dt className="type-12 font-semibold uppercase tracking-wider text-muted">
                  {t('locationLabel')}
                </dt>
                <dd className="type-14 mt-1 font-medium text-ink">
                  {grievance.mandal_name}, {grievance.district_name}
                </dd>
              </div>
              <div>
                <dt className="type-12 font-semibold uppercase tracking-wider text-muted">
                  {t('deadlineLabel')}
                </dt>
                <dd className="type-14 mt-1 font-semibold text-ink tabular-nums">
                  {formattedDeadline} ·{' '}
                  {grievance.days_overdue > 0
                    ? tCommon('daysOverdue', { count: grievance.days_overdue })
                    : tCommon('daysLeft', { count: grievance.days_left })}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="type-12 font-semibold uppercase tracking-wider text-muted">
                  {t('officerRoleLabel')}
                </dt>
                <dd className="type-14 mt-1 font-medium text-ink">
                  {grievance.officer_designation}
                </dd>
              </div>
            </dl>
          </Card>

          <Card padding="lg" aria-labelledby="ladder-heading" className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="ladder-heading" className="type-20 text-ink">
                {t('ladderTitle')}
              </h2>
              <Link
                href="/explainer"
                className="text-sm font-medium text-brand underline hover:text-brand-hover"
              >
                {tCommon('explainerLink')}
              </Link>
            </div>
            <EscalationLadder
              currentLevel={grievance.current_level}
              isPublicDisclosure={grievance.status === 'public_disclosure'}
            />
          </Card>

          <BeforeAfterSlider
            beforePhotos={grievance.before_photos}
            afterPhotos={grievance.after_photos}
          />

          {grievance.before_photos.length === 0 &&
          grievance.after_photos.length === 0 &&
          !grievance.consent_public_identity ? (
            <p className="flex items-center gap-2 rounded-md border border-line bg-subtle px-4 py-3 text-sm text-muted">
              <Lock className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
              <span>{tTransparency('photosPrivateNote')}</span>
            </p>
          ) : null}

          {grievance.cost_summary ? (
            <Card
              padding="lg"
              aria-labelledby="cost-transparency-heading"
              className="flex flex-col gap-4"
              data-testid="public-cost-summary"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  id="cost-transparency-heading"
                  className="type-20 flex items-center gap-2 text-ink"
                >
                  <IndianRupee className="h-5 w-5 text-brand" aria-hidden="true" />
                  <span>{tTransparency('costTitle')}</span>
                </h2>
                <Badge tone="brand">{tCommon(`statuses.${grievance.status}`)}</Badge>
              </div>

              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-md border border-line bg-subtle p-3.5">
                  <dt className="type-12 font-semibold uppercase tracking-wider text-muted">
                    {tTransparency('estimatedLabel')}
                  </dt>
                  <dd className="type-18 mt-1 font-semibold text-ink tabular-nums">
                    {formatInrCurrency(grievance.cost_summary.estimated)}
                  </dd>
                </div>
                <div className="rounded-md border border-line bg-subtle p-3.5">
                  <dt className="type-12 font-semibold uppercase tracking-wider text-muted">
                    {tTransparency('sanctionedLabel')}
                  </dt>
                  <dd className="type-18 mt-1 font-semibold text-ink tabular-nums">
                    {formatInrCurrency(grievance.cost_summary.sanctioned)}
                  </dd>
                </div>
                <div className="rounded-md border border-line bg-subtle p-3.5">
                  <dt className="type-12 font-semibold uppercase tracking-wider text-muted">
                    {tTransparency('spentLabel')}
                  </dt>
                  <dd className="type-18 mt-1 font-semibold text-success tabular-nums">
                    {formatInrCurrency(grievance.cost_summary.spent)}
                  </dd>
                </div>
                <div className="rounded-md border border-line bg-subtle p-3.5">
                  <dt className="type-12 font-semibold uppercase tracking-wider text-muted">
                    {tTransparency('pendingLabel')}
                  </dt>
                  <dd className="type-18 mt-1 font-semibold text-accent tabular-nums">
                    {formatInrCurrency(grievance.cost_summary.pending)}
                  </dd>
                </div>
              </dl>

              {grievance.cost_summary.explanation ? (
                <p className="rounded-md border border-line bg-subtle px-4 py-2.5 text-sm text-muted">
                  {tTransparency('overrunNote')}: {grievance.cost_summary.explanation}
                </p>
              ) : null}
            </Card>
          ) : null}

          {grievance.citizen_confirmed_at ? (
            <p
              role="status"
              data-testid="citizen-confirmed-banner"
              className="flex items-center gap-2 rounded-md border border-success/40 bg-success-soft px-5 py-4 text-sm font-semibold text-success"
            >
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{tVerify('confirmedSuccess')}</span>
            </p>
          ) : grievance.status === 'open' && grievance.events.some((e) => e.type === 'reopened') ? (
            <p
              role="status"
              data-testid="citizen-reopened-banner"
              className="flex items-center gap-2 rounded-md border border-accent/40 bg-accent-soft px-5 py-4 text-sm font-semibold text-accent"
            >
              <RotateCcw className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{tVerify('reopenedSuccess')}</span>
            </p>
          ) : null}

          {grievance.can_verify ? (
            <CitizenVerifyPanel publicCode={grievance.public_code} locale={locale} />
          ) : null}

          <Card padding="lg" aria-labelledby="timeline-heading" className="flex flex-col gap-4">
            <h2 id="timeline-heading" className="type-20 text-ink">
              {t('timelineTitle')}
            </h2>
            {grievance.events.length === 0 ? (
              <p className="type-14 text-muted">{t('noEvents')}</p>
            ) : (
              <Timeline
                items={grievance.events.map((evt) => ({
                  id: evt.id,
                  title: t(`eventTypes.${evt.type}`),
                  subtitle: evt.note,
                  timestamp: new Intl.DateTimeFormat(locale, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  }).format(new Date(evt.created_at)),
                  icon: <Clock className="h-3.5 w-3.5" aria-hidden="true" />,
                }))}
              />
            )}
            <p className="text-sm text-muted">{t('privacyFooter')}</p>
          </Card>
        </div>
      ) : null}
    </main>
  );
}
