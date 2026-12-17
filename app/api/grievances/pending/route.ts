import { NextResponse } from 'next/server';
import { listPublicPendingTooLong } from '@/server/grievance-repository';

export async function GET() {
  const items = await listPublicPendingTooLong();
  return NextResponse.json({ items });
}
