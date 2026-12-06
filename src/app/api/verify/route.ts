import { NextRequest, NextResponse } from 'next/server';
import { QRVerificationService, type VerificationStatus } from '@/services/qr/qr-verification.service';

const STATUS_TO_HTTP: Record<VerificationStatus, number> = {
  VERIFIED: 200,
  TAMPERED: 422,
  REVOKED: 200,
  NOT_FOUND: 404,
  INVALID: 400,
  SERVICE_UNAVAILABLE: 503,
};

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rawPayload = searchParams.get('data');
  const prc = searchParams.get('prc');
  const sscc = searchParams.get('sscc');

  const result = await QRVerificationService.verifyPayload({
    rawPayload,
    prc,
    sscc,
  });

  return NextResponse.json(result, {
    status: STATUS_TO_HTTP[result.status],
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function POST(request: NextRequest) {
  let body: { data?: string; rawPayload?: string; prc?: string; sscc?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        verified: false,
        status: 'INVALID',
        reason: 'Invalid JSON request body.',
      },
      { status: 400 }
    );
  }

  const result = await QRVerificationService.verifyPayload({
    rawPayload: body.rawPayload ?? body.data ?? null,
    prc: body.prc ?? null,
    sscc: body.sscc ?? null,
  });

  return NextResponse.json(result, {
    status: STATUS_TO_HTTP[result.status],
    headers: { 'Cache-Control': 'no-store' },
  });
}
