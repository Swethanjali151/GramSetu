import { NextResponse, type NextRequest } from 'next/server';
import { resolveSessionUser } from '@/server/auth-session';
import { getGrievanceAccessContextById } from '@/server/grievance-repository';
import {
  canUserReadGrievanceMedia,
  getStoredMediaById,
  verifyMediaAccessToken,
} from '@/server/media-service';

export async function GET(
  request: NextRequest,
  context: { params: { photoId: string } },
) {
  const photoId = context.params.photoId;
  const exp = request.nextUrl.searchParams.get('exp');
  const sig = request.nextUrl.searchParams.get('sig');

  const tokenCheck = verifyMediaAccessToken(photoId, exp, sig);
  if (!tokenCheck.ok) {
    return NextResponse.json({ error: tokenCheck.error }, { status: tokenCheck.statusCode });
  }

  const stored = getStoredMediaById(photoId);
  if (!stored) {
    return NextResponse.json({ error: 'Media not found' }, { status: 404 });
  }

  const viewer = await resolveSessionUser();

  if (stored.grievanceId) {
    const accessCtx = getGrievanceAccessContextById(stored.grievanceId);
    if (accessCtx) {
      const allowed = canUserReadGrievanceMedia(viewer, accessCtx, {
        allowPublicIfConsented: true,
      });
      if (!allowed) {
        return NextResponse.json(
          { error: 'Forbidden: citizen photo is private.' },
          { status: 403 },
        );
      }
    }
  } else if (!viewer || viewer.id !== stored.uploadedBy) {
    return NextResponse.json(
      { error: 'Forbidden: unattached upload belongs to another user.' },
      { status: 403 },
    );
  }

  return new NextResponse(Buffer.from(stored.bytes), {
    status: 200,
    headers: {
      'Content-Type': stored.mimeType,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
