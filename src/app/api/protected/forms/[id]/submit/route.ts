import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { FormsService, FormValidationError } from '@/services/forms/forms.service';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json().catch(() => null);
    if (!body || typeof body.values !== 'object' || body.values === null || Array.isArray(body.values)) {
      return NextResponse.json(
        { error: 'Invalid request payload: values object is required.' },
        { status: 400 }
      );
    }

    const submissionKey =
      request.headers.get('idempotency-key') ||
      request.headers.get('x-idempotency-key') ||
      (typeof body.submissionKey === 'string' ? body.submissionKey : null);

    const result = await FormsService.submitForm(user.id, id, {
      values: body.values as Record<string, unknown>,
      unitId: typeof body.unitId === 'string' ? body.unitId : null,
      submissionKey,
    });

    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof FormValidationError) {
      return NextResponse.json(
        { error: error.message, details: error.details },
        { status: 400 }
      );
    }

    const err = error as Error;
    const message = err?.message || 'Failed to submit form.';

    if (message === 'UNAUTHENTICATED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (
      message === 'INACTIVE_USER' ||
      message === 'Unauthorized' ||
      message.includes('UNAUTHORIZED_UNIT')
    ) {
      return NextResponse.json({ error: message }, { status: 403 });
    }
    if (message.includes('Form not found')) {
      return NextResponse.json({ error: 'Form not found' }, { status: 404 });
    }
    if (message.includes('DUPLICATE_SUBMISSION')) {
      return NextResponse.json(
        { error: 'Duplicate submission detected. Refresh or clear form before resubmitting.' },
        { status: 409 }
      );
    }

    console.error('[API] /protected/forms/[id]/submit POST error:', message);
    return NextResponse.json(
      { error: 'Unable to submit form right now. Please try again.' },
      { status: 500 }
    );
  }
}
