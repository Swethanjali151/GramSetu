import { getTranslations } from 'next-intl/server';
import { Badge, Card } from '@/components/ui';

export async function RoadmapSection() {
  const t = await getTranslations('landing');

  const stats = [
    { stat: t('impact1Stat'), label: t('impact1Label') },
    { stat: t('impact2Stat'), label: t('impact2Label') },
    { stat: t('impact3Stat'), label: t('impact3Label') },
  ];

  const phases = [t('roadmap1'), t('roadmap2'), t('roadmap3')];

  return (
    <section aria-labelledby="roadmap-heading" className="py-16 lg:py-24">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 sm:px-6">
        <div className="flex flex-col gap-3">
          <div>
            <Badge tone="accent">{t('roadmapBadge')}</Badge>
          </div>
          <h2 id="roadmap-heading" className="type-32 text-ink">
            {t('roadmapTitle')}
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {stats.map((s) => (
            <Card key={s.stat} className="flex flex-col gap-2">
              <p className="type-40 text-brand tabular-nums">{s.stat}</p>
              <p className="type-14 text-muted">{s.label}</p>
            </Card>
          ))}
        </div>

        <ol className="flex flex-col gap-3">
          {phases.map((phase, idx) => (
            <li
              key={idx}
              className="flex items-start gap-3 rounded-md border border-line bg-surface px-4 py-3.5 text-sm font-medium text-ink"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-brand text-xs font-semibold text-brand-ink tabular-nums">
                {idx + 1}
              </span>
              <span>{phase}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
