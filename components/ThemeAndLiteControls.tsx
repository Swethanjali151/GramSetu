'use client';

import { Moon, Sparkles, Sun, Zap } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { usePreferences } from '@/components/PreferencesProvider';

export function ThemeAndLiteControls({ compact = false }: { compact?: boolean }) {
  const tUi = useTranslations('ui');
  const { theme, toggleTheme, liteMode, toggleLiteMode } = usePreferences();

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={toggleTheme}
        aria-pressed={theme === 'dark'}
        aria-label={theme === 'dark' ? tUi('lightMode') : tUi('darkMode')}
        title={theme === 'dark' ? tUi('lightMode') : tUi('darkMode')}
        className="ds-focus inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1.5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
      >
        {theme === 'dark' ? (
          <Sun className="h-4 w-4 text-accent" aria-hidden="true" />
        ) : (
          <Moon className="h-4 w-4 text-muted" aria-hidden="true" />
        )}
        {!compact ? (
          <span className="hidden lg:inline">
            {theme === 'dark' ? tUi('lightMode') : tUi('darkMode')}
          </span>
        ) : null}
      </button>

      <button
        type="button"
        onClick={toggleLiteMode}
        aria-pressed={liteMode}
        aria-label={tUi('liteMode')}
        title={liteMode ? tUi('liteModeOn') : tUi('liteModeOff')}
        className={`ds-focus inline-flex min-h-[40px] items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-sm font-medium transition-colors duration-150 ${
          liteMode
            ? 'border-accent bg-accent-soft text-accent'
            : 'border-line bg-surface text-ink hover:bg-subtle'
        }`}
      >
        {liteMode ? (
          <Zap className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Sparkles className="h-4 w-4 text-muted" aria-hidden="true" />
        )}
        {!compact ? (
          <span className="hidden xl:inline">
            {liteMode ? tUi('liteModeOn') : tUi('liteModeOff')}
          </span>
        ) : null}
      </button>
    </div>
  );
}
