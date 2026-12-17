import { NextResponse } from 'next/server';
import { getGlobalCostStore } from '@/server/cost-service';
import {
  generateSignedUrlForStoredMedia,
  getStoredMediaById,
  listMediaForGrievance,
} from '@/server/media-service';
import { staffErrorResponse } from '@/server/staff-api-helpers';
import { resolveStaffActor } from '@/server/staff-auth';
import { getAuthorizedGrievanceDetail, getStaffWorkspaceStore } from '@/server/staff-service';

export async function GET(
  _request: Request,
  context: { params: { id: string } },
) {
  try {
    const actor = await resolveStaffActor();
    const detail = getAuthorizedGrievanceDetail(
      getStaffWorkspaceStore(),
      actor,
      context.params.id,
    );

    const media = listMediaForGrievance(detail.item.id);
    const beforePhotos = [];
    const afterPhotos = [];
    for (const m of media) {
      if (m.kind === 'before') {
        beforePhotos.push({
          id: m.id,
          kind: m.kind,
          mimeType: m.mimeType,
          signedUrl: await generateSignedUrlForStoredMedia(m),
          createdAt: m.createdAt,
        });
      } else if (m.kind === 'after') {
        afterPhotos.push({
          id: m.id,
          kind: m.kind,
          mimeType: m.mimeType,
          signedUrl: await generateSignedUrlForStoredMedia(m),
          createdAt: m.createdAt,
        });
      }
    }

    const costStore = getGlobalCostStore();
    const costSummary = costStore.summaries.get(detail.item.id) ?? null;
    const rawEntries = costStore.entries.get(detail.item.id) ?? [];
    const costEntries = await Promise.all(
      rawEntries.map(async (e) => {
        let receiptSignedUrl: string | null = null;
        if (e.receipt_media_id) {
          const mediaObj = getStoredMediaById(e.receipt_media_id);
          if (mediaObj) {
            receiptSignedUrl = await generateSignedUrlForStoredMedia(mediaObj);
          }
        }
        return {
          ...e,
          receipt_signed_url: receiptSignedUrl,
        };
      }),
    );

    return NextResponse.json({
      ...detail,
      beforePhotos,
      afterPhotos,
      costSummary,
      costEntries,
    });
  } catch (err) {
    return staffErrorResponse(err);
  }
}
