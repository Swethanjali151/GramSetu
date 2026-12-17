import type { Locale } from '@/lib/i18n/locales';

export type UserRole = 'citizen' | 'officer' | 'dept_admin' | 'super_admin';

export interface SessionUser {
  id: string;
  role: UserRole;
  fullName: string;
  phone: string;
  email: string | null;
  villageId: string | null;
  preferredLanguage: Locale;
  consentPublicIdentity: boolean;
  officerId: string | null;
  departmentId: string | null;
  jurisdictionId: string | null;
  level: number | null;
  exp: number;
}

export const USER_SESSION_COOKIE = 'gramsetu_user_session';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export function getDashboardPathForRole(role: UserRole): string {
  switch (role) {
    case 'officer':
      return '/officer';
    case 'dept_admin':
    case 'super_admin':
      return '/admin';
    case 'citizen':
    default:
      return '/my-complaints';
  }
}

export function isStaffRole(role: UserRole): boolean {
  return role === 'officer' || role === 'dept_admin' || role === 'super_admin';
}

function getSecretString(): string {
  return process.env.CRON_SECRET || 'gramsetu-local-dev-session-secret';
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str: string): Uint8Array | null {
  try {
    const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

async function importHmacKey(): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  return globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(getSecretString()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export async function signSessionToken(
  user: Omit<SessionUser, 'exp'>,
  nowMs = Date.now(),
): Promise<string> {
  const payload: SessionUser = {
    ...user,
    exp: nowMs + SESSION_MAX_AGE_SECONDS * 1000,
  };
  const encodedPayload = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await importHmacKey();
  const sigBuf = await globalThis.crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(encodedPayload),
  );
  const sigB64 = toBase64Url(new Uint8Array(sigBuf));
  return `${encodedPayload}.${sigB64}`;
}

export async function verifySessionToken(
  token: string | undefined,
  nowMs = Date.now(),
): Promise<SessionUser | null> {
  if (!token) return null;
  const dotIdx = token.lastIndexOf('.');
  if (dotIdx <= 0) return null;

  const encodedPayload = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  const sigBytes = fromBase64Url(sigB64);
  if (!sigBytes) return null;

  try {
    const key = await importHmacKey();
    const valid = await globalThis.crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes.buffer as ArrayBuffer,
      new TextEncoder().encode(encodedPayload),
    );
    if (!valid) return null;

    const payloadBytes = fromBase64Url(encodedPayload);
    if (!payloadBytes) return null;
    const parsed = JSON.parse(new TextDecoder().decode(payloadBytes)) as SessionUser;
    if (!parsed || typeof parsed.id !== 'string' || typeof parsed.role !== 'string') {
      return null;
    }
    if (!Number.isFinite(parsed.exp) || parsed.exp < nowMs) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
