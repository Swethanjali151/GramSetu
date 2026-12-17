import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

export async function AppFooter() {
  const tCommon = await getTranslations('common');
  const tHome = await getTranslations('home');

  return (
    <footer className="mt-16 border-t border-line bg-surface pb-24 pt-12 md:pb-12">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 sm:px-6 md:grid-cols-12">
        <div className="flex flex-col gap-3 md:col-span-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-brand text-brand-ink font-semibold">
              G
            </span>
            <span className="type-18 font-semibold text-ink">{tCommon('appName')}</span>
          </div>
          <p className="type-14 max-w-[60ch] text-muted">{tCommon('tagline')}</p>
        </div>

        <div className="flex flex-col gap-2.5 md:col-span-3">
          <p className="type-12 font-semibold uppercase tracking-wider text-muted">Portal</p>
          <Link href="/report" className="type-14 text-ink hover:text-brand">
            {tHome('submitButton')}
          </Link>
          <Link href="/track" className="type-14 text-ink hover:text-brand">
            {tHome('trackButton')}
          </Link>
          <Link href="/pending" className="type-14 text-ink hover:text-brand">
            {tCommon('pendingLink')}
          </Link>
          <Link href="/explainer" className="type-14 text-ink hover:text-brand">
            {tCommon('explainerLink')}
          </Link>
        </div>

        <div className="flex flex-col gap-2.5 md:col-span-3">
          <p className="type-12 font-semibold uppercase tracking-wider text-muted">System</p>
          <Link href="/officer" className="type-14 text-ink hover:text-brand">
            {tHome('officerLink')}
          </Link>
          <Link href="/admin" className="type-14 text-ink hover:text-brand">
            {tHome('adminLink')}
          </Link>
          <Link href="/design-system" className="type-14 text-ink hover:text-brand">
            Design System
          </Link>
        </div>
      </div>
    </footer>
  );
}
