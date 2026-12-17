'use client';

import { GitBranch, Mic, TrendingUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge, Card } from '@/components/ui';

export function SolutionSection() {
  const t = useTranslations('landing');

  const cards = [
    { icon: Mic, title: t('sol1Title'), desc: t('sol1Desc') },
    { icon: GitBranch, title: t('sol2Title'), desc: t('sol2Desc') },
    { icon: TrendingUp, title: t('sol3Title'), desc: t('sol3Desc') },
  ];

  return (
    <section
      aria-labelledby="solution-heading"
      className="border-y border-line bg-surface py-16 lg:py-24"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 sm:px-6">
        <div className="flex flex-col gap-3">
          <div>
            <Badge tone="brand">{t('solutionBadge')}</Badge>
          </div>
          <h2 id="solution-heading" className="type-32 max-w-[34ch] text-ink">
            {t('solutionTitle')}
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {cards.map((card, index) => {
            const Icon = card.icon;
            return (
              <Card
                key={card.title}
                className="flex flex-col gap-4 transition-shadow duration-150 hover:shadow-md"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-md bg-brand-soft text-brand">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <span className="type-12 font-semibold text-muted tabular-nums">
                    0{index + 1}
                  </span>
                </div>
                <h3 className="type-20 text-ink">{card.title}</h3>
                <p className="type-14 text-muted">{card.desc}</p>
              </Card>
            );
          })}
        </div>
      </div>
    </section>
  );
}
