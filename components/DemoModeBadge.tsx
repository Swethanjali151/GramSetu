import { Clock } from 'lucide-react';
import Link from 'next/link';
import { getDemoTimeMultiplier, isDemoModeEnabled } from '@/server/escalation';

/**
 * Displays a compact DEMO MODE indicator bar whenever non-production time simulation is active.
 */
export function DemoModeBadge() {
  if (!isDemoModeEnabled()) {
    return null;
  }

  const multiplier = getDemoTimeMultiplier();

  return (
    <div
      role="status"
      aria-label="Demo mode indicator"
      className="flex flex-wrap items-center justify-center gap-2 border-b border-line bg-accent-soft px-4 py-1.5 text-center text-xs font-medium text-ink"
    >
      <Clock className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
      <span>DEMO MODE ({multiplier}x clock — never enabled in production)</span>
      <Link href="/demo" className="font-semibold text-accent underline hover:opacity-80">
        Open Demo Panel
      </Link>
    </div>
  );
}
