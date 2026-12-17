'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';

export interface TableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  render: (row: T) => React.ReactNode;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  pageSize = 10,
  emptyText = 'No records found.',
}: {
  columns: TableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  pageSize?: number;
  emptyText?: string;
}) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const pageRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return rows.slice(start, start + pageSize);
  }, [pageSize, rows, safePage]);

  if (rows.length === 0) {
    return <p className="py-6 text-center text-sm text-muted">{emptyText}</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="max-h-[420px] overflow-auto rounded-md border border-line bg-surface">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 border-b border-line bg-subtle text-ink">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`px-4 py-3 text-sm font-semibold ${
                    col.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {pageRows.map((row) => (
              <tr key={rowKey(row)} className="transition-colors duration-150 hover:bg-subtle/60">
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-3 text-sm text-ink ${
                      col.align === 'right' ? 'text-right tabular-nums' : 'text-left'
                    }`}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 ? (
        <div className="flex items-center justify-between gap-3 text-sm text-muted">
          <span className="tabular-nums">
            Page {safePage} of {totalPages} ({rows.length} rows)
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              leftIcon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
            >
              Prev
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              rightIcon={<ChevronRight className="h-4 w-4" aria-hidden="true" />}
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export interface TabItem {
  id: string;
  label: string;
}

export function Tabs({
  tabs,
  activeId,
  onChange,
}: {
  tabs: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
}) {
  return (
    <div
      role="tablist"
      className="inline-flex flex-wrap gap-1 rounded-md border border-line bg-subtle p-1"
    >
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={`ds-focus min-h-[40px] rounded-sm px-3.5 py-1.5 text-sm font-medium transition-colors duration-150 ${
              active
                ? 'bg-surface text-ink shadow-sm'
                : 'text-muted hover:text-ink'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export function Stepper({
  currentStep,
  totalSteps,
  label,
}: {
  currentStep: number;
  totalSteps: number;
  label: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-sm font-medium">
        <span className="text-brand" aria-live="polite">
          {label}
        </span>
        <span className="text-muted tabular-nums">
          {currentStep}/{totalSteps}
        </span>
      </div>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${totalSteps}, minmax(0, 1fr))` }}>
        {Array.from({ length: totalSteps }, (_, idx) => {
          const active = idx + 1 <= currentStep;
          return (
            <div
              key={idx}
              className={`h-2 rounded-full transition-colors duration-150 ${
                active ? 'bg-brand' : 'bg-subtle'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}

export interface TimelineEntry {
  id: string;
  title: string;
  subtitle?: string | null;
  timestamp: string;
  icon?: React.ReactNode;
}

export function Timeline({ items }: { items: TimelineEntry[] }) {
  return (
    <ol className="relative flex flex-col gap-4 border-l border-line pl-6">
      {items.map((item) => (
        <li key={item.id} className="relative">
          <span
            aria-hidden="true"
            className="absolute -left-[33px] top-1 flex h-6 w-6 items-center justify-center rounded-full border border-line bg-surface text-brand"
          >
            {item.icon ?? <span className="h-2 w-2 rounded-full bg-brand" />}
          </span>
          <div className="rounded-md border border-line bg-surface p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-ink">{item.title}</p>
              <time className="text-sm text-muted tabular-nums">{item.timestamp}</time>
            </div>
            {item.subtitle ? <p className="mt-1 text-sm text-muted">{item.subtitle}</p> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
