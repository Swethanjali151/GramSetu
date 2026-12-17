import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { getPublicEnv, getServerEnv } from '@/lib/env';

/**
 * Creates a cookie-aware Supabase client for Server Components, Route Handlers, and Server Actions.
 */
export function createServerSupabaseClient() {
  const env = getPublicEnv();
  const cookieStore = cookies();

  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(
        cookiesToSet: Array<{ name: string; value: string; options?: Record<string, unknown> }>,
      ) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Safe to ignore when invoked from a read-only Server Component.
        }
      },
    },
  });
}

/**
 * Creates a privileged Supabase client using the service role key for background jobs
 * (e.g., escalation scheduler and media notifier). Server-only.
 */
export function createAdminSupabaseClient() {
  const env = getServerEnv();
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
