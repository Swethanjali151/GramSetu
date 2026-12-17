import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkDuplicateCitizenGrievances } from '@/server/grievance-repository';

const checkDupSchema = z.object({
  village_jurisdiction_id: z.string().uuid(),
  category_id: z.string().uuid(),
  description: z.string().trim().min(5).max(2000),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = checkDupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const duplicates = checkDuplicateCitizenGrievances({
    villageId: parsed.data.village_jurisdiction_id,
    categoryId: parsed.data.category_id,
    description: parsed.data.description,
  });

  return NextResponse.json({ duplicates });
}
