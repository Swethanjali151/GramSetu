import { Info } from 'lucide-react';
import { useTranslations } from 'next-intl';

/**
 * Persistent top banner clarifying independent prototype status.
 * Never displays government logos or emblems.
 */
export function PrototypeBanner() {
  const t = useTranslations('banner');

  return (
    <div
      role="region"
      aria-label="Prototype disclaimer"
      style={{
        backgroundColor: 'var(--banner-bg)',
        color: 'var(--banner-text)',
      }}
      className="border-b border-line px-4 py-2 text-center text-xs font-medium sm:text-sm"
    >
      <span className="inline-flex items-center justify-center gap-1.5">
        <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{t('prototypeNotice')}</span>
      </span>
    </div>
  );
}
