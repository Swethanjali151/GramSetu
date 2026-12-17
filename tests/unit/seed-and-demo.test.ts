import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildSeedGrievances,
  FICTIONAL_DEPARTMENTS,
  FICTIONAL_JURISDICTIONS,
  FICTIONAL_MEDIA_CONTACTS,
  FICTIONAL_OFFICERS,
} from '@/lib/data/fictional-seed';
import {
  createDemoSampleComplaint,
  fastForwardDemoBy7Days,
  fastForwardDemoToFinalLevel,
} from '@/server/demo-sandbox';
import { EscalationDomainError } from '@/server/escalation';

const seedSql = readFileSync(path.resolve(process.cwd(), 'supabase/seed.sql'), 'utf8');

describe('fictional seed completeness (SQL + TypeScript catalog)', () => {
  it('contains 1 state, 2 districts, 4 mandals, 10 villages, 6 departments, 5-6 levels/dept, 3 opted-in media, and 40 grievances', () => {
    expect(FICTIONAL_JURISDICTIONS.filter((j) => j.type === 'state')).toHaveLength(1);
    expect(FICTIONAL_JURISDICTIONS.filter((j) => j.type === 'district')).toHaveLength(2);
    expect(FICTIONAL_JURISDICTIONS.filter((j) => j.type === 'mandal')).toHaveLength(4);
    expect(FICTIONAL_JURISDICTIONS.filter((j) => j.type === 'village')).toHaveLength(10);

    expect(FICTIONAL_DEPARTMENTS).toHaveLength(6);
    for (const dept of FICTIONAL_DEPARTMENTS) {
      expect(dept.name_en.length).toBeGreaterThan(2);
      expect(dept.name_te.length).toBeGreaterThan(2);
      expect(dept.name_hi.length).toBeGreaterThan(2);

      // 5 department levels (L1..L5) + CM's office (L6)
      const deptLevels = new Set(
        FICTIONAL_OFFICERS.filter((o) => o.department_id === dept.id).map((o) => o.level),
      );
      expect(deptLevels.size).toBeGreaterThanOrEqual(5);
    }

    expect(FICTIONAL_OFFICERS.some((o) => o.office_type === 'minister_office')).toBe(true);
    expect(FICTIONAL_OFFICERS.some((o) => o.office_type === 'cm_office')).toBe(true);

    expect(FICTIONAL_MEDIA_CONTACTS).toHaveLength(3);
    expect(FICTIONAL_MEDIA_CONTACTS.every((m) => m.opted_in)).toBe(true);

    const grievances = buildSeedGrievances();
    expect(grievances).toHaveLength(40);
    const statuses = new Set(grievances.map((g) => g.status));
    expect(statuses).toEqual(
      new Set(['open', 'in_progress', 'need_info', 'resolved', 'closed', 'public_disclosure']),
    );
    const levels = new Set(grievances.map((g) => g.current_level));
    expect(levels).toEqual(new Set([1, 2, 3, 4, 5, 6]));

    expect(seedSql).toContain('(1, 7), (2, 7), (3, 7), (4, 45), (5, 60), (6, 30)');
    expect(seedSql).toContain('FOR i IN 1..40 LOOP');
  });
});

describe('live DEMO panel sandbox', () => {
  const origDemo = process.env.DEMO_MODE;
  const origEnableDemo = process.env.ENABLE_DEMO_MODE;
  const origNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.DEMO_MODE = origDemo;
    process.env.ENABLE_DEMO_MODE = origEnableDemo;
    (process.env as Record<string, string | undefined>).NODE_ENV = origNodeEnv;
  });

  it('fast-forwards a sample complaint from Level 1 to public_disclosure and blocks production mode', async () => {
    process.env.DEMO_MODE = 'true';
    (process.env as Record<string, string | undefined>).NODE_ENV = 'test';

    const t0 = new Date('2026-12-17T00:00:00Z');
    const created = createDemoSampleComplaint(t0);
    expect(created.grievance.current_level).toBe(1);
    expect(created.grievance.status).toBe('open');

    const step7d = await fastForwardDemoBy7Days(t0);
    expect(step7d.grievance.current_level).toBe(2);

    const finalSnap = await fastForwardDemoToFinalLevel(t0);
    expect(finalSnap.grievance.status).toBe('public_disclosure');
    expect(finalSnap.grievance.current_level).toBe(6);
    expect(finalSnap.pressNoteDraft).not.toBeNull();
    expect(finalSnap.pressNoteDraft).toContain('identity withheld');
    expect(finalSnap.events.filter((e) => e.type === 'escalated')).toHaveLength(5);

    (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
    expect(() => createDemoSampleComplaint(t0)).toThrow(EscalationDomainError);
  });
});
