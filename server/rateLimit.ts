export const MAX_COMPLAINTS_PER_PHONE_PER_DAY = 5;
export const MAX_COMPLAINTS_PER_IP_PER_DAY = 20;
export const MAX_OTP_REQUESTS_PER_IP_PER_HOUR = 15;

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  consume(key: string, limit: number, windowMs: number, now?: Date): RateLimitResult;
}

export function createInMemoryRateLimiter(): RateLimiter {
  const buckets = new Map<string, number[]>();

  return {
    consume(key, limit, windowMs, now = new Date()) {
      const nowMs = now.getTime();
      const cutoff = nowMs - windowMs;
      const entries = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);

      if (entries.length >= limit) {
        const oldest = entries[0] ?? nowMs;
        const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
        buckets.set(key, entries);
        return {
          allowed: false,
          limit,
          remaining: 0,
          retryAfterSeconds,
        };
      }

      entries.push(nowMs);
      buckets.set(key, entries);
      return {
        allowed: true,
        limit,
        remaining: Math.max(0, limit - entries.length),
        retryAfterSeconds: 0,
      };
    },
  };
}

export function getGlobalRateLimiter(): RateLimiter {
  const g = globalThis as typeof globalThis & { __gramsetuRateLimiter?: RateLimiter };
  if (!g.__gramsetuRateLimiter) {
    g.__gramsetuRateLimiter = createInMemoryRateLimiter();
  }
  return g.__gramsetuRateLimiter;
}
