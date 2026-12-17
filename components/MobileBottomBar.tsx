'use client';

import { FilePlus2, FolderKanban, Home, Search } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

export function MobileBottomBar() {
  const pathname = usePathname();
  const tCommon = useTranslations('common');
  const tHome = useTranslations('home');
  const tAuth = useTranslations('auth');

  const tabs = [
    { href: '/', label: tCommon('backHome'), icon: Home },
    { href: '/report', label: tCommon('submit'), icon: FilePlus2 },
    { href: '/my-complaints', label: tAuth('myComplaintsLink'), icon: FolderKanban },
    { href: '/track', label: tHome('trackButton'), icon: Search },
  ];

  return (
    <nav
      aria-label="Mobile citizen navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur-md md:hidden"
    >
      <ul className="grid grid-cols-4">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = pathname === tab.href;
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                className={`ds-focus flex min-h-[60px] flex-col items-center justify-center gap-1 px-1.5 py-2 text-center transition-colors ${
                  active ? 'text-brand' : 'text-muted hover:text-ink'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="line-clamp-2 max-w-full text-[11px] font-medium leading-[1.15]">
                  {tab.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
