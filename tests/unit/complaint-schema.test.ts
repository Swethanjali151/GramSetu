import { describe, expect, it } from 'vitest';
import { complaintSubmissionSchema } from '@/lib/validation/complaint';

describe('complaintSubmissionSchema', () => {
  it('defaults consentPublicIdentity to false for privacy', () => {
    const parsed = complaintSubmissionSchema.parse({
      categorySlug: 'water-supply',
      language: 'en',
      description: 'Handpump near school has not worked for 4 days.',
      villageId: '11111111-1111-4111-8111-111111111111',
    });

    expect(parsed.consentPublicIdentity).toBe(false);
  });

  it('rejects unsupported language codes', () => {
    const result = complaintSubmissionSchema.safeParse({
      categorySlug: 'roads',
      language: 'fr',
      description: 'Broken culvert on main village road.',
      villageId: '11111111-1111-4111-8111-111111111111',
    });

    expect(result.success).toBe(false);
  });
});
