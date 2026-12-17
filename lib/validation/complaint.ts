import { z } from 'zod';
import { SUPPORTED_LOCALES } from '@/lib/i18n/locales';

export const complaintSubmissionSchema = z.object({
  categorySlug: z.string().min(1, 'Category is required').max(64),
  language: z.enum(SUPPORTED_LOCALES),
  description: z
    .string()
    .trim()
    .min(5, 'Please describe the problem in a few words')
    .max(2000, 'Description is too long'),
  villageId: z.string().uuid('Valid village selection is required'),
  voiceTranscript: z.string().max(2000).optional(),
  photoUrl: z.string().url().optional(),
  consentPublicIdentity: z.boolean().default(false),
});

export type ComplaintSubmissionInput = z.infer<typeof complaintSubmissionSchema>;
