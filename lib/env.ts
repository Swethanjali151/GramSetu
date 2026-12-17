import { z } from 'zod';

const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
  NEXT_PUBLIC_DEFAULT_LOCALE: z.enum(['en', 'hi', 'te']).default('en'),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url('NEXT_PUBLIC_SUPABASE_URL must be a valid URL'),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1, 'NEXT_PUBLIC_SUPABASE_ANON_KEY is required'),
});

const serverEnvSchema = publicEnvSchema.extend({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1, 'SUPABASE_SERVICE_ROLE_KEY is required'),
  CRON_SECRET: z.string().min(1, 'CRON_SECRET is required'),
  RESEND_API_KEY: z.string().optional(),
  RESEND_FROM_EMAIL: z.string().default('GramSetu <noreply@gramsetu.example>'),
  MEDIA_ALERT_REQUIRES_APPROVAL: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  MEDIA_ALERT_DAILY_LIMIT: z.coerce.number().int().positive().default(10),
  DEMO_MODE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  ENABLE_DEMO_MODE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  DEMO_TIME_MULTIPLIER: z.coerce.number().positive().default(1),
  LLM_ROUTING: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  CLASSIFIER_API_KEY: z.string().optional(),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

function formatEnvErrors(issues: z.ZodIssue[]): string {
  return issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ');
}

/**
 * Validates and returns browser-safe public environment variables.
 * Uses direct property references so Next.js can inline NEXT_PUBLIC_* values at build time.
 */
export function getPublicEnv(source?: Record<string, string | undefined>): PublicEnv {
  const raw = source ?? {
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_DEFAULT_LOCALE: process.env.NEXT_PUBLIC_DEFAULT_LOCALE,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  };

  const parsed = publicEnvSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `Invalid public environment configuration: ${formatEnvErrors(parsed.error.issues)}`,
    );
  }
  return parsed.data;
}

/**
 * Validates and returns server-only environment variables.
 * Never import or call this from Client Components.
 */
export function getServerEnv(source: Record<string, string | undefined> = process.env): ServerEnv {
  const parsed = serverEnvSchema.safeParse(source);
  if (!parsed.success) {
    throw new Error(
      `Invalid server environment configuration: ${formatEnvErrors(parsed.error.issues)}`,
    );
  }
  return parsed.data;
}
