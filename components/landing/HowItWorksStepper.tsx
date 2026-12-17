'use client';

import {
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  GitMerge,
  Wrench,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge, Card } from '@/components/ui';

export function HowItWorksStepper() {
  const t = useTranslations('landing');

  const steps = [
    { key: '1', icon: FileText },
    { key: '2', icon: GitMerge },
    { key: '3', icon: Wrench },
    { key: '4', icon: Clock },
    { key: '5', icon: Eye },
    { key: '6', icon: CheckCircle2 },
  ] as const;

  return (
    <section aria-labelledby="how-heading" className="py-16 lg:py-24">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 sm:px-6">
        <div className="flex flex-col gap-3">
          <div>
            <Badge tone="brand">{t('howBadge')}</Badge>
          </div>
          <h2 id="how-heading" className="type-32 max-w-[36ch] text-ink">
            {t('howTitle')}
          </h2>
        </div>

        <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {steps.map(({ key, icon: Icon }) => (
            <li key={key} className="h-full">
              <Card className="flex h-full flex-col gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-md bg-brand-soft text-brand">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="type-18 font-semibold text-ink">
                  {t(`howSteps.${key}Title`)}
                </h3>
                <p className="type-14 text-muted">{t(`howSteps.${key}Desc`)}</p>
              </Card>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
