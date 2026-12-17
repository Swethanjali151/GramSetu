import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Breadcrumbs, Card } from '@/components/ui';
import { buttonClasses } from '@/components/ui/buttonStyles';

export default async function ExplainerPage() {
  const t = await getTranslations('explainer');
  const tCommon = await getTranslations('common');

  const ladderSteps = ['1', '2', '3', '4', '5', '6', '7'] as const;

  return (
    <main id="main-content" className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8 sm:py-12">
      <Breadcrumbs
        items={[{ label: tCommon('backHome'), href: '/' }, { label: tCommon('explainerLink') }]}
      />

      <Card padding="lg" className="flex flex-col gap-3">
        <h1 className="type-32 text-ink">{t('pageTitle')}</h1>
        <p className="type-16 max-w-[65ch] text-muted">{t('intro')}</p>
      </Card>

      <Card padding="lg" aria-labelledby="ladder-explainer-heading" className="flex flex-col gap-4">
        <h2 id="ladder-explainer-heading" className="type-24 text-ink">
          {t('ladderHeading')}
        </h2>
        <p className="type-14 text-muted">{t('ladderSubtitle')}</p>
        <ol className="flex flex-col gap-2.5">
          {ladderSteps.map((key) => (
            <li
              key={key}
              className="flex items-center gap-3 rounded-md border border-line bg-subtle px-4 py-3 text-sm font-medium text-ink"
            >
              <span
                aria-hidden="true"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm bg-brand text-xs font-semibold text-brand-ink tabular-nums"
              >
                {key}
              </span>
              <span>{t(`steps.${key}`)}</span>
            </li>
          ))}
        </ol>
      </Card>

      <Card padding="lg" aria-labelledby="fairness-heading" className="flex flex-col gap-3">
        <h2 id="fairness-heading" className="type-24 text-ink">
          {t('rulesHeading')}
        </h2>
        <ul className="flex list-disc flex-col gap-2 pl-5 text-sm leading-relaxed text-muted">
          <li>{t('rule1')}</li>
          <li>{t('rule2')}</li>
          <li>{t('rule3')}</li>
        </ul>
      </Card>

      <div className="flex flex-wrap gap-3">
        <Link href="/report" className={buttonClasses('primary', 'md')}>
          {tCommon('submit')}
        </Link>
        <Link href="/pending" className={buttonClasses('secondary', 'md')}>
          {tCommon('pendingLink')}
        </Link>
      </div>
    </main>
  );
}
