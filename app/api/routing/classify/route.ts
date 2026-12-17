import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSeedRoutingData } from '@/server/grievance-repository';
import { routeGrievance } from '@/server/routing';

const classifySchema = z.object({
  description: z.string().trim().min(3).max(4000),
  village_jurisdiction_id: z
    .string()
    .uuid()
    .default('10000000-0000-4000-8000-000000001001'),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = classifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const result = await routeGrievance(parsed.data, { data: getSeedRoutingData() });

  return NextResponse.json({
    category_id: result.category_id,
    confidence: result.confidence,
    needs_confirmation: result.needs_confirmation,
    top_candidates: result.top_candidates,
  });
}
