import { NextResponse } from 'next/server';
import { z } from 'zod';
import { resolveSessionUser } from '@/server/auth-session';
import { getPublicGrievanceByCode } from '@/server/grievance-repository';

const codeSchema = z
  .string()
  .trim()
  .regex(/^GS-\d{4}-\d{6}$/i);

export async function GET(_request: Request, context: { params: { code: string } }) {
  const parsed = codeSchema.safeParse(context.params.code);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid complaint code format' }, { status: 400 });
  }

  const viewer = await resolveSessionUser();
  const grievance = await getPublicGrievanceByCode(parsed.data, viewer);
  if (!grievance) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  return NextResponse.json(grievance);
}
