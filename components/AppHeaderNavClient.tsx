'use client';

import { Bell, Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { AccountNavStatus } from '@/components/AccountNavStatus';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { ThemeAndLiteControls } from '@/components/ThemeAndLiteControls';
import type { UserRole } from '@/lib/auth/token';
import type { Locale } from '@/lib/i18n/locales';

interface NavLinkItem {
  href: string;
  label: string;
}

interface AppHeaderNavClientProps {
  appName: string;
  locale: Locale;
  languageLabel: string;
  notificationsLabel: string;
  navLinks: NavLinkItem[];
  user: { fullName: string; role: UserRole } | null;
}

export function AppHeaderNavClient({
  appName,
  locale,
  languageLabel,
  notificationsLabel,
  navLinks,
  user,
}: AppHeaderNavClientProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        {/* Left: Brand Logo + Desktop Links */}
        <div className="flex min-w-0 flex-1 items-center gap-3 xl:gap-4 overflow-hidden">
          <Link
            href="/"
            className="ds-focus inline-flex min-h-[44px] min-w-0 items-center gap-2 rounded-md text-ink"
          >
            <svg
              width="28"
              height="28"
              viewBox="0 0 32 32"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect width="32" height="32" rx="8" fill="var(--brand)" />
              <path
                d="M6 21C10 14 22 14 26 21"
                stroke="var(--brand-ink)"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <path
                d="M10 21V15.5M16 21V14M22 21V15.5"
                stroke="var(--accent)"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <circle cx="16" cy="9.5" r="2" fill="var(--brand-ink)" />
            </svg>
            <span className="truncate text-base font-semibold tracking-tight sm:text-lg">
              {appName}
            </span>
          </Link>

          <nav aria-label={appName} className="hidden items-center gap-0.5 xl:flex">
            {navLinks.map((link) => {
              const active = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`ds-focus inline-flex min-h-[40px] items-center whitespace-nowrap rounded-md px-2 py-1.5 text-sm font-medium transition-colors duration-150 ${
                    active
                      ? 'bg-brand-soft text-brand'
                      : 'text-muted hover:bg-subtle hover:text-ink'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right: Language Switcher (always visible) + Desktop Controls + Mobile Menu Toggle */}
        <div className="flex shrink-0 items-center gap-2">
          <LanguageSwitcher currentLocale={locale} label={languageLabel} />

          <div className="hidden items-center gap-2 md:flex">
            <Link
              href="/notifications"
              aria-label={notificationsLabel}
              title={notificationsLabel}
              className={`ds-focus inline-flex h-10 w-10 items-center justify-center rounded-md border transition-colors duration-150 ${
                pathname === '/notifications'
                  ? 'border-brand bg-brand-soft text-brand'
                  : 'border-line bg-surface text-muted hover:bg-subtle hover:text-ink'
              }`}
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
            </Link>
            <ThemeAndLiteControls compact />
            <AccountNavStatus user={user} />
          </div>

          <button
            type="button"
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="ds-focus inline-flex h-11 w-11 items-center justify-center rounded-md border border-line bg-surface text-ink hover:bg-subtle xl:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Collapsible Mobile / Tablet Menu Drawer */}
      {mobileMenuOpen ? (
        <div className="border-t border-line bg-surface px-4 py-4 shadow-md xl:hidden">
          <div className="mx-auto flex max-w-6xl flex-col gap-4">
            <nav aria-label={`${appName} mobile menu`} className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {[...navLinks, { href: '/notifications', label: notificationsLabel }].map((link) => {
                const active = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`ds-focus flex min-h-[48px] items-center rounded-md px-3.5 py-2 text-sm font-medium ${
                      active
                        ? 'bg-brand-soft text-brand'
                        : 'text-ink hover:bg-subtle'
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </nav>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 md:hidden">
              <ThemeAndLiteControls />
              <AccountNavStatus user={user} />
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}
