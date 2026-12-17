'use client';

import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  FileWarning,
  IndianRupee,
  Layers,
  MapPin,
  Newspaper,
  ShieldAlert,
  SlidersHorizontal,
  UserCheck,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  Input,
  Select,
  Skeleton,
  useToast,
  type TableColumn,
} from '@/components/ui';
import { formatInrCurrency } from '@/lib/format/currency';
import type { MediaAlertRecord } from '@/server/mediaAlert';
import type { ModeratedGrievanceEntry } from '@/server/moderation';
import type {
  OfficerPerformanceMetric,
  SlaPolicyAuditRecord,
  SlaPolicyRecord,
  SuperAdminAnalytics,
} from '@/server/staff-service';

interface AdminDashboardClientProps {
  officers: Array<{ id: string; designation: string }>;
  grievances: Array<{ id: string; public_code: string; title: string }>;
  categories: Array<{ id: string; name: string }>;
}

const MODERATION_BADGE_TONE: Record<
  ModeratedGrievanceEntry['moderation_status'],
  'neutral' | 'warning' | 'danger' | 'success'
> = {
  clean: 'neutral',
  flagged: 'warning',
  confirmed_abuse: 'danger',
  cleared: 'success',
};

const ALERT_BADGE_TONE: Record<
  MediaAlertRecord['status'],
  'neutral' | 'info' | 'success' | 'danger'
> = {
  draft: 'info',
  approved: 'neutral',
  sent: 'success',
  rate_limited: 'danger',
};

export function AdminDashboardClient({
  officers,
  grievances,
  categories,
}: AdminDashboardClientProps) {
  const { pushToast } = useToast();
  const [analytics, setAnalytics] = useState<SuperAdminAnalytics | null>(null);
  const [performance, setPerformance] = useState<OfficerPerformanceMetric[]>([]);
  const [policies, setPolicies] = useState<SlaPolicyRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<SlaPolicyAuditRecord[]>([]);
  const [alerts, setAlerts] = useState<MediaAlertRecord[]>([]);
  const [moderationItems, setModerationItems] = useState<ModeratedGrievanceEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [reassignGrievanceId, setReassignGrievanceId] = useState(grievances[0]?.id ?? '');
  const [reassignOfficerId, setReassignOfficerId] = useState(officers[0]?.id ?? '');
  const [reassignNote, setReassignNote] = useState('');

  const [slaCategoryId, setSlaCategoryId] = useState(categories[0]?.id ?? '');
  const [slaLevel, setSlaLevel] = useState('1');
  const [slaDays, setSlaDays] = useState('7');
  const [slaNote, setSlaNote] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [analyticsRes, policiesRes, alertsRes, modRes] = await Promise.all([
        fetch('/api/admin/analytics'),
        fetch('/api/admin/sla-policies'),
        fetch('/api/admin/media-alerts'),
        fetch('/api/admin/moderation'),
      ]);

      if (!analyticsRes.ok || !policiesRes.ok) {
        setError('Unable to load admin analytics. Verify staff authorization.');
        return;
      }

      const aData = (await analyticsRes.json()) as {
        analytics: SuperAdminAnalytics;
        performance: OfficerPerformanceMetric[];
      };
      const pData = (await policiesRes.json()) as {
        policies: SlaPolicyRecord[];
        auditLogs: SlaPolicyAuditRecord[];
      };

      setAnalytics(aData.analytics);
      setPerformance(aData.performance);
      setPolicies(pData.policies);
      setAuditLogs(pData.auditLogs);

      if (alertsRes.ok) {
        const mData = (await alertsRes.json()) as { alerts: MediaAlertRecord[] };
        setAlerts(mData.alerts);
      }
      if (modRes.ok) {
        const modData = (await modRes.json()) as { items: ModeratedGrievanceEntry[] };
        setModerationItems(modData.items);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const match = policies.find(
      (p) => p.category_id === slaCategoryId && p.level === Number(slaLevel),
    );
    if (match) {
      setSlaDays(String(match.sla_days));
    }
  }, [policies, slaCategoryId, slaLevel]);

  async function handleReassign(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (reassignNote.trim().length < 3) {
      setError('Enter a clear reassignment reason (at least 3 characters).');
      return;
    }

    setBusyAction('reassign');
    try {
      const res = await fetch('/api/admin/reassign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          grievanceId: reassignGrievanceId,
          targetOfficerId: reassignOfficerId,
          note: reassignNote.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        const msg = data.error ?? 'Reassignment failed';
        setError(msg);
        pushToast('error', msg);
        return;
      }
      setReassignNote('');
      pushToast('success', 'Complaint reassigned and recorded in the audit log.');
      await loadData();
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSlaUpdate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (slaNote.trim().length < 3) {
      setError('Enter an audit note explaining the SLA change (at least 3 characters).');
      return;
    }

    setBusyAction('sla');
    try {
      const res = await fetch('/api/admin/sla-policies', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categoryId: slaCategoryId,
          level: Number(slaLevel),
          slaDays: Number(slaDays),
          note: slaNote.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        const msg = data.error ?? 'Failed to update SLA days';
        setError(msg);
        pushToast('error', msg);
        return;
      }
      setSlaNote('');
      pushToast('success', 'SLA policy updated and logged to policy audit history.');
      await loadData();
    } finally {
      setBusyAction(null);
    }
  }

  async function handleApproveAlert(alertId: string) {
    setBusyAction(`alert:${alertId}`);
    try {
      const res = await fetch(`/api/admin/media-alerts/${alertId}/approve`, { method: 'POST' });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        const msg = data.error ?? 'Unable to approve media alert';
        setError(msg);
        pushToast('error', msg);
        return;
      }
      pushToast('success', 'Factual press note approved and dispatched to opted-in contacts.');
      await loadData();
    } finally {
      setBusyAction(null);
    }
  }

  async function handleModerate(publicCode: string, decision: 'clear' | 'confirm_abuse') {
    setBusyAction(`mod:${publicCode}`);
    try {
      const res = await fetch(`/api/admin/moderation/${publicCode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          note:
            decision === 'clear'
              ? 'Reviewed by admin and cleared for normal escalation'
              : 'Reviewed by admin and confirmed as abuse/spam',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        const msg = data.error ?? 'Moderation decision failed';
        setError(msg);
        pushToast('error', msg);
        return;
      }
      pushToast(
        'success',
        decision === 'clear' ? `${publicCode} cleared for escalation.` : `${publicCode} excluded.`,
      );
      await loadData();
    } finally {
      setBusyAction(null);
    }
  }

  const departmentColumns: TableColumn<SuperAdminAnalytics['by_department'][number]>[] = [
    {
      key: 'department',
      header: 'Department',
      render: (row) => <span className="font-medium text-ink">{row.department_name}</span>,
    },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      render: (row) => <span className="tabular-nums">{row.total}</span>,
    },
    {
      key: 'open',
      header: 'Open',
      align: 'right',
      render: (row) => <span className="tabular-nums">{row.open}</span>,
    },
    {
      key: 'resolved',
      header: 'Resolved',
      align: 'right',
      render: (row) => <span className="tabular-nums text-success">{row.resolved}</span>,
    },
    {
      key: 'avg_days',
      header: 'Avg resolution',
      align: 'right',
      render: (row) => <span className="tabular-nums">{row.avg_resolution_days}d</span>,
    },
  ];

  const spendingColumns: TableColumn<SuperAdminAnalytics['spending_by_department'][number]>[] = [
    {
      key: 'department',
      header: 'Department',
      render: (row) => <span className="font-medium text-ink">{row.department_name}</span>,
    },
    {
      key: 'works',
      header: 'Works',
      align: 'right',
      render: (row) => <span className="tabular-nums">{row.works_count}</span>,
    },
    {
      key: 'estimated',
      header: 'Estimated',
      align: 'right',
      render: (row) => <span className="tabular-nums">{formatInrCurrency(row.total_estimated)}</span>,
    },
    {
      key: 'sanctioned',
      header: 'Sanctioned',
      align: 'right',
      render: (row) => <span className="tabular-nums">{formatInrCurrency(row.total_sanctioned)}</span>,
    },
    {
      key: 'spent',
      header: 'Spent',
      align: 'right',
      render: (row) => (
        <span className="font-medium tabular-nums text-success">
          {formatInrCurrency(row.total_spent)}
        </span>
      ),
    },
    {
      key: 'pending',
      header: 'Pending',
      align: 'right',
      render: (row) => (
        <span
          className={`font-medium tabular-nums ${
            row.total_pending > 0 ? 'text-warning' : 'text-muted'
          }`}
        >
          {formatInrCurrency(row.total_pending)}
        </span>
      ),
    },
  ];

  const performanceColumns: TableColumn<OfficerPerformanceMetric>[] = [
    {
      key: 'designation',
      header: 'Officer Designation',
      render: (row) => (
        <div>
          <p className="font-medium text-ink">{row.designation}</p>
          <p className="text-xs text-muted">{row.department_name}</p>
        </div>
      ),
    },
    {
      key: 'level',
      header: 'Level',
      render: (row) => <Badge tone="neutral">L{row.level}</Badge>,
    },
    {
      key: 'assigned',
      header: 'Assigned',
      align: 'right',
      render: (row) => <span className="tabular-nums">{row.assigned_count}</span>,
    },
    {
      key: 'resolved',
      header: 'Resolved',
      align: 'right',
      render: (row) => <span className="tabular-nums text-success">{row.resolved_count}</span>,
    },
    {
      key: 'overdue',
      header: 'Overdue',
      align: 'right',
      render: (row) => (
        <span
          className={`font-semibold tabular-nums ${
            row.overdue_count > 0 ? 'text-danger' : 'text-muted'
          }`}
        >
          {row.overdue_count}
        </span>
      ),
    },
    {
      key: 'avg_res',
      header: 'Avg time',
      align: 'right',
      render: (row) => <span className="tabular-nums">{row.avg_resolution_days}d</span>,
    },
    {
      key: 'esc_rate',
      header: 'Escalation rate',
      align: 'right',
      render: (row) => <span className="tabular-nums">{row.escalation_rate_pct}%</span>,
    },
  ];

  if (loading && !analytics) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-danger/30 bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {analytics ? (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="type-24 text-ink">System Performance Overview</h2>
              <p className="type-14 text-muted">
                Live SLA compliance, department turnaround, and public expenditure metrics.
              </p>
            </div>
            <a
              href="/api/admin/analytics/export"
              download="gramsetu-analytics.csv"
              className="ds-focus inline-flex min-h-[48px] items-center justify-center gap-2 rounded-md border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink shadow-sm transition-colors hover:bg-subtle"
            >
              <Download className="h-4 w-4 text-brand" aria-hidden="true" />
              <span>Export CSV Report</span>
            </a>
          </div>

          <section aria-label="KPI summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card padding="sm">
              <div className="flex items-center justify-between text-muted">
                <span className="text-sm font-medium">Total complaints</span>
                <Layers className="h-4 w-4" aria-hidden="true" />
              </div>
              <p className="type-32 mt-2 tabular-nums text-ink">{analytics.totals.total}</p>
            </Card>
            <Card padding="sm">
              <div className="flex items-center justify-between text-muted">
                <span className="text-sm font-medium">Open in queue</span>
                <Clock className="h-4 w-4 text-info" aria-hidden="true" />
              </div>
              <p className="type-32 mt-2 tabular-nums text-info">{analytics.totals.open}</p>
            </Card>
            <Card padding="sm">
              <div className="flex items-center justify-between text-muted">
                <span className="text-sm font-medium">Resolved &amp; closed</span>
                <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
              </div>
              <p className="type-32 mt-2 tabular-nums text-success">{analytics.totals.resolved}</p>
            </Card>
            <Card padding="sm">
              <div className="flex items-center justify-between text-muted">
                <span className="text-sm font-medium">Public disclosure</span>
                <AlertTriangle className="h-4 w-4 text-danger" aria-hidden="true" />
              </div>
              <p className="type-32 mt-2 tabular-nums text-danger">
                {analytics.totals.public_disclosure}
              </p>
            </Card>
          </section>

          <Card padding="md">
            <div className="mb-4 flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-brand" aria-hidden="true" />
              <h3 className="type-20 text-ink">Department Resolution &amp; SLA</h3>
            </div>
            <DataTable
              columns={departmentColumns}
              rows={analytics.by_department}
              rowKey={(r) => r.department_id}
              pageSize={8}
              emptyText="No department activity recorded."
            />
          </Card>

          <Card padding="md">
            <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <IndianRupee className="h-5 w-5 text-brand" aria-hidden="true" />
                <h3 className="type-20 text-ink">Department Spending vs. Pending (INR)</h3>
              </div>
              <p className="text-sm text-muted">
                Pending amounts are strictly server-computed (sanctioned minus spent).
              </p>
            </div>
            <DataTable
              columns={spendingColumns}
              rows={analytics.spending_by_department}
              rowKey={(r) => r.department_id}
              pageSize={8}
              emptyText="No financial records available."
            />
          </Card>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card padding="md">
              <div className="mb-4 flex items-center gap-2">
                <ArrowUpRight className="h-5 w-5 text-brand" aria-hidden="true" />
                <h3 className="type-20 text-ink">Escalations by Authority Level</h3>
              </div>
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                {analytics.escalations_by_level.map((lvl) => (
                  <div
                    key={lvl.level}
                    className="flex flex-col items-center justify-center rounded-md border border-line bg-subtle/60 p-3 text-center"
                  >
                    <span className="text-xs font-medium text-muted">Level {lvl.level}</span>
                    <span className="mt-1 text-xl font-semibold tabular-nums text-ink">
                      {lvl.count}
                    </span>
                  </div>
                ))}
              </div>
            </Card>

            <Card padding="md">
              <div className="mb-4 flex items-center gap-2">
                <FileWarning className="h-5 w-5 text-warning" aria-hidden="true" />
                <h3 className="type-20 text-ink">Top Overdue Categories</h3>
              </div>
              {analytics.top_overdue_categories.length === 0 ? (
                <p className="text-sm text-muted">No overdue categories right now.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-line">
                  {analytics.top_overdue_categories.map((cat) => (
                    <li
                      key={cat.category_id}
                      className="flex items-center justify-between py-2.5 text-sm"
                    >
                      <span className="font-medium text-ink">{cat.category_name}</span>
                      <Badge tone="danger">{cat.overdue_count} overdue</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card padding="md">
            <div className="mb-4 flex items-center gap-2">
              <MapPin className="h-5 w-5 text-brand" aria-hidden="true" />
              <h3 className="type-20 text-ink">Village Grievance Intensity</h3>
            </div>
            {analytics.village_heatmap.length === 0 ? (
              <p className="text-sm text-muted">No village activity recorded.</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {analytics.village_heatmap.map((v) => (
                  <div
                    key={v.village_id}
                    className="flex flex-col gap-2 rounded-md border border-line bg-subtle/40 p-3.5"
                  >
                    <div>
                      <p className="text-sm font-semibold text-ink">{v.village_name}</p>
                      <p className="text-xs text-muted">{v.mandal_name}</p>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-subtle">
                      <div
                        className="h-full rounded-full bg-accent transition-all duration-200"
                        style={{ width: `${Math.max(8, v.intensity_pct)}%` }}
                      />
                    </div>
                    <p className="text-xs text-muted tabular-nums">
                      {v.total_count} total · {v.overdue_count} overdue
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card padding="md">
          <div className="mb-4 flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-brand" aria-hidden="true" />
            <h3 className="type-20 text-ink">Reassign Grievance</h3>
          </div>
          <form onSubmit={handleReassign} className="flex flex-col gap-4">
            <Select
              id="reassign-grievance"
              label="Complaint"
              value={reassignGrievanceId}
              onChange={(e) => setReassignGrievanceId(e.target.value)}
            >
              {grievances.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.public_code} — {g.title}
                </option>
              ))}
            </Select>

            <Select
              id="reassign-officer"
              label="Target Officer"
              value={reassignOfficerId}
              onChange={(e) => setReassignOfficerId(e.target.value)}
            >
              {officers.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.designation}
                </option>
              ))}
            </Select>

            <Input
              id="reassign-note"
              label="Audit note"
              type="text"
              value={reassignNote}
              onChange={(e) => setReassignNote(e.target.value)}
              placeholder="Explain why this complaint is being reassigned"
            />

            <Button
              type="submit"
              variant="primary"
              loading={busyAction === 'reassign'}
            >
              Reassign Complaint
            </Button>
          </form>
        </Card>

        <Card padding="md">
          <div className="mb-4 flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5 text-brand" aria-hidden="true" />
            <h3 className="type-20 text-ink">Configure SLA Days per Category</h3>
          </div>
          <form onSubmit={handleSlaUpdate} className="flex flex-col gap-4">
            <Select
              id="sla-category"
              label="Category"
              value={slaCategoryId}
              onChange={(e) => setSlaCategoryId(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                id="sla-level"
                label="Authority level"
                value={slaLevel}
                onChange={(e) => setSlaLevel(e.target.value)}
              >
                <option value="1">Level 1 (Field)</option>
                <option value="2">Level 2 (Mandal)</option>
                <option value="3">Level 3 (District)</option>
                <option value="4">Level 4 (HoD)</option>
                <option value="5">Level 5 (Minister Office)</option>
                <option value="6">Level 6 (CM Office)</option>
              </Select>

              <Input
                id="sla-days"
                label="Allowed SLA days"
                type="number"
                min={1}
                max={365}
                value={slaDays}
                onChange={(e) => setSlaDays(e.target.value)}
              />
            </div>

            <Input
              id="sla-note"
              label="Policy audit note"
              type="text"
              value={slaNote}
              onChange={(e) => setSlaNote(e.target.value)}
              placeholder="Reason for updating SLA duration"
            />

            <Button
              type="submit"
              variant="secondary"
              loading={busyAction === 'sla'}
            >
              Save SLA Policy
            </Button>
          </form>
        </Card>
      </div>

      <Card padding="md">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h3 className="type-20 text-ink">Officer Performance</h3>
            <p className="text-sm text-muted">
              Resolution pace, overdue backlog, and escalation ratio per officer role.
            </p>
          </div>
          <Badge tone="neutral">{performance.length} officers</Badge>
        </div>
        <DataTable
          columns={performanceColumns}
          rows={performance}
          rowKey={(r) => r.officer_id}
          pageSize={8}
          emptyText="No officer performance metrics found."
        />
      </Card>

      {auditLogs.length > 0 ? (
        <Card padding="md">
          <h3 className="type-20 mb-3 text-ink">Recent SLA Policy Audit Logs</h3>
          <ul className="flex flex-col divide-y divide-line">
            {auditLogs.map((log) => (
              <li
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
              >
                <div>
                  <span className="font-semibold text-ink">Level {log.level}</span>{' '}
                  <span className="text-muted">
                    changed from {log.old_sla_days}d to {log.new_sla_days}d
                  </span>
                </div>
                <span className="text-sm text-muted">{log.note}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card padding="md">
          <div className="mb-4 flex items-center gap-2">
            <Newspaper className="h-5 w-5 text-brand" aria-hidden="true" />
            <h3 className="type-20 text-ink">Factual Media Alert Drafts</h3>
          </div>
          {alerts.length === 0 ? (
            <EmptyState
              icon={<Newspaper className="h-6 w-6" />}
              title="No media alert drafts"
              description="Factual press notes appear here automatically only if a grievance crosses the full escalation chain into public disclosure."
            />
          ) : (
            <ul className="flex flex-col gap-4">
              {alerts.map((alert) => (
                <li
                  key={alert.id}
                  className="flex flex-col gap-3 rounded-md border border-line bg-subtle/40 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-ink">{alert.public_code}</span>
                      <Badge tone={ALERT_BADGE_TONE[alert.status]}>{alert.status}</Badge>
                    </div>
                    {alert.status === 'draft' ? (
                      <Button
                        size="sm"
                        variant="primary"
                        loading={busyAction === `alert:${alert.id}`}
                        onClick={() => handleApproveAlert(alert.id)}
                      >
                        Approve &amp; Send to Opted-In Media
                      </Button>
                    ) : null}
                  </div>
                  <pre className="whitespace-pre-wrap rounded-sm border border-line bg-surface p-3 font-mono text-xs leading-relaxed text-ink">
                    {alert.payload.press_note_text}
                  </pre>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card padding="md">
          <div className="mb-4 flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-warning" aria-hidden="true" />
            <h3 className="type-20 text-ink">Moderation &amp; Abuse Queue</h3>
          </div>
          {moderationItems.length === 0 ? (
            <EmptyState
              icon={<ShieldAlert className="h-6 w-6" />}
              title="Moderation queue is clear"
              description="Flagged complaints are excluded from automated media notes until reviewed here."
            />
          ) : (
            <ul className="flex flex-col gap-4">
              {moderationItems.map((item) => (
                <li
                  key={item.public_code}
                  className="flex flex-col gap-3 rounded-md border border-line bg-subtle/40 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-ink">{item.public_code}</span>
                      <p className="text-sm text-muted">{item.title}</p>
                    </div>
                    <Badge tone={MODERATION_BADGE_TONE[item.moderation_status]}>
                      {item.moderation_status}
                    </Badge>
                  </div>
                  {item.flagged_reason ? (
                    <p className="text-sm text-muted">Reason: {item.flagged_reason}</p>
                  ) : null}
                  {item.moderation_status === 'flagged' ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busyAction === `mod:${item.public_code}`}
                        onClick={() => handleModerate(item.public_code, 'clear')}
                      >
                        Clear Complaint
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        loading={busyAction === `mod:${item.public_code}`}
                        onClick={() => handleModerate(item.public_code, 'confirm_abuse')}
                      >
                        Confirm Abuse
                      </Button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
