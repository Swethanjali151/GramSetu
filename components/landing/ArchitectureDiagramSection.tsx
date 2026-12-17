'use client';

import { useTranslations } from 'next-intl';
import { usePreferences } from '@/components/PreferencesProvider';
import { Badge, Card } from '@/components/ui';

export function ArchitectureDiagramSection() {
  const t = useTranslations('landing');
  const { liteMode, prefersReducedMotion } = usePreferences();
  const skipMotion = liteMode || prefersReducedMotion;

  return (
    <section aria-labelledby="arch-heading" className="py-16 lg:py-24">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 sm:px-6">
        <div className="flex flex-col gap-3">
          <div>
            <Badge tone="brand">{t('archBadge')}</Badge>
          </div>
          <h2 id="arch-heading" className="type-32 max-w-[36ch] text-ink">
            {t('archTitle')}
          </h2>
        </div>

        <Card padding="md" className="overflow-x-auto bg-surface">
          <svg
            role="img"
            aria-label={t('archTitle')}
            viewBox="0 0 980 256"
            className="min-w-[740px] w-full text-ink"
          >
            <defs>
              <marker
                id="arrowHead"
                markerWidth="8"
                markerHeight="8"
                refX="7"
                refY="4"
                orient="auto"
              >
                <path d="M0,0 L8,4 L0,8 Z" fill="var(--brand)" />
              </marker>
            </defs>

            {[
              { x: 16, y: 32, w: 120, label: 'Citizen UI', sub: 'TE / HI / EN' },
              { x: 164, y: 32, w: 112, label: 'API Routes', sub: 'Zod + OTP' },
              { x: 304, y: 32, w: 124, label: 'Routing Engine', sub: 'Hybrid Offline' },
              { x: 456, y: 32, w: 116, label: 'Postgres DB', sub: 'RLS + Audit' },
              { x: 600, y: 32, w: 120, label: 'Escalation', sub: 'SKIP LOCKED' },
              { x: 748, y: 32, w: 108, label: 'Notifier', sub: 'Email / Mock' },
              { x: 882, y: 32, w: 86, label: 'Media', sub: 'Factual' },
            ].map((node) => (
              <g key={node.label}>
                <rect
                  x={node.x}
                  y={node.y}
                  width={node.w}
                  height="64"
                  rx="10"
                  fill="var(--surface-subtle)"
                  stroke="var(--brand)"
                  strokeWidth="1.5"
                />
                <text
                  x={node.x + node.w / 2}
                  y={node.y + 28}
                  textAnchor="middle"
                  fontSize="13"
                  fontWeight="600"
                  fill="var(--ink)"
                >
                  {node.label}
                </text>
                <text
                  x={node.x + node.w / 2}
                  y={node.y + 47}
                  textAnchor="middle"
                  fontSize="12"
                  fill="var(--ink-muted)"
                >
                  {node.sub}
                </text>
              </g>
            ))}

            {[
              [136, 164],
              [276, 304],
              [428, 456],
              [572, 600],
              [720, 748],
              [856, 882],
            ].map(([x1, x2], idx) => (
              <line
                key={idx}
                x1={x1}
                y1="64"
                x2={x2}
                y2="64"
                stroke="var(--brand)"
                strokeWidth="2"
                strokeDasharray={skipMotion ? undefined : '6 4'}
                markerEnd="url(#arrowHead)"
              >
                {!skipMotion ? (
                  <animate
                    attributeName="stroke-dashoffset"
                    from="20"
                    to="0"
                    dur="1.4s"
                    repeatCount="indefinite"
                  />
                ) : null}
              </line>
            ))}

            {[
              { x: 240, y: 164, w: 190, label: 'Officer Dashboard', sub: 'SLA Queue & Costs' },
              { x: 500, y: 164, w: 210, label: 'Admin Console', sub: 'Analytics, SLAs & CSV' },
            ].map((dash) => (
              <g key={dash.label}>
                <rect
                  x={dash.x}
                  y={dash.y}
                  width={dash.w}
                  height="64"
                  rx="10"
                  fill="var(--surface-subtle)"
                  stroke="var(--accent)"
                  strokeWidth="1.5"
                />
                <text
                  x={dash.x + dash.w / 2}
                  y={dash.y + 28}
                  textAnchor="middle"
                  fontSize="13"
                  fontWeight="600"
                  fill="var(--ink)"
                >
                  {dash.label}
                </text>
                <text
                  x={dash.x + dash.w / 2}
                  y={dash.y + 47}
                  textAnchor="middle"
                  fontSize="12"
                  fill="var(--ink-muted)"
                >
                  {dash.sub}
                </text>
              </g>
            ))}

            <line
              x1="335"
              y1="164"
              x2="230"
              y2="96"
              stroke="var(--accent)"
              strokeWidth="1.75"
              strokeDasharray={skipMotion ? undefined : '5 4'}
              markerEnd="url(#arrowHead)"
            />
            <line
              x1="600"
              y1="164"
              x2="515"
              y2="96"
              stroke="var(--accent)"
              strokeWidth="1.75"
              strokeDasharray={skipMotion ? undefined : '5 4'}
              markerEnd="url(#arrowHead)"
            />
          </svg>
        </Card>
      </div>
    </section>
  );
}
