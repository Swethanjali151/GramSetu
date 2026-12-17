import { AlertCircle, Check } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

interface EscalationLadderProps {
  currentLevel: number;
  isPublicDisclosure: boolean;
}

export async function EscalationLadder({
  currentLevel,
  isPublicDisclosure,
}: EscalationLadderProps) {
  const tCommon = await getTranslations('common');

  const steps = [
    { step: 1, label: tCommon('levels.1') },
    { step: 2, label: tCommon('levels.2') },
    { step: 3, label: tCommon('levels.3') },
    { step: 4, label: tCommon('levels.4') },
    { step: 5, label: tCommon('levels.5') },
    { step: 6, label: tCommon('levels.6') },
    { step: 7, label: tCommon('levels.disclosure') },
  ];

  const activeStep = isPublicDisclosure ? 7 : currentLevel;

  return (
    <ol className="flex flex-col gap-2" aria-label={tCommon('appName')}>
      {steps.map(({ step, label }) => {
        const isCurrent = step === activeStep;
        const isCompleted = step < activeStep;

        return (
          <li
            key={step}
            aria-current={isCurrent ? 'step' : undefined}
            className={`flex min-h-[48px] items-center gap-3 rounded-md border px-4 py-2.5 text-sm font-medium transition-colors ${
              isCurrent
                ? isPublicDisclosure
                  ? 'border-accent bg-accent-soft text-ink'
                  : 'border-brand bg-brand-soft text-ink'
                : isCompleted
                  ? 'border-line bg-subtle text-muted'
                  : 'border-line bg-surface text-muted'
            }`}
          >
            <span
              aria-hidden="true"
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-sm text-xs font-semibold tabular-nums ${
                isCurrent
                  ? isPublicDisclosure
                    ? 'bg-accent text-white'
                    : 'bg-brand text-brand-ink'
                  : isCompleted
                    ? 'bg-success text-white'
                    : 'bg-subtle text-ink'
              }`}
            >
              {isCompleted ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : step === 7 ? (
                <AlertCircle className="h-4 w-4" aria-hidden="true" />
              ) : (
                step
              )}
            </span>
            <span className={isCurrent ? 'font-semibold text-ink' : ''}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}
