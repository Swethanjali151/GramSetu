export const MAX_PHOTO_BYTES = 300 * 1024; // Legacy inline data-URL cap
export const MAX_UPLOAD_MEDIA_BYTES = 5 * 1024 * 1024; // 5 MB cap for multipart/private storage uploads
export const MAX_PHOTOS_PER_KIND = 4;

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const DATA_URL_RE = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i;

export type DetectedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';
export type DetectedMediaMime = DetectedImageMime | 'application/pdf';

export interface UploadValidationResult {
  ok: true;
  mimeType: string;
  sizeBytes: number;
}

export interface UploadValidationError {
  ok: false;
  error: string;
  code?: 'INVALID_SIGNATURE' | 'FILE_TOO_LARGE' | 'EMPTY_FILE';
}

/**
 * Validates base64 image data URLs strictly by MIME allowlist (no SVG/HTML XSS)
 * and decoded byte length.
 */
export function validatePhotoDataUrl(
  dataUrl: string,
  maxBytes = MAX_PHOTO_BYTES,
): UploadValidationResult | UploadValidationError {
  const match = DATA_URL_RE.exec(dataUrl.trim());
  if (!match) {
    return {
      ok: false,
      error: 'Invalid image format. Only base64 JPEG, PNG, or WebP images are allowed.',
    };
  }

  const mimeType = (match[1] ?? '').toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
    return {
      ok: false,
      error: `Unsupported image type '${mimeType}'. Allowed types: JPEG, PNG, WebP.`,
    };
  }

  const base64Payload = match[2] ?? '';
  const sizeBytes = Buffer.from(base64Payload, 'base64').byteLength;
  if (sizeBytes <= 0 || sizeBytes > maxBytes) {
    return {
      ok: false,
      error: `Image size (${sizeBytes} bytes) exceeds the ${Math.round(maxBytes / 1024)} KB limit.`,
    };
  }

  return { ok: true, mimeType, sizeBytes };
}

/**
 * Inspects leading magic bytes of a raw buffer to determine true file type
 * independent of filename extension or Content-Type header.
 */
export function detectFileSignature(bytes: Uint8Array): DetectedMediaMime | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x45 && // E
    bytes[10] === 0x42 && // B
    bytes[11] === 0x50 // P
  ) {
    return 'image/webp';
  }

  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  ) {
    return 'application/pdf';
  }

  return null;
}

export function validateBinaryMedia(
  buffer: Uint8Array,
  options: { allowPdf?: boolean; maxBytes?: number } = {},
):
  | { ok: true; mimeType: DetectedMediaMime; sizeBytes: number }
  | { ok: false; code: 'INVALID_SIGNATURE' | 'FILE_TOO_LARGE' | 'EMPTY_FILE'; error: string } {
  const maxBytes = options.maxBytes ?? MAX_UPLOAD_MEDIA_BYTES;
  if (buffer.byteLength <= 0) {
    return { ok: false, code: 'EMPTY_FILE', error: 'Uploaded file is empty.' };
  }
  if (buffer.byteLength > maxBytes) {
    return {
      ok: false,
      code: 'FILE_TOO_LARGE',
      error: `File exceeds maximum allowed size of ${Math.round(maxBytes / (1024 * 1024))} MB.`,
    };
  }

  const detected = detectFileSignature(buffer);
  if (!detected || (detected === 'application/pdf' && !options.allowPdf)) {
    return {
      ok: false,
      code: 'INVALID_SIGNATURE',
      error: options.allowPdf
        ? 'Invalid file signature. Only genuine JPEG, PNG, WebP, or PDF files are allowed.'
        : 'Invalid file signature. Only genuine JPEG, PNG, or WebP images are allowed.',
    };
  }

  return { ok: true, mimeType: detected, sizeBytes: buffer.byteLength };
}
