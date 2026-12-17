'use client';

import { Camera } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Badge, Card } from '@/components/ui';

export interface ComparisonPhoto {
  id: string;
  kind: 'before' | 'after';
  signedUrl: string;
}

interface BeforeAfterSliderProps {
  beforePhotos: ComparisonPhoto[];
  afterPhotos: ComparisonPhoto[];
}

export function BeforeAfterSlider({ beforePhotos, afterPhotos }: BeforeAfterSliderProps) {
  const t = useTranslations('transparency');
  const [sliderPos, setSliderPos] = useState(50);
  const [beforeIdx, setBeforeIdx] = useState(0);
  const [afterIdx, setAfterIdx] = useState(0);

  if (beforePhotos.length === 0 && afterPhotos.length === 0) {
    return null;
  }

  const activeBefore = beforePhotos[beforeIdx] ?? null;
  const activeAfter = afterPhotos[afterIdx] ?? null;

  return (
    <Card
      padding="lg"
      aria-labelledby="before-after-heading"
      className="flex flex-col gap-4"
      data-testid="before-after-viewer"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="before-after-heading" className="type-20 flex items-center gap-2 text-ink">
          <Camera className="h-5 w-5 text-brand" aria-hidden="true" />
          <span>{t('photosTitle')}</span>
        </h2>
        <Badge tone="brand">{t('exifStrippedNote')}</Badge>
      </div>

      {activeBefore && activeAfter ? (
        <div className="flex flex-col gap-3">
          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-md border border-line bg-slate-900">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeAfter.signedUrl}
              alt={t('afterLabel')}
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeBefore.signedUrl}
                alt={t('beforeLabel')}
                className="h-full w-full object-cover"
              />
            </div>

            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow"
              style={{ left: `calc(${sliderPos}% - 1px)` }}
            />

            <span className="absolute left-3 top-3 rounded-sm bg-slate-950/80 px-2.5 py-1 text-xs font-semibold text-white">
              {t('beforeLabel')}
            </span>
            <span className="absolute right-3 top-3 rounded-sm bg-brand px-2.5 py-1 text-xs font-semibold text-brand-ink">
              {t('afterLabel')}
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="before-after-range" className="text-sm font-medium text-muted">
              {t('sliderHint', { percent: sliderPos })}
            </label>
            <input
              id="before-after-range"
              type="range"
              min={0}
              max={100}
              value={sliderPos}
              onChange={(e) => setSliderPos(Number(e.target.value))}
              aria-label={t('sliderAria')}
              className="h-8 w-full cursor-pointer accent-brand"
            />
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {beforePhotos.length > 0 ? (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              {t('beforeLabel')} ({beforePhotos.length})
            </p>
            <div className="grid grid-cols-4 gap-2">
              {beforePhotos.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setBeforeIdx(idx)}
                  className={`ds-focus overflow-hidden rounded-sm border-2 transition ${
                    idx === beforeIdx ? 'border-brand' : 'border-transparent opacity-75'
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.signedUrl}
                    alt={`${t('beforeLabel')} ${idx + 1}`}
                    className="aspect-square w-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {afterPhotos.length > 0 ? (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              {t('afterLabel')} ({afterPhotos.length})
            </p>
            <div className="grid grid-cols-4 gap-2">
              {afterPhotos.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setAfterIdx(idx)}
                  className={`ds-focus overflow-hidden rounded-sm border-2 transition ${
                    idx === afterIdx ? 'border-brand' : 'border-transparent opacity-75'
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.signedUrl}
                    alt={`${t('afterLabel')} ${idx + 1}`}
                    className="aspect-square w-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
