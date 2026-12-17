import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { SessionUser } from '@/lib/auth/token';
import { FICTIONAL_CATEGORIES, FICTIONAL_JURISDICTIONS } from '@/lib/data/fictional-seed';
import type { Locale } from '@/lib/i18n/locales';
import { createAdminSupabaseClient } from '@/lib/supabase/server';
import {
  MAX_PHOTOS_PER_KIND,
  MAX_UPLOAD_MEDIA_BYTES,
  validateBinaryMedia,
  type DetectedMediaMime,
} from '@/lib/validation/upload';
import { isJurisdictionDescendant } from '@/server/staff-auth';

export const PRIVATE_MEDIA_BUCKET = 'grievance-media';
export const DEFAULT_SIGNED_URL_TTL_SECONDS = 300; // 5 minutes

export type MediaKind = 'before' | 'after' | 'receipt';

export interface StoredMediaObject {
  id: string;
  grievanceId: string | null;
  uploadedBy: string;
  kind: MediaKind;
  storagePath: string;
  mimeType: DetectedMediaMime;
  sizeBytes: number;
  exifStripped: boolean;
  bytes: Uint8Array;
  createdAt: string;
}

export class MediaServiceError extends Error {
  constructor(
    public readonly statusCode: 400 | 401 | 403 | 404 | 410,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'MediaServiceError';
  }
}

const LOCALIZED_MEDIA_ERRORS: Record<
  Locale,
  {
    invalidSignatureImage: string;
    invalidSignatureReceipt: string;
    tooLarge: string;
    maxFour: string;
  }
> = {
  en: {
    invalidSignatureImage:
      'Invalid file content. Only genuine JPEG, PNG, or WebP photos are accepted.',
    invalidSignatureReceipt:
      'Invalid file content. Only genuine JPEG, PNG, WebP, or PDF receipts are accepted.',
    tooLarge: 'File is larger than 5 MB. Please choose a smaller photo.',
    maxFour: 'You can upload at most 4 photos for this section.',
  },
  hi: {
    invalidSignatureImage:
      'अमान्य फ़ाइल। केवल असली JPEG, PNG या WebP फ़ोटो ही स्वीकार की जाती हैं।',
    invalidSignatureReceipt:
      'अमान्य रसीद फ़ाइल। केवल JPEG, PNG, WebP या PDF ही अपलोड करें।',
    tooLarge: 'फ़ाइल 5 MB से बड़ी है। कृपया छोटी फ़ोटो चुनें।',
    maxFour: 'आप इस भाग में अधिकतम 4 फ़ोटो ही अपलोड कर सकते हैं।',
  },
  te: {
    invalidSignatureImage:
      'చెల్లని ఫైల్. అసలైన JPEG, PNG లేదా WebP ఫోటోలు మాత్రమే అనుమతించబడతాయి.',
    invalidSignatureReceipt:
      'చెల్లని రసీదు ఫైల్. JPEG, PNG, WebP లేదా PDF మాత్రమే అప్‌లోడ్ చేయండి.',
    tooLarge: 'ఫైల్ 5 MB కంటే పెద్దదిగా ఉంది. దయచేసి చిన్న ఫోటో ఎంచుకోండి.',
    maxFour: 'ఈ విభాగంలో గరిష్టంగా 4 ఫోటోలు మాత్రమే అప్‌లోడ్ చేయగలరు.',
  },
};

function getMediaSigningSecret(): string {
  return process.env.CRON_SECRET || 'gramsetu-local-dev-media-secret';
}

function getMediaVault(): Map<string, StoredMediaObject> {
  const g = globalThis as typeof globalThis & {
    __gramsetuPrivateMediaVault?: Map<string, StoredMediaObject>;
  };
  if (!g.__gramsetuPrivateMediaVault) {
    g.__gramsetuPrivateMediaVault = new Map<string, StoredMediaObject>();
  }
  return g.__gramsetuPrivateMediaVault;
}

function hasLiveSupabaseStorage(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return Boolean(
    url &&
      serviceKey &&
      !url.includes('your-project-id') &&
      !url.includes('example.supabase.co') &&
      !serviceKey.includes('your-supabase-service-role-key'),
  );
}

/**
 * Strips EXIF, GPS, XMP, IPTC, and comment metadata segments from JPEG, PNG, and WebP buffers.
 */
export function stripImageMetadata(
  input: Uint8Array,
  mimeType: DetectedMediaMime,
): { bytes: Uint8Array; stripped: boolean } {
  if (mimeType === 'application/pdf') {
    return { bytes: input, stripped: false };
  }

  if (mimeType === 'image/jpeg') {
    return { bytes: stripJpegMetadata(input), stripped: true };
  }

  if (mimeType === 'image/png') {
    return { bytes: stripPngMetadata(input), stripped: true };
  }

  if (mimeType === 'image/webp') {
    return { bytes: stripWebpMetadata(input), stripped: true };
  }

  return { bytes: input, stripped: false };
}

function stripJpegMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return bytes;
  }

  const out: number[] = [0xff, 0xd8];
  let offset = 2;

  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) {
      // Append remaining raw bytes safely
      for (let i = offset; i < bytes.length; i++) out.push(bytes[i]!);
      break;
    }

    // Skip fill 0xFF bytes
    while (offset < bytes.length && bytes[offset] === 0xff) {
      offset++;
    }
    if (offset >= bytes.length) break;

    const marker = bytes[offset]!;
    offset++;

    // EOI (0xD9) or standalone markers RST0..RST7 (0xD0..0xD7), TEM (0x01)
    if (marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      out.push(0xff, marker);
      if (marker === 0xd9) break;
      continue;
    }

    // SOS (0xDA): copy marker + entropy-coded scan data up to end of stream
    if (marker === 0xda) {
      out.push(0xff, marker);
      for (let i = offset; i < bytes.length; i++) out.push(bytes[i]!);
      break;
    }

    if (offset + 2 > bytes.length) break;
    const segmentLength = (bytes[offset]! << 8) | bytes[offset + 1]!;
    if (segmentLength < 2 || offset + segmentLength > bytes.length) {
      for (let i = offset - 2; i < bytes.length; i++) out.push(bytes[i]!);
      break;
    }

    // Strip APP1..APP15 (0xE1..0xEF — EXIF, GPS, XMP, IPTC, ICC) and COM (0xFE)
    const shouldStrip = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!shouldStrip) {
      out.push(0xff, marker);
      for (let i = 0; i < segmentLength; i++) {
        out.push(bytes[offset + i]!);
      }
    }

    offset += segmentLength;
  }

  return new Uint8Array(out);
}

function stripPngMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 8) return bytes;
  const out: number[] = Array.from(bytes.slice(0, 8));
  let offset = 8;
  const stripTypes = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);

  while (offset + 12 <= bytes.length) {
    const length =
      ((bytes[offset]! << 24) >>> 0) |
      (bytes[offset + 1]! << 16) |
      (bytes[offset + 2]! << 8) |
      bytes[offset + 3]!;
    const type = String.fromCharCode(
      bytes[offset + 4]!,
      bytes[offset + 5]!,
      bytes[offset + 6]!,
      bytes[offset + 7]!,
    );
    const totalChunkLen = 12 + length;
    if (offset + totalChunkLen > bytes.length) break;

    if (!stripTypes.has(type)) {
      for (let i = 0; i < totalChunkLen; i++) {
        out.push(bytes[offset + i]!);
      }
    }

    offset += totalChunkLen;
    if (type === 'IEND') break;
  }

  return new Uint8Array(out);
}

function stripWebpMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 12) return bytes;
  const chunks: Uint8Array[] = [];
  let offset = 12;

  while (offset + 8 <= bytes.length) {
    const fourCC = String.fromCharCode(
      bytes[offset]!,
      bytes[offset + 1]!,
      bytes[offset + 2]!,
      bytes[offset + 3]!,
    );
    const chunkSize =
      bytes[offset + 4]! |
      (bytes[offset + 5]! << 8) |
      (bytes[offset + 6]! << 16) |
      ((bytes[offset + 7]! << 24) >>> 0);
    const paddedSize = chunkSize + (chunkSize % 2);
    const totalLen = 8 + paddedSize;
    if (offset + totalLen > bytes.length) break;

    if (fourCC !== 'EXIF' && fourCC !== 'XMP ') {
      const slice = new Uint8Array(bytes.slice(offset, offset + totalLen));
      if (fourCC === 'VP8X' && slice.length >= 9) {
        // Clear XMP (bit 2 -> 0x04) and EXIF (bit 3 -> 0x08) feature bits
        slice[8] = slice[8]! & ~0x0c;
      }
      chunks.push(slice);
    }

    offset += totalLen;
  }

  const payloadSize = chunks.reduce((sum, c) => sum + c.length, 4);
  const result = new Uint8Array(8 + payloadSize);
  result.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  result[4] = payloadSize & 0xff;
  result[5] = (payloadSize >> 8) & 0xff;
  result[6] = (payloadSize >> 16) & 0xff;
  result[7] = (payloadSize >> 24) & 0xff;
  result.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP

  let writePtr = 12;
  for (const chunk of chunks) {
    result.set(chunk, writePtr);
    writePtr += chunk.length;
  }
  return result;
}

export function getExtensionForMime(mime: DetectedMediaMime): string {
  switch (mime) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'application/pdf':
      return 'pdf';
  }
}

export async function processAndStoreMedia(params: {
  bytes: Uint8Array;
  kind: MediaKind;
  uploadedBy: string;
  grievanceId?: string | null;
  existingCountForKind?: number;
  locale?: Locale;
}): Promise<StoredMediaObject> {
  const locale = params.locale ?? 'en';
  const msg = LOCALIZED_MEDIA_ERRORS[locale];
  const allowPdf = params.kind === 'receipt';

  if (
    params.kind !== 'receipt' &&
    typeof params.existingCountForKind === 'number' &&
    params.existingCountForKind >= MAX_PHOTOS_PER_KIND
  ) {
    throw new MediaServiceError(400, 'MAX_PHOTOS_EXCEEDED', msg.maxFour);
  }

  const check = validateBinaryMedia(params.bytes, {
    allowPdf,
    maxBytes: MAX_UPLOAD_MEDIA_BYTES,
  });

  if (!check.ok) {
    if (check.code === 'FILE_TOO_LARGE') {
      throw new MediaServiceError(400, 'FILE_TOO_LARGE', msg.tooLarge);
    }
    throw new MediaServiceError(
      400,
      'INVALID_SIGNATURE',
      allowPdf ? msg.invalidSignatureReceipt : msg.invalidSignatureImage,
    );
  }

  const stripped = stripImageMetadata(params.bytes, check.mimeType);
  const id = randomUUID();
  const ext = getExtensionForMime(check.mimeType);
  const folder = params.grievanceId ?? 'pending';
  const storagePath = `${params.kind}/${folder}/${id}.${ext}`;
  const createdAt = new Date().toISOString();

  if (hasLiveSupabaseStorage()) {
    try {
      const admin = createAdminSupabaseClient();
      const { error } = await admin.storage
        .from(PRIVATE_MEDIA_BUCKET)
        .upload(storagePath, stripped.bytes, {
          contentType: check.mimeType,
          upsert: false,
        });
      if (error) {
        throw new MediaServiceError(400, 'STORAGE_UPLOAD_FAILED', error.message);
      }
    } catch (err) {
      if (err instanceof MediaServiceError) throw err;
    }
  }

  const record: StoredMediaObject = {
    id,
    grievanceId: params.grievanceId ?? null,
    uploadedBy: params.uploadedBy,
    kind: params.kind,
    storagePath,
    mimeType: check.mimeType,
    sizeBytes: stripped.bytes.byteLength,
    exifStripped: stripped.stripped,
    bytes: stripped.bytes,
    createdAt,
  };

  getMediaVault().set(id, record);
  return record;
}

export function attachMediaToGrievance(params: {
  mediaIds: string[];
  grievanceId: string;
  uploadedBy: string;
  expectedKind: MediaKind;
}): StoredMediaObject[] {
  const vault = getMediaVault();
  const existingForGrievance = Array.from(vault.values()).filter(
    (m) => m.grievanceId === params.grievanceId && m.kind === params.expectedKind,
  );

  if (existingForGrievance.length + params.mediaIds.length > MAX_PHOTOS_PER_KIND) {
    throw new MediaServiceError(
      400,
      'MAX_PHOTOS_EXCEEDED',
      LOCALIZED_MEDIA_ERRORS.en.maxFour,
    );
  }

  const attached: StoredMediaObject[] = [];
  for (const id of params.mediaIds) {
    const obj = vault.get(id);
    if (!obj) {
      throw new MediaServiceError(404, 'MEDIA_NOT_FOUND', `Photo '${id}' not found.`);
    }
    if (obj.uploadedBy !== params.uploadedBy) {
      throw new MediaServiceError(403, 'FORBIDDEN', 'Cannot attach another user’s uploaded photo.');
    }
    if (obj.kind !== params.expectedKind) {
      throw new MediaServiceError(400, 'WRONG_KIND', 'Photo kind mismatch.');
    }
    if (obj.grievanceId && obj.grievanceId !== params.grievanceId) {
      throw new MediaServiceError(403, 'FORBIDDEN', 'Photo already belongs to another grievance.');
    }
    obj.grievanceId = params.grievanceId;
    attached.push(obj);
  }

  return attached;
}

export function listMediaForGrievance(grievanceId: string): StoredMediaObject[] {
  const results: StoredMediaObject[] = [];
  for (const obj of Array.from(getMediaVault().values())) {
    if (obj.grievanceId === grievanceId) {
      results.push(obj);
    }
  }
  return results.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function getStoredMediaById(mediaId: string): StoredMediaObject | null {
  return getMediaVault().get(mediaId) ?? null;
}

export function signMediaAccessToken(
  mediaId: string,
  ttlSeconds = DEFAULT_SIGNED_URL_TTL_SECONDS,
  nowMs = Date.now(),
): { exp: number; sig: string; url: string } {
  const exp = nowMs + ttlSeconds * 1000;
  const payload = `${mediaId}:${exp}`;
  const sig = createHmac('sha256', getMediaSigningSecret()).update(payload).digest('hex');
  return {
    exp,
    sig,
    url: `/api/media/signed/${encodeURIComponent(mediaId)}?exp=${exp}&sig=${sig}`,
  };
}

export function verifyMediaAccessToken(
  mediaId: string,
  expStr: string | null,
  sig: string | null,
  nowMs = Date.now(),
): { ok: true } | { ok: false; statusCode: 403 | 410; error: string } {
  if (!expStr || !sig) {
    return { ok: false, statusCode: 403, error: 'Missing signed media token.' };
  }

  const exp = Number(expStr);
  if (!Number.isFinite(exp)) {
    return { ok: false, statusCode: 403, error: 'Invalid signed URL expiration.' };
  }

  const payload = `${mediaId}:${exp}`;
  const expectedSig = createHmac('sha256', getMediaSigningSecret()).update(payload).digest('hex');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, statusCode: 403, error: 'Invalid media signature.' };
  }

  if (nowMs > exp) {
    return { ok: false, statusCode: 410, error: 'Signed media URL has expired.' };
  }

  return { ok: true };
}

export interface GrievanceAccessContext {
  citizenId: string;
  categoryId: string;
  jurisdictionId: string;
  currentLevel: number;
  currentOfficerId: string | null;
  consentPublicIdentity: boolean;
}

export function canUserReadGrievanceMedia(
  user: SessionUser | null,
  grievance: GrievanceAccessContext,
  options: { allowPublicIfConsented?: boolean } = {},
): boolean {
  if (user) {
    if (user.role === 'super_admin' || user.role === 'dept_admin') {
      return true;
    }
    if (grievance.citizenId === user.id) {
      return true;
    }
    if (user.role === 'officer' && user.level !== null && user.jurisdictionId) {
      const cat = FICTIONAL_CATEGORIES.find((c) => c.id === grievance.categoryId);
      const deptMatch = !user.departmentId || cat?.department_id === user.departmentId;
      const levelMatch = user.level === grievance.currentLevel || user.officerId === grievance.currentOfficerId;
      const jurMatch = isJurisdictionDescendant(
        user.jurisdictionId,
        grievance.jurisdictionId,
        FICTIONAL_JURISDICTIONS,
      );
      if (deptMatch && levelMatch && jurMatch) {
        return true;
      }
    }
  }

  if (options.allowPublicIfConsented && grievance.consentPublicIdentity) {
    return true;
  }

  return false;
}

export async function generateSignedUrlForStoredMedia(
  media: StoredMediaObject,
  ttlSeconds = DEFAULT_SIGNED_URL_TTL_SECONDS,
): Promise<string> {
  if (hasLiveSupabaseStorage()) {
    try {
      const admin = createAdminSupabaseClient();
      const { data } = await admin.storage
        .from(PRIVATE_MEDIA_BUCKET)
        .createSignedUrl(media.storagePath, ttlSeconds);
      if (data?.signedUrl) {
        return data.signedUrl;
      }
    } catch {
      // Fallback to signed API route below
    }
  }
  return signMediaAccessToken(media.id, ttlSeconds).url;
}
