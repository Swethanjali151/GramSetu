'use client';

import {
  AlertCircle,
  Check,
  Clock,
  FastForward,
  FilePlus2,
  ListChecks,
  SkipForward,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge, Button, Card, EmptyState, Skeleton, useToast } from '@/components/ui';
import type { DemoSandboxSnapshot } from '@/server/demo-sandbox';

const LADDER_STAGES = [
  { step: 1, title: 'Level 1 — Village / Field Officer (7d)' },
  { step: 2, title: 'Level 2 — Mandal Supervisor (7d)' },
  { step: 3, title: 'Level 3 — District Officer (7d)' },
  { step: 4, title: 'Level 4 — Head of Department (45d)' },
  { step: 5, title: "Level 5 — Minister's Office (60d)" },
  { step: 6, title: "Level 6 — Chief Minister's Office (30d)" },
  { step: 7, title: 'Public Disclosure — Pending Too Long & Factual Press Note' },
];

export function DemoPanelClient() {
  const { pushToast } = useToast();
  const [snapshot, setSnapshot] = useState<DemoSandboxSnapshot | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/demo/escalation');
        if (res.ok) {
          const data = (await res.json()) as { snapshot: DemoSandboxSnapshot | null };
          setSnapshot(data.snapshot);
        }
      } finally {
        setInitialLoading(false);
      }
    })();
  }, []);

  async function runAction(
    action: 'create_sample' | 'fast_forward_7_days' | 'fast_forward_to_final_level',
  ) {
    setBusyAction(action);
    setError('');
    try {
      const res = await fetch('/api/demo/escalation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        snapshot?: DemoSandboxSnapshot;
        error?: string;
      };
      if (!res.ok || !data.snapshot) {
        const msg = data.error ?? 'Demo action failed.';
        setError(msg);
        pushToast('error', msg);
        return;
      }
      setSnapshot(data.snapshot);
      pushToast('success', `Demo updated: Level ${data.snapshot.grievance.current_level}`);
    } finally {
      setBusyAction(null);
    }
  }

  const activeStep = snapshot
    ? snapshot.grievance.status === 'public_disclosure'
      ? 7
      : snapshot.grievance.current_level
    : 0;

  return (
    <div className="flex flex-col gap-6">
      <Card
        padding="sm"
        className="flex flex-wrap items-center gap-3 border-warning/40 bg-warning-soft/30"
      >
        <Button
          variant="primary"
          loading={busyAction === 'create_sample'}
          disabled={busyAction !== null}
          onClick={() => runAction('create_sample')}
          leftIcon={<FilePlus2 className="h-4 w-4" aria-hidden="true" />}
        >
          Create sample complaint
        </Button>
        <Button
          variant="secondary"
          loading={busyAction === 'fast_forward_7_days'}
          disabled={busyAction !== null}
          onClick={() => runAction('fast_forward_7_days')}
          leftIcon={<FastForward className="h-4 w-4" aria-hidden="true" />}
        >
          Fast-forward 7 days
        </Button>
        <Button
          variant="danger"
          loading={busyAction === 'fast_forward_to_final_level'}
          disabled={busyAction !== null}
          onClick={() => runAction('fast_forward_to_final_level')}
          leftIcon={<SkipForward className="h-4 w-4" aria-hidden="true" />}
        >
          Fast-forward to final level
        </Button>
      </Card>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-danger/30 bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card padding="md" className="flex flex-col gap-4 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="type-20 text-ink">Live Escalation Ladder</h2>
            {activeStep > 0 ? (
              <Badge tone={activeStep === 7 ? 'danger' : 'brand'}>
                {activeStep === 7 ? 'Public Disclosure' : `Level ${activeStep}`}
              </Badge>
            ) : null}
          </div>

          <ol className="flex flex-col gap-2.5" aria-label="Live escalation ladder">
            {LADDER_STAGES.map((stage) => {
              const isCurrent = stage.step === activeStep;
              const isPassed = activeStep > 0 && stage.step < activeStep;
              return (
                <li
                  key={stage.step}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`flex min-h-[48px] items-center gap-3 rounded-md border px-4 py-3 text-sm font-medium transition-colors duration-150 ${
                    isCurrent
                      ? stage.step === 7
                        ? 'border-danger bg-danger-soft text-danger'
                        : 'border-brand bg-brand-soft text-brand'
                      : isPassed
                        ? 'border-line bg-subtle text-ink'
                        : 'border-line/70 bg-surface text-muted'
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                      isCurrent
                        ? stage.step === 7
                          ? 'bg-danger text-white'
                          : 'bg-brand text-brand-ink'
                        : isPassed
                          ? 'bg-success text-white'
                          : 'bg-subtle text-muted'
                    }`}
                  >
                    {isPassed ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : stage.step === 7 ? (
                      <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      stage.step
                    )}
                  </span>
                  <span>{stage.title}</span>
                </li>
              );
            })}
          </ol>
        </Card>

        <Card padding="md" className="flex flex-col gap-4 lg:col-span-6">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-brand" aria-hidden="true" />
            <h2 className="type-20 text-ink">Live Complaint State</h2>
          </div>

          {initialLoading ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-24" />
              <Skeleton className="h-40" />
            </div>
          ) : !snapshot ? (
            <EmptyState
              icon={<ListChecks className="h-6 w-6" />}
              title="No active demo grievance yet"
              description="Click Create sample complaint above to launch a live escalation walkthrough from Level 1 to public disclosure."
            />
          ) : (
            <>
              <dl className="grid grid-cols-1 gap-4 rounded-md border border-line bg-subtle/60 p-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium text-muted">Complaint ID</dt>
                  <dd className="mt-0.5 text-base font-semibold text-ink">
                    {snapshot.grievance.public_code}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-muted">Status</dt>
                  <dd className="mt-1">
                    <Badge
                      tone={snapshot.grievance.status === 'public_disclosure' ? 'danger' : 'brand'}
                    >
                      {snapshot.grievance.status}
                    </Badge>
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs font-medium text-muted">Current Officer</dt>
                  <dd className="mt-0.5 font-medium text-ink">
                    {snapshot.grievance.officer_designation}
                  </dd>
                </div>
              </dl>

              {snapshot.pressNoteDraft ? (
                <div className="rounded-md border border-danger/30 bg-danger-soft/40 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-danger">
                    Factual Press Note Draft (No Citizen PII)
                  </p>
                  <pre className="mt-2 whitespace-pre-wrap rounded-sm border border-line bg-surface p-3 font-mono text-xs leading-relaxed text-ink">
                    {snapshot.pressNoteDraft}
                  </pre>
                </div>
              ) : null}

              <div>
                <h3 className="text-sm font-semibold text-ink">Live Audit Events</h3>
                <ol className="mt-2 flex max-h-64 flex-col gap-2 overflow-y-auto">
                  {snapshot.events.map((evt, idx) => (
                    <li
                      key={idx}
                      className="rounded-sm border border-line bg-subtle/40 px-3 py-2 text-sm text-ink"
                    >
                      <span className="font-semibold">{evt.type}</span>{' '}
                      <span className="text-muted">— {evt.note}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
