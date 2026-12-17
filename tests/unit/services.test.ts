import { subDays } from 'date-fns';
import { describe, expect, it } from 'vitest';
import { runEscalationCycle } from '@/server/services/escalation.service';
import { buildFactualPressNoteDraft } from '@/server/services/media-notifier.service';

describe('scaffold service stubs', () => {
  it('flags overdue complaints for escalation or Level 6 disclosure', async () => {
    const now = new Date('2026-12-17T00:00:00Z');
    const result = await runEscalationCycle(
      [
        {
          complaintId: 'c-1',
          currentLevel: 1,
          levelAssignedAt: subDays(now, 8),
          allowedDays: 7,
        },
        {
          complaintId: 'c-2',
          currentLevel: 6,
          levelAssignedAt: subDays(now, 31),
          allowedDays: 30,
        },
      ],
      now,
    );

    expect(result.escalatedIds).toEqual(['c-1']);
    expect(result.disclosedIds).toEqual(['c-2']);
  });

  it('hides citizen identity in media draft unless consented', () => {
    const note = buildFactualPressNoteDraft({
      complaintCode: 'GS-0001',
      categoryName: 'Water Supply',
      mandalName: 'Kothapalle Mandal',
      districtName: 'Nalgonda District',
      submittedAt: new Date('2026-10-01T00:00:00Z'),
      escalationCount: 6,
      citizenName: 'Rama Rao',
      consentPublicIdentity: false,
    });

    expect(note).not.toContain('Rama Rao');
    expect(note).toContain('Kothapalle Mandal');
    expect(note).toContain('identity withheld');
  });
});
