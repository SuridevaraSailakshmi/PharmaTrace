import { NextResponse } from 'next/server';

export function handleMasterDataApiError(error: unknown, context: string): NextResponse {
  const err = error as Error;
  const message = err?.message || 'Internal server error';
  console.error(`[API] ${context} error:`, message);

  if (message === 'UNAUTHENTICATED') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (
    message === 'FORBIDDEN' ||
    message === 'INACTIVE_USER' ||
    message.includes('Unauthorized') ||
    message.includes('UNAUTHORIZED_UNIT')
  ) {
    return NextResponse.json({ error: message }, { status: 403 });
  }
  if (
    message.includes('VALIDATION_ERROR') ||
    message.includes('required') ||
    message.includes('Invalid') ||
    message.includes('cannot') ||
    message.includes('duplicate') ||
    message.includes('already exists')
  ) {
    return NextResponse.json({ error: message }, { status: 400 });
  }
  if (message.includes('Failed to load master data')) {
    return NextResponse.json({ error: 'Unable to load master data. Please retry.' }, { status: 500 });
  }
  return NextResponse.json(
    { error: 'Unable to complete master data operation. Please try again.' },
    { status: 500 }
  );
}
