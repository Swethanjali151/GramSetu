'use client';

import { motion } from 'framer-motion';
import { ArrowRight, FilePlus2, Lock, Search } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { usePreferences } from '@/components/PreferencesProvider';
import { VillageHeroVisual } from '@/components/three/VillageBackdrop';
import { Badge, buttonClasses } from '@/components/ui';

export function HeroSection() {
  const tHome = useTranslations('home');
  const tLanding = useTranslations('landing');
  const { liteMode, prefersReducedMotion } = usePreferences();
  const skipMotion = liteMode || prefersReducedMotion;

  return (
    <section
      aria-labelledby="citizen-hero-heading"
      className="border-b border-line bg-surface py-12 sm:py-16 lg:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <motion.div
          initial={skipMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: 'easeOut' }}
          className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12"
        >
          {/* Left 6 cols: Clear hierarchy — Eyebrow, Headline, Sub-line, Primary CTA, Track Form */}
          <div className="flex flex-col gap-6 lg:col-span-6">
            <div>
              <Badge tone="brand">{tLanding('heroEyebrow')}</Badge>
            </div>

            <div className="flex flex-col gap-4">
              <h1 id="citizen-hero-heading" className="type-56 text-ink">
                {tHome('title')}
              </h1>
              <p className="type-18 max-w-[60ch] text-muted">{tHome('subtitle')}</p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href="/report"
                className={buttonClasses('primary', 'lg', 'w-full sm:w-auto')}
              >
                <FilePlus2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{tHome('submitButton')}</span>
              </Link>

              <Link
                href="/explainer"
                className={buttonClasses('secondary', 'lg', 'w-full sm:w-auto')}
              >
                <span>{tHome('explainerButton')}</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
            </div>

            {/* Clean inline complaint tracker */}
            <form
              action="/track"
              method="get"
              className="rounded-md border border-line bg-canvas p-4"
            >
              <label
                htmlFor="home-track-code"
                className="mb-2 block text-sm font-semibold text-ink"
              >
                {tHome('trackLabel')}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="home-track-code"
                  name="code"
                  type="text"
                  required
                  placeholder={tHome('trackPlaceholder')}
                  className="ds-focus min-h-[48px] flex-1 rounded-sm border border-line bg-surface px-3.5 py-2 text-base text-ink placeholder:text-muted/70"
                />
                <button
                  type="submit"
                  className={buttonClasses('secondary', 'md', 'sm:w-auto')}
                >
                  <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tHome('trackButton')}</span>
                </button>
              </div>
            </form>

            <p className="flex items-start gap-2 text-sm text-muted">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
              <span>{tHome('privacyNote')}</span>
            </p>
          </div>

          {/* Right 6 cols: Framed 3D / Illustrated Village Showcase */}
          <div className="lg:col-span-6">
            <VillageHeroVisual />
          </div>
        </motion.div>
      </div>
    </section>
  );
}
