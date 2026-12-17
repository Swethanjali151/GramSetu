import { createHash, createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { z } from 'zod';

export const OTP_COOKIE_NAME = 'gramsetu_verified_phone';
export const OTP_EXPIRY_MS = 10 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;

export interface OtpProvider {
  readonly name: string;
  sendOtp(phone: string, code: string): Promise<{ delivered: boolean; devCode?: string }>;
}

interface StoredOtpChallenge {
  phone: string;
  otpHash: string;
  expiresAt: number;
  attempts: number;
  verifiedAt: number | null;
}

export const phoneSchema = z
  .string()
  .trim()
  .transform((val) => val.replace(/[\s-]/g, ''))
  .transform((val) => (/^[6-9]\d{9}$/.test(val) ? `+91${val}` : val))
  .refine((val) => /^\+[1-9]\d{9,14}$/.test(val), {
    message: 'Enter a valid 10-digit Indian mobile number or E.164 phone number',
  });

export const otpRequestSchema = z.object({
  phone: phoneSchema,
});

export const otpVerifySchema = z.object({
  phone: phoneSchema,
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
});

/**
 * Development / Demo mock OTP provider.
 * Replace with Twilio / MSG91 / Supabase Phone Auth in production.
 */
export class MockOtpProvider implements OtpProvider {
  readonly name = 'MockOtpProvider (Dev/Demo)';
  readonly sentCodes = new Map<string, string>();

  async sendOtp(phone: string, code: string): Promise<{ delivered: boolean; devCode?: string }> {
    this.sentCodes.set(phone, code);
    const showDevCode = process.env.NODE_ENV !== 'production';
    return {
      delivered: true,
      devCode: showDevCode ? code : undefined,
    };
  }
}

export interface OtpStore {
  saveChallenge(challenge: StoredOtpChallenge): Promise<void>;
  getLatestChallenge(phone: string): Promise<StoredOtpChallenge | null>;
  updateChallenge(phone: string, patch: Partial<StoredOtpChallenge>): Promise<void>;
}

export function createInMemoryOtpStore(): OtpStore {
  const map = new Map<string, StoredOtpChallenge>();
  return {
    async saveChallenge(c) {
      map.set(c.phone, { ...c });
    },
    async getLatestChallenge(phone) {
      const found = map.get(phone);
      return found ? { ...found } : null;
    },
    async updateChallenge(phone, patch) {
      const curr = map.get(phone);
      if (curr) map.set(phone, { ...curr, ...patch });
    },
  };
}

export function getGlobalOtpStore(): OtpStore {
  const g = globalThis as typeof globalThis & { __gramsetuOtpStore?: OtpStore };
  if (!g.__gramsetuOtpStore) {
    g.__gramsetuOtpStore = createInMemoryOtpStore();
  }
  return g.__gramsetuOtpStore;
}

function getOtpSigningSecret(): string {
  return process.env.CRON_SECRET || 'gramsetu-local-dev-otp-secret';
}

export function hashOtp(phone: string, code: string): string {
  return createHmac('sha256', getOtpSigningSecret()).update(`${phone}:${code}`).digest('hex');
}

export function hashPhoneIdentifier(phone: string): string {
  return createHash('sha256').update(`${getOtpSigningSecret()}:${phone}`).digest('hex');
}

export function signVerifiedPhoneToken(phone: string, now = new Date()): string {
  const payload = `${phone}|${now.getTime()}`;
  const sig = createHmac('sha256', getOtpSigningSecret()).update(payload).digest('hex');
  return `${Buffer.from(payload).toString('base64url')}.${sig}`;
}

export function verifyPhoneToken(
  token: string | undefined,
  maxAgeMs = 24 * 60 * 60 * 1000,
): string | null {
  if (!token) return null;
  const dot = token.lastIndexOf('.');
  if (dot <= 0) return null;

  const encoded = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  let payload: string;
  try {
    payload = Buffer.from(encoded, 'base64url').toString('utf8');
  } catch {
    return null;
  }

  const expectedSig = createHmac('sha256', getOtpSigningSecret()).update(payload).digest('hex');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return null;
  }

  const [phone, tsStr] = payload.split('|');
  const ts = Number(tsStr);
  if (!phone || !Number.isFinite(ts)) return null;
  if (Date.now() - ts > maxAgeMs) return null;
  return phone;
}

export async function requestPhoneOtp(
  rawPhone: string,
  options: { store?: OtpStore; provider?: OtpProvider; now?: Date; fixedCode?: string } = {},
): Promise<{ phone: string; expiresAt: string; devCode?: string }> {
  const phone = phoneSchema.parse(rawPhone);
  const store = options.store ?? getGlobalOtpStore();
  const provider = options.provider ?? new MockOtpProvider();
  const now = options.now ?? new Date();

  const code = options.fixedCode ?? String(randomInt(100_000, 1_000_000));
  const otpHash = hashOtp(phone, code);
  const expiresAt = now.getTime() + OTP_EXPIRY_MS;

  await store.saveChallenge({
    phone,
    otpHash,
    expiresAt,
    attempts: 0,
    verifiedAt: null,
  });

  const sent = await provider.sendOtp(phone, code);
  return {
    phone,
    expiresAt: new Date(expiresAt).toISOString(),
    devCode: sent.devCode,
  };
}

export async function verifyPhoneOtp(
  rawPhone: string,
  code: string,
  options: { store?: OtpStore; now?: Date } = {},
): Promise<{ ok: true; phone: string; token: string } | { ok: false; error: string }> {
  const parsed = otpVerifySchema.safeParse({ phone: rawPhone, code });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid OTP input' };
  }

  const store = options.store ?? getGlobalOtpStore();
  const now = options.now ?? new Date();
  const challenge = await store.getLatestChallenge(parsed.data.phone);

  if (!challenge) {
    return { ok: false, error: 'No OTP challenge found. Request a new OTP.' };
  }
  if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
    return { ok: false, error: 'Too many incorrect OTP attempts. Request a new OTP.' };
  }
  if (now.getTime() > challenge.expiresAt) {
    return { ok: false, error: 'OTP expired. Please request a new OTP.' };
  }

  const expectedHash = hashOtp(parsed.data.phone, parsed.data.code);
  const a = Buffer.from(challenge.otpHash);
  const b = Buffer.from(expectedHash);
  const matches = a.length === b.length && timingSafeEqual(a, b);

  if (!matches) {
    await store.updateChallenge(parsed.data.phone, { attempts: challenge.attempts + 1 });
    return { ok: false, error: 'Incorrect OTP code.' };
  }

  await store.updateChallenge(parsed.data.phone, { verifiedAt: now.getTime() });
  const token = signVerifiedPhoneToken(parsed.data.phone, now);
  return { ok: true, phone: parsed.data.phone, token };
}

export function getVerifiedPhoneFromCookies(): string | null {
  const cookieStore = cookies();
  return verifyPhoneToken(cookieStore.get(OTP_COOKIE_NAME)?.value);
}
