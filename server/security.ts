import { NextResponse } from 'next/server';

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  return realIp || '127.0.0.1';
}

/**
 * Verifies same-origin CSRF protection for browser state-changing requests.
 * Rejects cross-origin POST/PATCH/DELETE calls when an Origin header does not match Host.
 */
export function checkSameOriginCsrf(request: Request): NextResponse | null {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return null;
  }

  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (!origin || !host) {
    return null;
  }

  try {
    const originHost = new URL(origin).host;
    if (originHost !== host) {
      return NextResponse.json(
        { error: 'Cross-origin state-changing request rejected (CSRF guard).' },
        { status: 403 },
      );
    }
  } catch {
    return NextResponse.json({ error: 'Invalid Origin header.' }, { status: 403 });
  }

  return null;
}
