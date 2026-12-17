import { describe, expect, it } from 'vitest';
import { MAX_UPLOAD_MEDIA_BYTES } from '@/lib/validation/upload';
import {
  attachMediaToGrievance,
  canUserReadGrievanceMedia,
  MediaServiceError,
  processAndStoreMedia,
  signMediaAccessToken,
  stripImageMetadata,
  verifyMediaAccessToken,
} from '@/server/media-service';

function makeMinimalJpegWithExif(): Uint8Array {
  // SOI + APP1 (EXIF with GPS marker text) + SOS + scan data + EOI
  const exifPayload = Buffer.from('Exif\0\0GPSLatitude=16.5062,GPSLongitude=80.6480', 'ascii');
  const segLen = 2 + exifPayload.length;
  const header = Buffer.from([0xff, 0xd8, 0xff, 0xe1, (segLen >> 8) & 0xff, segLen & 0xff]);
  const sosAndEoi = Buffer.from([
    0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0xff, 0xd9,
  ]);
  return new Uint8Array(Buffer.concat([header, exifPayload, sosAndEoi]));
}

function makeMinimalPngWithExif(): Uint8Array {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const makeChunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crc = Buffer.alloc(4);
    return Buffer.concat([len, typeBuf, data, crc]);
  };
  const ihdr = makeChunk('IHDR', Buffer.alloc(13));
  const exif = makeChunk('eXIf', Buffer.from('GPSLocationSecret', 'ascii'));
  const iend = makeChunk('IEND', Buffer.alloc(0));
  return new Uint8Array(Buffer.concat([sig, ihdr, exif, iend]));
}

describe('Media upload security, magic bytes, EXIF stripping & signed URLs', () => {
  it('rejects a renamed non-image file (e.g. HTML/script disguised as .jpg) with localized errors', async () => {
    const fakeJpg = new Uint8Array(Buffer.from('<script>alert("xss")</script>', 'utf8'));

    await expect(
      processAndStoreMedia({
        bytes: fakeJpg,
        kind: 'before',
        uploadedBy: 'citizen-1',
        locale: 'en',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_SIGNATURE', statusCode: 400 });

    await expect(
      processAndStoreMedia({
        bytes: fakeJpg,
        kind: 'before',
        uploadedBy: 'citizen-1',
        locale: 'te',
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_SIGNATURE',
      message: expect.stringContaining('చెల్లని'),
    });
  });

  it('rejects files over 5 MB and rejects uploading a 5th photo', async () => {
    const oversizedJpeg = new Uint8Array(MAX_UPLOAD_MEDIA_BYTES + 100);
    oversizedJpeg[0] = 0xff;
    oversizedJpeg[1] = 0xd8;
    oversizedJpeg[2] = 0xff;

    await expect(
      processAndStoreMedia({
        bytes: oversizedJpeg,
        kind: 'before',
        uploadedBy: 'citizen-1',
      }),
    ).rejects.toMatchObject({ code: 'FILE_TOO_LARGE', statusCode: 400 });

    const validJpeg = makeMinimalJpegWithExif();
    const ids: string[] = [];
    for (let i = 0; i < 4; i++) {
      const stored = await processAndStoreMedia({
        bytes: validJpeg,
        kind: 'before',
        uploadedBy: 'citizen-1',
        existingCountForKind: i,
      });
      ids.push(stored.id);
    }

    await expect(
      processAndStoreMedia({
        bytes: validJpeg,
        kind: 'before',
        uploadedBy: 'citizen-1',
        existingCountForKind: 4,
      }),
    ).rejects.toMatchObject({ code: 'MAX_PHOTOS_EXCEEDED', statusCode: 400 });

    // Attaching a 5th photo to an existing grievance also fails
    attachMediaToGrievance({
      mediaIds: ids,
      grievanceId: 'g-max-test',
      uploadedBy: 'citizen-1',
      expectedKind: 'before',
    });

    const fifth = await processAndStoreMedia({
      bytes: validJpeg,
      kind: 'before',
      uploadedBy: 'citizen-1',
      existingCountForKind: 0,
    });
    expect(() =>
      attachMediaToGrievance({
        mediaIds: [fifth.id],
        grievanceId: 'g-max-test',
        uploadedBy: 'citizen-1',
        expectedKind: 'before',
      }),
    ).toThrow(MediaServiceError);
  });

  it('strips EXIF GPS metadata from JPEG and PNG uploads before storing', async () => {
    const jpegWithGps = makeMinimalJpegWithExif();
    const storedJpeg = await processAndStoreMedia({
      bytes: jpegWithGps,
      kind: 'before',
      uploadedBy: 'citizen-1',
    });

    expect(storedJpeg.exifStripped).toBe(true);
    const decodedJpeg = Buffer.from(storedJpeg.bytes).toString('ascii');
    expect(decodedJpeg).not.toContain('GPSLatitude');
    expect(decodedJpeg).not.toContain('Exif');

    const pngWithGps = makeMinimalPngWithExif();
    const strippedPng = stripImageMetadata(pngWithGps, 'image/png');
    expect(Buffer.from(strippedPng.bytes).toString('ascii')).not.toContain('GPSLocationSecret');
  });

  it('enforces citizen photo privacy isolation and signed URL expiration', () => {
    const ctx = {
      citizenId: 'citizen-owner',
      categoryId: '30000000-0000-4000-8000-000000000002',
      jurisdictionId: '10000000-0000-4000-8000-000000001001',
      currentLevel: 1,
      currentOfficerId: '40000000-0000-4000-8000-000000000001',
      consentPublicIdentity: false,
    };

    const otherCitizen = {
      id: 'citizen-other',
      role: 'citizen' as const,
      fullName: 'Other Citizen',
      phone: '+919999999999',
      email: null,
      villageId: null,
      preferredLanguage: 'en' as const,
      consentPublicIdentity: false,
      officerId: null,
      departmentId: null,
      jurisdictionId: null,
      level: null,
      exp: Date.now() + 60_000,
    };

    // Another citizen cannot read private photos
    expect(canUserReadGrievanceMedia(otherCitizen, ctx, { allowPublicIfConsented: true })).toBe(
      false,
    );
    // Owner can always read
    expect(
      canUserReadGrievanceMedia({ ...otherCitizen, id: 'citizen-owner' }, ctx, {
        allowPublicIfConsented: true,
      }),
    ).toBe(true);

    // Signed URLs expire cleanly
    const t0 = 1_700_000_000_000;
    const signed = signMediaAccessToken('photo-123', 60, t0);
    expect(
      verifyMediaAccessToken('photo-123', String(signed.exp), signed.sig, t0 + 30_000).ok,
    ).toBe(true);
    const expired = verifyMediaAccessToken(
      'photo-123',
      String(signed.exp),
      signed.sig,
      t0 + 61_000,
    );
    expect(expired.ok).toBe(false);
    if (!expired.ok) {
      expect(expired.statusCode).toBe(410);
    }
  });
});
