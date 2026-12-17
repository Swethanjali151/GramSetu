import { ArrowUpRight, BarChart3, FilePlus2, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Badge, Card } from '@/components/ui';

export async function LiveDemoSection() {
  const t = await getTranslations('landing');
  const tHome = await getTranslations('home');
  const tCommon = await getTranslations('common');

  const portals = [
    {
      href: '/report',
      icon: FilePlus2,
      title: tHome('submitButton'),
      desc: t('demoReportDesc'),
    },
    {
      href: '/track?code=GS-2026-000001',
      icon: Search,
      title: tHome('trackButton'),
      desc: t('demoTrackDesc'),
    },
    {
      href: '/officer',
      icon: ShieldCheck,
      title: tHome('officerLink'),
      desc: t('demoOfficerDesc'),
    },
    {
      href: '/pending',
      icon: ShieldAlert,
      title: tCommon('pendingLink'),
      desc: t('demoPendingDesc'),
    },
    {
      href: '/admin',
      icon: BarChart3,
      title: tHome('adminLink'),
      desc: t('demoAdminDesc'),
    },
  ];

  return (
    <section
      aria-labelledby="demo-section-heading"
      className="border-y border-line bg-surface py-16 lg:py-24"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 sm:px-6">
        <div className="flex flex-col gap-3">
          <div>
            <Badge tone="brand">{t('demoBadge')}</Badge>
          </div>
          <h2 id="demo-section-heading" className="type-32 text-ink">
            {t('demoTitle')}
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {portals.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="ds-focus group block h-full rounded-lg"
              >
                <Card className="flex h-full flex-col justify-between gap-4 transition-all duration-150 group-hover:border-line-strong group-hover:shadow-md">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-md bg-brand-soft text-brand">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <ArrowUpRight
                      className="h-4 w-4 text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <h3 className="type-18 font-semibold text-ink">{item.title}</h3>
                    <p className="type-14 text-muted">{item.desc}</p>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
