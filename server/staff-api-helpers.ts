import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { CostValidationError } from '@/server/cost-service';
import { MediaServiceError } from '@/server/media-service';
import { StaffAuthError } from '@/server/staff-auth';

export function staffErrorResponse(err: unknown) {
  if (err instanceof StaffAuthError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: err.code === 'UNAUTHENTICATED' ? 401 : 403 },
    );
  }
  if (err instanceof CostValidationError) {
    return NextResponse.json({ error: err.message }, { status: err.statusCode });
  }
  if (err instanceof MediaServiceError) {
    return NextResponse.json({ error: err.message, code: err.code }, { status: err.statusCode });
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      { error: 'Validation failed', details: err.flatten() },
      { status: 400 },
    );
  }
  if (err instanceof Error) {
    if (err.message.toLowerCase().includes('not found')) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    if (err.message.toLowerCase().includes('forbidden')) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
  return NextResponse.json({ error: 'Unexpected error' }, { status: 500 });
}
