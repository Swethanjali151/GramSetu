import { formatISO } from 'date-fns';
import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: 'gramsetu',
    timestamp: formatISO(new Date()),
  });
}
