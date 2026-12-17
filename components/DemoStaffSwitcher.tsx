'use client';

import { Shield } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Card } from '@/components/ui';

interface DemoStaffSwitcherProps {
  currentRoleLabel?: string;
  onSwitched: () => void;
}

const PERSONAS = [
  { key: 'officer-water-chintalapudi', label: 'Officer: Water (Chintalapudi)' },
  { key: 'officer-roads-kothapalle', label: 'Officer: Roads (Kothapalle)' },
  { key: 'dept-admin-water', label: 'Dept Admin: Rural Water' },
  { key: 'super-admin', label: 'Super Admin' },
] as const;

export function DemoStaffSwitcher({ currentRoleLabel, onSwitched }: DemoStaffSwitcherProps) {
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function switchPersona(personaKey: string) {
    setLoadingKey(personaKey);
    setError('');
    try {
      const res = await fetch('/api/auth/demo-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personaKey }),
      });
      if (!res.ok) {
        setError('Could not switch demo persona.');
        return;
      }
      onSwitched();
    } catch {
      setError('Network error while switching persona.');
    } finally {
      setLoadingKey(null);
    }
  }

  return (
    <Card
      padding="sm"
      aria-label="Demo staff role switcher"
      className="border-accent/50 bg-accent-soft/40"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-accent">
          <Shield className="h-4 w-4" aria-hidden="true" />
          <span>Demo Staff Role Switcher</span>
        </span>
        {currentRoleLabel ? <Badge tone="brand">Active: {currentRoleLabel}</Badge> : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {PERSONAS.map((p) => (
          <Button
            key={p.key}
            variant="secondary"
            size="sm"
            loading={loadingKey === p.key}
            disabled={loadingKey !== null}
            onClick={() => switchPersona(p.key)}
          >
            {p.label}
          </Button>
        ))}
      </div>
      {error ? <p className="mt-2 text-sm font-medium text-danger">{error}</p> : null}
    </Card>
  );
}
