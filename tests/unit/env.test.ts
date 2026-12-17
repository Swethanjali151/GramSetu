import { describe, expect, it } from 'vitest';
import { getPublicEnv, getServerEnv } from '@/lib/env';

describe('environment validation', () => {
  it('parses valid public env vars', () => {
    const env = getPublicEnv({
      NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
      NEXT_PUBLIC_DEFAULT_LOCALE: 'te',
      NEXT_PUBLIC_SUPABASE_URL: 'https://demo.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
    });

    expect(env.NEXT_PUBLIC_DEFAULT_LOCALE).toBe('te');
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe('https://demo.supabase.co');
  });

  it('rejects missing server secrets', () => {
    expect(() =>
      getServerEnv({
        NEXT_PUBLIC_SUPABASE_URL: 'https://demo.supabase.co',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
      }),
    ).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
  });
});
