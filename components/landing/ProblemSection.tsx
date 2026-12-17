'use client';

import { motion } from 'framer-motion';
import { Clock, Compass, RouteOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { usePreferences } from '@/components/PreferencesProvider';
import { Badge, Card } from '@/components/ui';

export function ProblemSection() {
  const t = useTranslations('landing');
  const { liteMode, prefersReducedMotion } = usePreferences();
  const skipMotion = liteMode || prefersReducedMotion;

  const pains = [
    { icon: Compass, title: t('pain1Title'), desc: t('pain1Desc') },
    { icon: RouteOff, title: t('pain2Title'), desc: t('pain2Desc') },
    { icon: Clock, title: t('pain3Title'), desc: t('pain3Desc') },
  ];

  return (
    <section aria-labelledby="problem-heading" className="py-16 lg:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="flex flex-col gap-4 lg:col-span-5">
            <div>
              <Badge tone="accent">{t('problemBadge')}</Badge>
            </div>
            <h2 id="problem-heading" className="type-32 text-ink">
              {t('problemTitle')}
            </h2>

            {/* Restrained custom geometric illustration in brand palette */}
            <Card padding="sm" className="mt-2 bg-subtle">
              <svg
                role="img"
                aria-label={t('problemIllustrationLabel')}
                viewBox="0 0 360 132"
                className="h-auto w-full"
              >
                <line
                  x1="16"
                  y1="112"
                  x2="344"
                  y2="112"
                  stroke="var(--border-strong)"
                  strokeWidth="2"
                />
                {[96, 192, 288].map((x, idx) => (
                  <g key={x}>
                    <rect
                      x={x}
                      y="36"
                      width="44"
                      height="76"
                      rx="6"
                      fill="var(--surface)"
                      stroke="var(--border-strong)"
                      strokeWidth="1.5"
                    />
                    <text
                      x={x + 22}
                      y="78"
                      textAnchor="middle"
                      fontSize="15"
                      fontWeight="600"
                      fill="var(--accent)"
                    >
                      {idx === 2 ? '?' : '×'}
                    </text>
                  </g>
                ))}
                <motion.g
                  animate={skipMotion ? undefined : { x: [0, 140, 0] }}
                  transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
                >
                  <circle cx="42" cy="64" r="9" fill="var(--brand)" />
                  <rect x="33" y="76" width="18" height="36" rx="5" fill="var(--brand)" />
                  <rect x="53" y="80" width="12" height="16" rx="2" fill="var(--accent)" />
                </motion.g>
              </svg>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-7">
            {pains.map((item) => {
              const Icon = item.icon;
              return (
                <Card key={item.title} className="flex flex-col gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-md bg-accent-soft text-accent">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="type-18 font-semibold text-ink">{item.title}</h3>
                  <p className="type-14 max-w-[40ch] text-muted">{item.desc}</p>
                </Card>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
