import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const schemaSql = readFileSync(
  path.resolve(process.cwd(), 'supabase/migrations/0002_schema.sql'),
  'utf8',
);
const rlsSql = readFileSync(
  path.resolve(process.cwd(), 'supabase/migrations/0003_rls_policies.sql'),
  'utf8',
);

describe('Supabase migrations & RLS policy invariants', () => {
  const requiredTables = [
    'profiles',
    'departments',
    'categories',
    'jurisdictions',
    'officers',
    'escalation_policies',
    'grievances',
    'grievance_events',
    'media_contacts',
    'media_alerts',
  ];

  it.each(requiredTables)('defines table public.%s and enables RLS', (table) => {
    expect(schemaSql).toMatch(new RegExp(`CREATE TABLE public\\.${table}\\b`));
    expect(rlsSql).toMatch(new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`));
  });

  it('creates required indexes on grievances', () => {
    expect(schemaSql).toContain(
      'idx_grievances_status_due_at ON public.grievances (status, due_at)',
    );
    expect(schemaSql).toContain(
      'idx_grievances_current_officer_id ON public.grievances (current_officer_id)',
    );
    expect(schemaSql).toContain('idx_grievances_public_code ON public.grievances (public_code)');
  });

  it('generates safe GS-YYYY-NNNNNN public codes via Postgres sequence', () => {
    expect(schemaSql).toContain('CREATE SEQUENCE IF NOT EXISTS public.grievance_public_code_seq');
    expect(schemaSql).toContain("'GS-' || v_year || '-' || lpad(v_seq::text, 6, '0')");
  });

  it('configures default 7/7/7/45/60/30 escalation policies per category', () => {
    expect(schemaSql).toContain('(NEW.id, 1, 7');
    expect(schemaSql).toContain('(NEW.id, 2, 7');
    expect(schemaSql).toContain('(NEW.id, 3, 7');
    expect(schemaSql).toContain('(NEW.id, 4, 45');
    expect(schemaSql).toContain('(NEW.id, 5, 60');
    expect(schemaSql).toContain('(NEW.id, 6, 30');
  });

  it('enforces append-only semantics on grievance_events', () => {
    expect(schemaSql).toContain('BEFORE UPDATE OR DELETE ON public.grievance_events');
    expect(rlsSql).toContain(
      'REVOKE UPDATE, DELETE ON public.grievance_events FROM anon, authenticated;',
    );
    expect(rlsSql).not.toMatch(/ON public\.grievance_events[\s\S]{0,80}FOR (UPDATE|DELETE)/i);
  });

  it('enforces citizen own-only RLS and strips identity from public_grievances', () => {
    expect(rlsSql).toContain('CREATE POLICY grievances_select_citizen_own');
    expect(rlsSql).toContain('USING (citizen_id = auth.uid())');
    expect(rlsSql).toContain('REVOKE ALL ON public.grievances FROM anon;');
    expect(rlsSql).toContain('GRANT SELECT ON public.public_grievances TO anon, authenticated;');

    const viewMatch = schemaSql.match(
      /CREATE OR REPLACE VIEW public\.public_grievances AS([\s\S]*?);/,
    );
    expect(viewMatch).not.toBeNull();
    const viewSql = viewMatch![1] ?? '';
    expect(viewSql).not.toContain('g.citizen_id');
    expect(viewSql).not.toContain('g.lat');
    expect(viewSql).not.toContain('g.lng');
    expect(viewSql).not.toContain('full_name');
    expect(viewSql).not.toContain('phone');
  });
});
