import { getTranslations } from 'next-intl/server';
import { DemoPanelClient } from '@/components/DemoPanelClient';
import { Badge, Breadcrumbs, Card } from '@/components/ui';
import { isDemoModeEnabled } from '@/server/escalation';

export default async function DemoPage() {
  const tCommon = await getTranslations('common');

  if (!isDemoModeEnabled()) {
    return (
      <main id="main-content" className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <Breadcrumbs items={[{ label: tCommon('backHome'), href: '/' }, { label: 'Demo Panel' }]} />
        <Card padding="lg">
          <h1 className="type-24 text-ink">Demo Panel Disabled</h1>
          <p className="type-14 mt-2 text-muted">
            This panel is only visible in non-production environments when{' '}
            <code className="rounded-sm bg-subtle px-1.5 py-0.5 font-mono text-xs text-ink">
              DEMO_MODE=true
            </code>{' '}
            is set.
          </p>
        </Card>
      </main>
    );
  }

  return (
    <main
      id="main-content"
      className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-12"
    >
      <Breadcrumbs items={[{ label: tCommon('backHome'), href: '/' }, { label: 'Live Demo' }]} />
      <Card padding="lg">
        <Badge tone="warning">DEMO MODE</Badge>
        <h1 className="type-32 mt-3 text-ink">Live Escalation Ladder Demonstration</h1>
        <p className="type-14 mt-1.5 max-w-[65ch] text-muted">
          Create a sample complaint and fast-forward its SLA clock to watch it escalate from the
          village officer to public disclosure in under 3 minutes.
        </p>
      </Card>
      <DemoPanelClient />
    </main>
  );
}
