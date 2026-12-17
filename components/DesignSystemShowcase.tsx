'use client';

import { CheckCircle2, FileText, Inbox, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import {
  Badge,
  Breadcrumbs,
  Button,
  Card,
  DataTable,
  EmptyState,
  FileUploader,
  Input,
  Modal,
  Select,
  Skeleton,
  Stepper,
  Tabs,
  Textarea,
  Timeline,
  useToast,
} from '@/components/ui';

export function DesignSystemShowcase() {
  const { pushToast } = useToast();
  const [activeTab, setActiveTab] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);

  const sampleRows = [
    { id: '1', code: 'GS-2026-000001', dept: 'Rural Water', level: 'L1', status: 'Open' },
    { id: '2', code: 'GS-2026-000002', dept: 'Roads & Buildings', level: 'L6', status: 'Overdue' },
    { id: '3', code: 'GS-2026-000003', dept: 'Electricity', level: 'L2', status: 'Resolved' },
  ];

  return (
    <div className="flex flex-col gap-12">
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Design System' }]} />

      <div className="flex flex-col gap-3">
        <Badge tone="brand">Design System v2.0</Badge>
        <h1 className="type-40 text-ink">GramSetu UI Foundations & Components</h1>
        <p className="type-16 max-w-[65ch] text-muted">
          Unified 4/8px spacing grid, modular typography (12–56px), brand-tinted neutral scale,
          Lucide icons, and accessible controls across Light and Dark modes.
        </p>
      </div>

      {/* Color Tokens */}
      <Card padding="lg" className="flex flex-col gap-6">
        <h2 className="type-24 text-ink">Color Palette</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-6">
          {[
            { name: 'Primary Brand', bg: 'bg-brand', hex: '--brand' },
            { name: 'Warm Accent', bg: 'bg-accent', hex: '--accent' },
            { name: 'Canvas', bg: 'bg-canvas border border-line', hex: '--bg-canvas' },
            { name: 'Surface', bg: 'bg-surface border border-line', hex: '--surface' },
            { name: 'Success', bg: 'bg-success', hex: '--success' },
            { name: 'Danger', bg: 'bg-danger', hex: '--danger' },
          ].map((swatch) => (
            <div key={swatch.name} className="flex flex-col gap-2">
              <div className={`h-14 rounded-md ${swatch.bg}`} />
              <p className="type-14 font-medium text-ink">{swatch.name}</p>
              <p className="type-12 text-muted">{swatch.hex}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* Typography Scale */}
      <Card padding="lg" className="flex flex-col gap-4">
        <h2 className="type-24 text-ink">Modular Type Scale (Inter + Noto Sans TE/HI)</h2>
        <div className="flex flex-col gap-3 border-t border-line pt-4">
          <p className="type-56 text-ink">56px Display Heading</p>
          <p className="type-40 text-ink">40px Section Heading</p>
          <p className="type-32 text-ink">32px Page Title</p>
          <p className="type-24 text-ink">24px Card Header</p>
          <p className="type-20 text-ink">20px Subheading</p>
          <p className="type-18 text-ink">18px Lead Body (సమస్య వివరణ · समस्या विवरण)</p>
          <p className="type-16 text-ink">
            16px Body Copy — 1.5 line height, 65ch max line length.
          </p>
          <p className="type-14 text-muted">14px Helper / Label / Metadata</p>
          <p className="type-12 text-muted">12px Caption / Badge</p>
        </div>
      </Card>

      {/* Buttons & Badges */}
      <Card padding="lg" className="flex flex-col gap-6">
        <h2 className="type-24 text-ink">Buttons & Status Badges</h2>
        <div className="flex flex-wrap gap-3">
          <Button variant="primary">Primary Action</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button variant="primary" loading>
            Loading
          </Button>
          <Button variant="secondary" disabled>
            Disabled
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone="neutral">Neutral</Badge>
          <Badge tone="brand">Brand</Badge>
          <Badge tone="accent">Accent</Badge>
          <Badge tone="success">Resolved</Badge>
          <Badge tone="warning">Pending</Badge>
          <Badge tone="danger">Overdue</Badge>
          <Badge tone="info">Need Info</Badge>
        </div>
      </Card>

      {/* Form Controls */}
      <Card padding="lg" className="flex flex-col gap-6">
        <h2 className="type-24 text-ink">Form Controls</h2>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <Input
            id="ds-input"
            label="Mobile Number"
            placeholder="9876543210"
            helperText="Enter a 10-digit Indian mobile number."
          />
          <Input
            id="ds-input-err"
            label="Amount Exceeded"
            defaultValue="15000"
            error="Explanation is required when spent exceeds sanctioned."
          />
          <Select id="ds-select" label="Select Village">
            <option>Chintalapudi Village</option>
            <option>Vempalle Village</option>
          </Select>
          <FileUploader
            id="ds-upload"
            label="Evidence Photo"
            buttonLabel="Upload JPEG / PNG / WebP"
            helperText="Max 5 MB"
            onChange={() => {}}
          />
        </div>
        <Textarea id="ds-area" label="Problem Description" placeholder="Describe the issue..." />
      </Card>

      {/* Interactive Feedback */}
      <Card padding="lg" className="flex flex-col gap-6">
        <h2 className="type-24 text-ink">Tabs, Stepper, Modal, Toast, Timeline & Table</h2>
        <Tabs
          tabs={[
            { id: 'all', label: 'All Works' },
            { id: 'open', label: 'Open' },
            { id: 'resolved', label: 'Resolved' },
          ]}
          activeId={activeTab}
          onChange={setActiveTab}
        />
        <Stepper currentStep={2} totalSteps={4} label="Step 2 of 4" />
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => setModalOpen(true)}>
            Open Modal
          </Button>
          <Button
            variant="primary"
            onClick={() => pushToast('success', 'Complaint action recorded and audited.')}
          >
            Trigger Toast
          </Button>
        </div>

        <Timeline
          items={[
            {
              id: 't1',
              title: 'Complaint Submitted',
              subtitle: 'Routed to Chintalapudi Water Level 1 Officer',
              timestamp: 'Dec 14, 2026',
              icon: <FileText className="h-3.5 w-3.5" aria-hidden="true" />,
            },
            {
              id: 't2',
              title: 'Work Resolved',
              subtitle: 'After photos and cost breakdown verified',
              timestamp: 'Dec 17, 2026',
              icon: <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />,
            },
          ]}
        />

        <DataTable
          columns={[
            { key: 'code', header: 'Complaint ID', render: (r) => r.code },
            { key: 'dept', header: 'Department', render: (r) => r.dept },
            { key: 'level', header: 'Level', render: (r) => r.level },
            {
              key: 'status',
              header: 'Status',
              render: (r) => (
                <Badge
                  tone={
                    r.status === 'Overdue'
                      ? 'danger'
                      : r.status === 'Resolved'
                        ? 'success'
                        : 'brand'
                  }
                >
                  {r.status}
                </Badge>
              ),
            },
          ]}
          rows={sampleRows}
          rowKey={(r) => r.id}
        />
      </Card>

      {/* Loading & Empty States */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card padding="lg" className="flex flex-col gap-3">
          <h3 className="type-18 font-semibold text-ink">Skeleton Loader</h3>
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
        </Card>
        <EmptyState
          icon={<Inbox className="h-6 w-6" aria-hidden="true" />}
          title="No overdue works"
          description="All complaints in this mandal are within SLA windows."
          action={
            <Button
              variant="secondary"
              leftIcon={<ShieldCheck className="h-4 w-4" aria-hidden="true" />}
            >
              View Escalation Ladder
            </Button>
          }
        />
      </div>

      <Modal open={modalOpen} title="Confirm Action" onClose={() => setModalOpen(false)}>
        <p className="type-14 mb-4 text-muted">
          Modal dialog with keyboard Escape close and crisp focus ring.
        </p>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setModalOpen(false)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => setModalOpen(false)}>
            Confirm
          </Button>
        </div>
      </Modal>
    </div>
  );
}
