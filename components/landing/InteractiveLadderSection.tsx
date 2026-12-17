'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Badge, Card } from '@/components/ui';

export interface PolicyLevelDuration {
  level: number;
  slaDays: number;
}

interface InteractiveLadderSectionProps {
  policyDurations: PolicyLevelDuration[];
}

export function InteractiveLadderSection({ policyDurations }: InteractiveLadderSectionProps) {
  const t = useTranslations('landing');

  const sortedPolicies = useMemo(
    () => [...policyDurations].sort((a, b) => a.level - b.level),
    [policyDurations],
  );

  const totalPolicyDays = useMemo(
    () => sortedPolicies.reduce((sum, p) => sum + p.slaDays, 0),
    [sortedPolicies],
  );

  const [simulatedDays, setSimulatedDays] = useState(0);
  const [selectedTier, setSelectedTier] = useState<number>(1);

  const simulatedTier = useMemo(() => {
    let cumulative = 0;
    for (const p of sortedPolicies) {
      cumulative += p.slaDays;
      if (simulatedDays <= cumulative) {
        return p.level;
      }
    }
    return 7;
  }, [simulatedDays, sortedPolicies]);

  function handleSliderChange(nextDays: number) {
    setSimulatedDays(nextDays);
    let cumulative = 0;
    let computed = 7;
    for (const p of sortedPolicies) {
      cumulative += p.slaDays;
      if (nextDays <= cumulative) {
        computed = p.level;
        break;
      }
    }
    setSelectedTier(computed);
  }

  const allTiers = [
    ...sortedPolicies.map((p) => ({
      tier: p.level,
      days: p.slaDays,
      isDisclosure: false,
    })),
    { tier: 7, days: null, isDisclosure: true },
  ];

  const activeDetail = allTiers.find((x) => x.tier === selectedTier) ?? allTiers[0]!;

  return (
    <section
      aria-labelledby="ladder-section-heading"
      className="border-y border-line bg-surface py-16 lg:py-24"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 sm:px-6">
        <div className="flex flex-col gap-3">
          <div>
            <Badge tone="accent">{t('ladderBadge')}</Badge>
          </div>
          <h2 id="ladder-section-heading" className="type-32 text-ink">
            {t('ladderTitle')}
          </h2>
          <p className="type-16 max-w-[65ch] text-muted">{t('ladderSubtitle')}</p>
        </div>

        <Card padding="md" className="bg-canvas">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="ladder-simulate-slider" className="text-sm font-semibold text-ink">
              {t('simulateDaysLabel')}
            </label>
            <Badge tone="brand">
              <span className="tabular-nums">{t('simulateDaysValue', { days: simulatedDays })}</span>
            </Badge>
          </div>
          <input
            id="ladder-simulate-slider"
            type="range"
            min={0}
            max={totalPolicyDays + 15}
            value={simulatedDays}
            onChange={(e) => handleSliderChange(Number(e.target.value))}
            className="mt-3 h-2 w-full cursor-pointer accent-brand"
          />
        </Card>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div
            className="flex flex-col gap-2 lg:col-span-7"
            role="listbox"
            aria-label={t('ladderTitle')}
          >
            {allTiers.map((item) => {
              const isSelected = selectedTier === item.tier;
              const isSimulatedCurrent = simulatedTier === item.tier;

              return (
                <button
                  key={item.tier}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setSelectedTier(item.tier)}
                  onClick={() => setSelectedTier(item.tier)}
                  className={`ds-focus flex min-h-[52px] w-full items-center justify-between gap-3 rounded-md border px-4 py-3 text-left transition-colors duration-150 ${
                    isSimulatedCurrent
                      ? item.isDisclosure
                        ? 'border-accent bg-accent-soft text-ink'
                        : 'border-brand bg-brand-soft text-ink'
                      : isSelected
                        ? 'border-line-strong bg-subtle text-ink'
                        : 'border-line bg-surface text-ink hover:bg-subtle/60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-sm text-xs font-semibold tabular-nums ${
                        item.isDisclosure
                          ? 'bg-accent text-white'
                          : 'bg-brand text-brand-ink'
                      }`}
                    >
                      {item.isDisclosure ? '!' : `L${item.tier}`}
                    </span>
                    <span className="text-sm font-semibold text-ink">
                      {t(`ladderHolders.${item.tier}`)}
                    </span>
                  </div>
                  <span className="shrink-0 text-sm text-muted tabular-nums">
                    {item.days !== null
                      ? t('ladderTierWindow', { days: item.days })
                      : t('ladderFinalWindow')}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-5">
            <Card className="flex h-full flex-col gap-3 bg-canvas">
              <span className="type-12 font-semibold uppercase tracking-wider text-brand">
                {t('ladderTierOwner')}
              </span>
              <h3 className="type-24 text-ink">{t(`ladderHolders.${activeDetail.tier}`)}</h3>
              <p className="text-sm font-semibold text-accent tabular-nums">
                {activeDetail.days !== null
                  ? t('ladderTierWindow', { days: activeDetail.days })
                  : t('ladderFinalWindow')}
              </p>
              <p className="type-16 text-muted">{t(`ladderActions.${activeDetail.tier}`)}</p>
            </Card>
          </div>
        </div>
      </div>
    </section>
  );
}
