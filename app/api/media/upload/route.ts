import { NextResponse } from 'next/server';
import { DEFAULT_LOCALE, isLocale } from '@/lib/i18n/locales';
import { AuthRequiredError, requireSessionUser } from '@/server/auth-session';
import {
  generateSignedUrlForStoredMedia,
  listMediaForGrievance,
  MediaServiceError,
  processAndStoreMedia,
  type MediaKind,
} from '@/server/media-service';
import { checkSameOriginCsrf } from '@/server/security';

export async function POST(request: Request) {
  const csrfError = checkSameOriginCsrf(request);
  if (csrfError) return csrfError;

  try {
    const user = await requireSessionUser();
    const formData = await request.formData();

    const fileEntry = formData.get('file');
    const kindRaw = String(formData.get('kind') ?? 'before');
    const grievanceIdRaw = formData.get('grievanceId');
    const grievanceId =
      typeof grievanceIdRaw === 'string' && grievanceIdRaw ? grievanceIdRaw : null;
    const rawLocale = String(formData.get('locale') ?? user.preferredLanguage ?? DEFAULT_LOCALE);
    const locale = isLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;

    if (kindRaw !== 'before' && kindRaw !== 'after' && kindRaw !== 'receipt') {
      return NextResponse.json({ error: 'Invalid upload kind' }, { status: 400 });
    }
    const kind: MediaKind = kindRaw;

    if ((kind === 'after' || kind === 'receipt') && user.role === 'citizen') {
      return NextResponse.json(
        { error: 'Only officers or admins can upload after-resolution photos or cost receipts.' },
        { status: 403 },
      );
    }

    if (!(fileEntry instanceof File)) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    const arrayBuffer = await fileEntry.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    const existingCountForKind = grievanceId
      ? listMediaForGrievance(grievanceId).filter((m) => m.kind === kind).length
      : Number(formData.get('pendingCount') ?? 0);

    const stored = await processAndStoreMedia({
      bytes,
      kind,
      uploadedBy: user.id,
      grievanceId,
      existingCountForKind,
      locale,
    });

    const signedUrl = await generateSignedUrlForStoredMedia(stored);

    return NextResponse.json(
      {
        mediaId: stored.id,
        kind: stored.kind,
        storagePath: stored.storagePath,
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        exifStripped: stored.exifStripped,
        signedUrl,
      },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof AuthRequiredError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof MediaServiceError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.statusCode });
    }
    return NextResponse.json({ error: 'Media upload failed.' }, { status: 400 });
  }
}
