'use client';

import { CheckCircle2, Clock, Inbox, IndianRupee, Lock, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { DemoStaffSwitcher } from '@/components/DemoStaffSwitcher';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FileUploader,
  Input,
  Select,
  Skeleton,
  Textarea,
  Timeline,
  useToast,
  type BadgeTone,
} from '@/components/ui';
import { formatInrCurrency } from '@/lib/format/currency';
import type { CostEntryRecord, GrievanceCostSummary } from '@/server/cost-service';
import type { StaffActor } from '@/server/staff-auth';
import type { SlaUrgency, StaffEvent, StaffGrievanceListItem } from '@/server/staff-service';

interface FilterOption {
  id: string;
  label: string;
}

interface SignedPhotoItem {
  id: string;
  kind: 'before' | 'after';
  mimeType: string;
  signedUrl: string;
  createdAt: string;
}

interface CostEntryWithUrl extends CostEntryRecord {
  receipt_signed_url?: string | null;
}

interface OfficerDashboardClientProps {
  categories: FilterOption[];
  villages: FilterOption[];
}

const URGENCY_BADGE: Record<SlaUrgency, { label: string; tone: BadgeTone }> = {
  green: { label: 'On Track (>50%)', tone: 'success' },
  amber: { label: 'Attention (<50%)', tone: 'warning' },
  red: { label: 'Critical (<10%)', tone: 'danger' },
  overdue: { label: 'OVERDUE', tone: 'danger' },
  paused: { label: 'SLA Paused', tone: 'neutral' },
  resolved: { label: 'Resolved', tone: 'info' },
};

function formatCountdown(item: StaffGrievanceListItem): string {
  if (item.urgency === 'resolved') return 'Closed / Resolved';
  if (item.urgency === 'paused') return `Paused (${item.hours_left}h frozen)`;
  if (item.hours_left < 0) {
    const overdueHrs = Math.abs(item.hours_left);
    const days = Math.floor(overdueHrs / 24);
    const hrs = overdueHrs % 24;
    return `Overdue by ${days}d ${hrs}h`;
  }
  const days = Math.floor(item.hours_left / 24);
  const hrs = item.hours_left % 24;
  return `${days}d ${hrs}h until escalation`;
}

export function OfficerDashboardClient({ categories, villages }: OfficerDashboardClientProps) {
  const t = useTranslations('officer');
  const tCommon = useTranslations('common');
  const { pushToast } = useToast();

  const [actor, setActor] = useState<StaffActor | null>(null);
  const [items, setItems] = useState<StaffGrievanceListItem[]>([]);
  const [loadingQueue, setLoadingQueue] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    item: StaffGrievanceListItem;
    description: string;
    events: StaffEvent[];
    beforePhotos: SignedPhotoItem[];
    afterPhotos: SignedPhotoItem[];
    costSummary: GrievanceCostSummary | null;
    costEntries: CostEntryWithUrl[];
  } | null>(null);

  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [villageFilter, setVillageFilter] = useState('');

  const [actionNote, setActionNote] = useState('');
  const [photoProof, setPhotoProof] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorFeedback, setErrorFeedback] = useState('');

  // Resolve form state (1..4 after photos + note + INR cost breakdown)
  const [resolveNote, setResolveNote] = useState('');
  const [resolveOutcome, setResolveOutcome] = useState<'resolved' | 'resolved_payment_pending'>(
    'resolved',
  );
  const [afterPhotosDraft, setAfterPhotosDraft] = useState<
    Array<{ mediaId: string; previewUrl: string; sizeKb: number }>
  >([]);
  const [afterUploadPct, setAfterUploadPct] = useState<number | null>(null);
  const [estimatedCost, setEstimatedCost] = useState('0');
  const [sanctionedCost, setSanctionedCost] = useState('0');
  const [spentCost, setSpentCost] = useState('0');
  const [overrunExplanation, setOverrunExplanation] = useState('');

  // Append-only cost entry form
  const [entryAmount, setEntryAmount] = useState('');
  const [entryDesc, setEntryDesc] = useState('');
  const [entryExplanation, setEntryExplanation] = useState('');
  const [entryReceiptId, setEntryReceiptId] = useState<string | null>(null);
  const [entryReceiptName, setEntryReceiptName] = useState('');
  const [closePendingReason, setClosePendingReason] = useState('');

  const loadQueue = useCallback(async () => {
    setLoadingQueue(true);
    const params = new URLSearchParams();
    if (statusFilter) params.set('status', statusFilter);
    if (categoryFilter) params.set('categoryId', categoryFilter);
    if (villageFilter) params.set('villageId', villageFilter);

    try {
      const res = await fetch(`/api/officer/grievances?${params.toString()}`);
      if (res.status === 401 || res.status === 403) {
        setAuthRequired(true);
        setItems([]);
        return;
      }
      if (!res.ok) return;

      const data = (await res.json()) as { actor: StaffActor; items: StaffGrievanceListItem[] };
      setAuthRequired(false);
      setActor(data.actor);
      setItems(data.items);
      if (data.items.length > 0 && !selectedId) {
        setSelectedId(data.items[0]!.id);
      }
    } finally {
      setLoadingQueue(false);
    }
  }, [categoryFilter, selectedId, statusFilter, villageFilter]);

  const loadDetail = useCallback(async (id: string) => {
    const res = await fetch(`/api/officer/grievances/${encodeURIComponent(id)}`);
    if (!res.ok) {
      setDetail(null);
      return;
    }
    const data = (await res.json()) as {
      item: StaffGrievanceListItem;
      description: string;
      events: StaffEvent[];
      beforePhotos?: SignedPhotoItem[];
      afterPhotos?: SignedPhotoItem[];
      costSummary?: GrievanceCostSummary | null;
      costEntries?: CostEntryWithUrl[];
    };
    setDetail({
      item: data.item,
      description: data.description,
      events: data.events,
      beforePhotos: data.beforePhotos ?? [],
      afterPhotos: data.afterPhotos ?? [],
      costSummary: data.costSummary ?? null,
      costEntries: data.costEntries ?? [],
    });
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    if (selectedId) {
      void loadDetail(selectedId);
    }
  }, [loadDetail, selectedId]);

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const { compressImageForSlowNetwork } = await import('@/lib/client/image-compress');
    const compressed = await compressImageForSlowNetwork(file, 1600, 0.8);
    setPhotoProof(compressed.dataUrl);
  }

  async function handleAfterPhotosSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0 || !selectedId) return;
    setErrorFeedback('');

    const remaining = 4 - afterPhotosDraft.length;
    if (remaining <= 0) {
      setErrorFeedback(t('afterPhotoMaxError'));
      return;
    }

    const batch = files.slice(0, remaining);
    const { compressImageForSlowNetwork } = await import('@/lib/client/image-compress');
    const uploaded: Array<{ mediaId: string; previewUrl: string; sizeKb: number }> = [];

    for (let i = 0; i < batch.length; i++) {
      const file = batch[i]!;
      setAfterUploadPct(Math.round(((i + 0.3) / batch.length) * 100));

      let uploadFile: File = file;
      let fallbackPreview = '';
      let sizeKb = Math.max(1, Math.round(file.size / 1024));

      if (file.type.startsWith('image/')) {
        try {
          const compressed = await compressImageForSlowNetwork(file, 1600, 0.8);
          uploadFile = new File([compressed.blob], `${file.name || 'after'}.jpg`, {
            type: 'image/jpeg',
          });
          fallbackPreview = compressed.dataUrl;
          sizeKb = compressed.sizeKb;
        } catch {
          uploadFile = file;
        }
      }

      const fd = new FormData();
      fd.append('file', uploadFile);
      fd.append('kind', 'after');
      fd.append('pendingCount', String(afterPhotosDraft.length + uploaded.length));

      const res = await fetch('/api/media/upload', { method: 'POST', body: fd });
      const data = (await res.json().catch(() => ({}))) as {
        mediaId?: string;
        signedUrl?: string;
        sizeBytes?: number;
        error?: string;
      };

      if (!res.ok || !data.mediaId) {
        setAfterUploadPct(null);
        setErrorFeedback(data.error ?? t('uploadFailed'));
        return;
      }

      uploaded.push({
        mediaId: data.mediaId,
        previewUrl: data.signedUrl ?? fallbackPreview,
        sizeKb: data.sizeBytes ? Math.max(1, Math.round(data.sizeBytes / 1024)) : sizeKb,
      });
      setAfterUploadPct(Math.round(((i + 1) / batch.length) * 100));
    }

    setAfterPhotosDraft((prev) => [...prev, ...uploaded].slice(0, 4));
    setAfterUploadPct(null);
    e.target.value = '';
  }

  async function handleReceiptUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorFeedback('');

    const fd = new FormData();
    fd.append('file', file);
    fd.append('kind', 'receipt');

    const res = await fetch('/api/media/upload', { method: 'POST', body: fd });
    const data = (await res.json().catch(() => ({}))) as {
      mediaId?: string;
      error?: string;
    };
    if (!res.ok || !data.mediaId) {
      setErrorFeedback(data.error ?? t('uploadFailed'));
      return;
    }
    setEntryReceiptId(data.mediaId);
    setEntryReceiptName(file.name);
  }

  async function runAction(
    payload:
      | { action: 'acknowledge'; note?: string }
      | { action: 'request_info'; note: string }
      | { action: 'update_status'; status: 'open' | 'in_progress'; note: string }
      | { action: 'add_comment'; note: string; photo_proof_url?: string | null }
      | {
          action: 'resolve_work';
          note: string;
          afterMediaIds: string[];
          resolutionStatus: 'resolved' | 'resolved_payment_pending';
          cost: {
            estimated: number;
            sanctioned: number;
            spent: number;
            explanation?: string | null;
          };
        }
      | { action: 'mark_closed'; closedPendingReason?: string | null },
  ) {
    if (!selectedId) return;
    setFeedback('');
    setErrorFeedback('');

    const res = await fetch(`/api/officer/grievances/${encodeURIComponent(selectedId)}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      const msg = err.error ?? 'Action failed.';
      setErrorFeedback(msg);
      pushToast('error', msg);
      return;
    }

    setActionNote('');
    setPhotoProof(null);
    if (payload.action === 'resolve_work') {
      setResolveNote('');
      setAfterPhotosDraft([]);
      setOverrunExplanation('');
    }
    setFeedback(t('actionRecorded'));
    pushToast('success', t('actionRecorded'));
    await loadQueue();
    await loadDetail(selectedId);
  }

  async function handleResolveSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorFeedback('');
    if (afterPhotosDraft.length < 1) {
      setErrorFeedback(t('afterPhotoRequired'));
      return;
    }
    const est = Number(estimatedCost);
    const sanc = Number(sanctionedCost);
    const spt = Number(spentCost);
    if (!Number.isFinite(est) || !Number.isFinite(sanc) || !Number.isFinite(spt)) {
      setErrorFeedback(t('invalidAmounts'));
      return;
    }
    if (spt > sanc && overrunExplanation.trim().length < 3) {
      setErrorFeedback(t('overrunExplanationRequired'));
      return;
    }

    await runAction({
      action: 'resolve_work',
      note: resolveNote.trim(),
      afterMediaIds: afterPhotosDraft.map((p) => p.mediaId),
      resolutionStatus: resolveOutcome,
      cost: {
        estimated: est,
        sanctioned: sanc,
        spent: spt,
        explanation: overrunExplanation.trim() || null,
      },
    });
  }

  async function handleAppendCostEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId) return;
    setErrorFeedback('');
    setFeedback('');

    const amt = Number(entryAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setErrorFeedback(t('invalidAmounts'));
      return;
    }

    const res = await fetch(`/api/officer/grievances/${encodeURIComponent(selectedId)}/costs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: amt,
        description: entryDesc.trim(),
        receiptMediaId: entryReceiptId,
        explanation: entryExplanation.trim() || null,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      const msg = data.error ?? 'Failed to add cost entry.';
      setErrorFeedback(msg);
      pushToast('error', msg);
      return;
    }

    setEntryAmount('');
    setEntryDesc('');
    setEntryExplanation('');
    setEntryReceiptId(null);
    setEntryReceiptName('');
    setFeedback(t('costEntryAdded'));
    pushToast('success', t('costEntryAdded'));
    await loadDetail(selectedId);
  }

  const draftEstimated = Number(estimatedCost) || 0;
  const draftSanctioned = Number(sanctionedCost) || 0;
  const draftSpent = Number(spentCost) || 0;
  const draftPending = Math.round((draftSanctioned - draftSpent) * 100) / 100;

  const currentSummary = detail?.costSummary ?? null;
  const spentPct =
    currentSummary && currentSummary.sanctioned > 0
      ? Math.min(100, Math.round((currentSummary.spent / currentSummary.sanctioned) * 100))
      : 0;

  const totalCount = items.length;
  const urgentCount = items.filter((i) => i.urgency === 'overdue' || i.urgency === 'red').length;
  const onTrackCount = items.filter((i) => i.urgency === 'green' || i.urgency === 'amber').length;
  const resolvedCount = items.filter((i) => i.urgency === 'resolved').length;

  return (
    <div className="flex flex-col gap-6">
      <DemoStaffSwitcher
        currentRoleLabel={actor ? `${actor.fullName} (${actor.role})` : undefined}
        onSwitched={() => {
          setSelectedId(null);
          void loadQueue();
        }}
      />

      {authRequired ? (
        <Card
          padding="sm"
          role="alert"
          className="border-accent bg-accent-soft text-sm font-medium text-ink"
        >
          {t('authRequiredBanner')}
        </Card>
      ) : null}

      {/* Summary KPI cards first */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Card padding="sm">
          <p className="type-12 font-semibold uppercase tracking-wider text-muted">Assigned</p>
          <p className="type-24 mt-1 text-ink tabular-nums">{totalCount}</p>
        </Card>
        <Card padding="sm">
          <p className="type-12 font-semibold uppercase tracking-wider text-muted">
            Urgent / Overdue
          </p>
          <p className="type-24 mt-1 text-danger tabular-nums">{urgentCount}</p>
        </Card>
        <Card padding="sm">
          <p className="type-12 font-semibold uppercase tracking-wider text-muted">On Track</p>
          <p className="type-24 mt-1 text-brand tabular-nums">{onTrackCount}</p>
        </Card>
        <Card padding="sm">
          <p className="type-12 font-semibold uppercase tracking-wider text-muted">Resolved</p>
          <p className="type-24 mt-1 text-success tabular-nums">{resolvedCount}</p>
        </Card>
      </div>

      {/* Filters */}
      <Card padding="sm" aria-label={t('filtersLabel')}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Select
            id="filter-status"
            label={t('filterStatus')}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">{t('allStatuses')}</option>
            <option value="open">{tCommon('statuses.open')}</option>
            <option value="in_progress">{tCommon('statuses.in_progress')}</option>
            <option value="need_info">{tCommon('statuses.need_info')}</option>
            <option value="resolved">{tCommon('statuses.resolved')}</option>
            <option value="resolved_payment_pending">
              {tCommon('statuses.resolved_payment_pending')}
            </option>
            <option value="closed">{tCommon('statuses.closed')}</option>
          </Select>

          <Select
            id="filter-category"
            label={t('filterCategory')}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="">{t('allCategories')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>

          <Select
            id="filter-village"
            label={t('filterVillage')}
            value={villageFilter}
            onChange={(e) => setVillageFilter(e.target.value)}
          >
            <option value="">{t('allVillages')}</option>
            {villages.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Queue Column */}
        <section aria-labelledby="queue-heading" className="flex flex-col gap-3 lg:col-span-5">
          <h2 id="queue-heading" className="type-20 text-ink">
            {t('queueHeading')}
          </h2>

          {loadingQueue ? (
            <Card className="flex flex-col gap-3">
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-5 w-1/3" />
            </Card>
          ) : items.length === 0 ? (
            <EmptyState
              icon={<Inbox className="h-6 w-6" aria-hidden="true" />}
              title={t('emptyQueue')}
              action={
                statusFilter || categoryFilter || villageFilter ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setStatusFilter('');
                      setCategoryFilter('');
                      setVillageFilter('');
                    }}
                  >
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ul className="flex flex-col gap-3">
              {items.map((item) => {
                const badge = URGENCY_BADGE[item.urgency];
                const isSelected = selectedId === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={`ds-focus flex min-h-[76px] w-full flex-col gap-2 rounded-md border p-4 text-left transition-colors duration-150 ${
                        isSelected
                          ? 'border-brand bg-brand-soft/40 shadow-sm'
                          : 'border-line bg-surface hover:bg-subtle/60'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-muted tabular-nums">
                          {item.public_code} · L{item.current_level} ·{' '}
                          {tCommon(`statuses.${item.status}`)}
                        </span>
                        <Badge tone={badge.tone}>{badge.label}</Badge>
                      </div>
                      <p className="text-base font-semibold text-ink">{item.title}</p>
                      <div className="flex flex-wrap justify-between gap-2 text-sm text-muted">
                        <span>
                          {item.category_name} · {item.village_name}
                        </span>
                        <span className="font-medium text-ink tabular-nums">
                          {formatCountdown(item)}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Detail Column */}
        <section aria-labelledby="detail-heading" className="flex flex-col gap-4 lg:col-span-7">
          <h2 id="detail-heading" className="type-20 text-ink">
            {t('detailHeading')}
          </h2>

          {!detail ? (
            <EmptyState
              icon={<Clock className="h-6 w-6" aria-hidden="true" />}
              title={t('selectPrompt')}
            />
          ) : (
            <Card padding="lg" className="flex flex-col gap-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                <div>
                  <p className="text-sm font-semibold text-muted tabular-nums">
                    {detail.item.public_code} · {detail.item.category_name} ·{' '}
                    {detail.item.village_name}
                  </p>
                  <h3 className="type-24 mt-1 text-ink">{detail.item.title}</h3>
                  <p className="type-14 mt-2 max-w-[65ch] text-muted">{detail.description}</p>
                </div>
                <div className="rounded-md border border-line bg-subtle px-3.5 py-2.5 text-right">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                    {t('countdownLabel')}
                  </p>
                  <p className="text-sm font-semibold text-brand tabular-nums">
                    {formatCountdown(detail.item)}
                  </p>
                </div>
              </div>

              {detail.beforePhotos.length > 0 ? (
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-semibold text-ink">
                    {t('citizenBeforePhotos')} ({detail.beforePhotos.length})
                  </p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {detail.beforePhotos.map((p, idx) => (
                      <a
                        key={p.id}
                        href={p.signedUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="ds-focus overflow-hidden rounded-sm border border-line"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={p.signedUrl}
                          alt={`Before ${idx + 1}`}
                          className="aspect-square w-full object-cover"
                        />
                      </a>
                    ))}
                  </div>
                </div>
              ) : null}

              {errorFeedback ? (
                <p
                  role="alert"
                  className="rounded-md border border-danger bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
                >
                  {errorFeedback}
                </p>
              ) : null}

              {feedback ? (
                <p
                  role="status"
                  data-testid="officer-feedback"
                  className="rounded-md border border-success/40 bg-success-soft px-4 py-3 text-sm font-medium text-success"
                >
                  {feedback}
                </p>
              ) : null}

              <div className="flex flex-col gap-4">
                <Textarea
                  id="officer-action-note"
                  rows={2}
                  label={t('noteLabel')}
                  value={actionNote}
                  onChange={(e) => setActionNote(e.target.value)}
                  placeholder={t('notePlaceholder')}
                />

                <FileUploader
                  id="officer-photo-proof"
                  label={t('commentPhotoLabel')}
                  buttonLabel={photoProof ? t('photoAttached') : t('commentPhotoLabel')}
                  accept="image/*"
                  onChange={handlePhotoUpload}
                />

                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      runAction({ action: 'acknowledge', note: actionNote || undefined })
                    }
                  >
                    {t('acknowledgeBtn')}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      runAction({
                        action: 'update_status',
                        status: 'in_progress',
                        note: actionNote || 'Work started on site',
                      })
                    }
                  >
                    {t('inProgressBtn')}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="border-accent text-accent"
                    onClick={() =>
                      runAction({
                        action: 'request_info',
                        note: actionNote || 'Please clarify exact landmark',
                      })
                    }
                  >
                    {t('requestInfoBtn')}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      runAction({
                        action: 'add_comment',
                        note: actionNote || 'Site inspection completed',
                        photo_proof_url: photoProof,
                      })
                    }
                  >
                    {t('addCommentBtn')}
                  </Button>
                </div>
              </div>

              {/* Resolve Work Form */}
              <form
                onSubmit={handleResolveSubmit}
                className="flex flex-col gap-4 rounded-md border border-brand/40 bg-subtle p-4 sm:p-5"
                data-testid="officer-resolve-form"
              >
                <h4 className="type-18 flex items-center gap-2 font-semibold text-ink">
                  <CheckCircle2 className="h-5 w-5 text-brand" aria-hidden="true" />
                  <span>{t('resolveFormTitle')}</span>
                </h4>

                <FileUploader
                  id="after-photos-input"
                  label={t('afterPhotosLabel')}
                  buttonLabel={t('afterPhotosLabel')}
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={afterPhotosDraft.length >= 4 || afterUploadPct !== null}
                  progressPct={afterUploadPct}
                  onChange={handleAfterPhotosSelect}
                />

                {afterPhotosDraft.length > 0 ? (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {afterPhotosDraft.map((p, idx) => (
                      <Card key={p.mediaId} padding="none" className="overflow-hidden p-1.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={p.previewUrl}
                          alt={`After ${idx + 1}`}
                          className="aspect-square w-full rounded-sm object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setAfterPhotosDraft((prev) =>
                              prev.filter((item) => item.mediaId !== p.mediaId),
                            )
                          }
                          className="mt-1.5 inline-flex w-full items-center justify-center gap-1 rounded-sm bg-danger-soft py-1.5 text-xs font-medium text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{t('removePhoto')}</span>
                        </button>
                      </Card>
                    ))}
                  </div>
                ) : null}

                <Textarea
                  id="resolve-note-input"
                  rows={2}
                  required
                  label={t('resolutionNoteLabel')}
                  value={resolveNote}
                  onChange={(e) => setResolveNote(e.target.value)}
                  placeholder={t('resolutionNotePlaceholder')}
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    id="cost-estimated"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    label={`${t('estimatedCostLabel')} (INR)`}
                    value={estimatedCost}
                    onChange={(e) => setEstimatedCost(e.target.value)}
                  />
                  <Input
                    id="cost-sanctioned"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    label={`${t('sanctionedCostLabel')} (INR)`}
                    value={sanctionedCost}
                    onChange={(e) => setSanctionedCost(e.target.value)}
                  />
                  <Input
                    id="cost-spent"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    label={`${t('spentCostLabel')} (INR)`}
                    value={spentCost}
                    onChange={(e) => setSpentCost(e.target.value)}
                  />
                  <div className="flex flex-col justify-center rounded-sm border border-line bg-surface px-3.5 py-2.5">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                      {t('pendingServerLabel')}
                    </span>
                    <span className="type-18 font-semibold text-brand tabular-nums">
                      {formatInrCurrency(draftPending, true)}
                    </span>
                    <span className="text-sm text-muted tabular-nums">
                      Est: {formatInrCurrency(draftEstimated)}
                    </span>
                  </div>
                </div>

                {draftSpent > draftSanctioned ? (
                  <Input
                    id="cost-overrun-explanation"
                    type="text"
                    required
                    label={t('overrunExplanationLabel')}
                    value={overrunExplanation}
                    onChange={(e) => setOverrunExplanation(e.target.value)}
                    placeholder={t('overrunExplanationPlaceholder')}
                  />
                ) : null}

                <Select
                  id="resolve-outcome-select"
                  label={t('resolutionStatusLabel')}
                  value={resolveOutcome}
                  onChange={(e) =>
                    setResolveOutcome(e.target.value as 'resolved' | 'resolved_payment_pending')
                  }
                >
                  <option value="resolved">{tCommon('statuses.resolved')}</option>
                  <option value="resolved_payment_pending">
                    {tCommon('statuses.resolved_payment_pending')}
                  </option>
                </Select>

                <Button
                  type="submit"
                  size="lg"
                  disabled={afterUploadPct !== null || afterPhotosDraft.length === 0}
                >
                  {t('submitResolveBtn')}
                </Button>
              </form>

              {/* Append-Only Cost Entries & Running Payment Progress */}
              <div className="flex flex-col gap-4 rounded-md border border-line bg-subtle p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="type-16 flex items-center gap-2 font-semibold text-ink">
                    <IndianRupee className="h-4 w-4 text-brand" aria-hidden="true" />
                    <span>{t('costLedgerTitle')}</span>
                  </h4>
                  {currentSummary ? (
                    <span className="text-sm font-semibold text-brand tabular-nums">
                      {t('spentLabel')}: {formatInrCurrency(currentSummary.spent, true)} /{' '}
                      {formatInrCurrency(currentSummary.sanctioned, true)} · {t('pendingLabel')}:{' '}
                      {formatInrCurrency(currentSummary.pending, true)}
                    </span>
                  ) : null}
                </div>

                {currentSummary ? (
                  <div className="flex flex-col gap-1.5">
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface">
                      <div
                        className="h-full bg-brand transition-all duration-150"
                        style={{ width: `${spentPct}%` }}
                      />
                    </div>
                    <p className="text-sm text-muted tabular-nums">
                      {spentPct}% {t('disbursedLabel')}
                    </p>
                  </div>
                ) : null}

                {detail.costEntries.length > 0 ? (
                  <ul className="flex flex-col gap-2">
                    {detail.costEntries.map((ce) => (
                      <li
                        key={ce.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-line bg-surface px-3.5 py-2.5 text-sm"
                      >
                        <div>
                          <p className="font-semibold text-ink tabular-nums">
                            {formatInrCurrency(ce.amount, true)} — {ce.description}
                          </p>
                          <p className="text-sm text-muted tabular-nums">
                            {new Date(ce.created_at).toLocaleString()}
                          </p>
                        </div>
                        {ce.receipt_signed_url ? (
                          <a
                            href={ce.receipt_signed_url}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-brand underline"
                          >
                            {t('viewReceipt')}
                          </a>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}

                <form
                  onSubmit={handleAppendCostEntry}
                  className="grid grid-cols-1 gap-3 sm:grid-cols-2"
                >
                  <Input
                    id="cost-entry-amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={entryAmount}
                    onChange={(e) => setEntryAmount(e.target.value)}
                    placeholder={t('entryAmountPlaceholder')}
                  />
                  <Input
                    id="cost-entry-desc"
                    type="text"
                    required
                    value={entryDesc}
                    onChange={(e) => setEntryDesc(e.target.value)}
                    placeholder={t('entryDescPlaceholder')}
                  />
                  <div className="sm:col-span-2">
                    <Input
                      id="cost-entry-explanation"
                      type="text"
                      value={entryExplanation}
                      onChange={(e) => setEntryExplanation(e.target.value)}
                      placeholder={t('overrunExplanationPlaceholder')}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <FileUploader
                      id="cost-entry-receipt"
                      label={t('receiptUploadLabel')}
                      buttonLabel={entryReceiptName || t('receiptUploadLabel')}
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      onChange={handleReceiptUpload}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Button
                      type="submit"
                      variant="secondary"
                      className="w-full"
                      leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                    >
                      {t('addCostEntryBtn')}
                    </Button>
                  </div>
                </form>

                {detail.item.status === 'resolved' ||
                detail.item.status === 'resolved_payment_pending' ? (
                  <div className="flex flex-col gap-3 border-t border-line pt-3">
                    {currentSummary && currentSummary.pending > 0 ? (
                      <Input
                        id="close-pending-reason"
                        type="text"
                        value={closePendingReason}
                        onChange={(e) => setClosePendingReason(e.target.value)}
                        placeholder={t('closePendingReasonPlaceholder')}
                      />
                    ) : null}
                    <Button
                      variant="secondary"
                      leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
                      onClick={() =>
                        runAction({
                          action: 'mark_closed',
                          closedPendingReason: closePendingReason.trim() || null,
                        })
                      }
                    >
                      {t('markClosedBtn')}
                    </Button>
                  </div>
                ) : null}
              </div>

              <div className="border-t border-line pt-5">
                <h4 className="type-18 mb-4 font-semibold text-ink">{t('auditTimelineTitle')}</h4>
                <Timeline
                  items={detail.events.map((evt) => ({
                    id: evt.id,
                    title: evt.type,
                    subtitle: evt.note,
                    timestamp: new Date(evt.created_at).toLocaleString(),
                    icon: <Clock className="h-3.5 w-3.5" aria-hidden="true" />,
                  }))}
                />
              </div>
            </Card>
          )}
        </section>
      </div>
    </div>
  );
}
