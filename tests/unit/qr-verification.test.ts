/* eslint-disable @typescript-eslint/no-explicit-any */
import crypto from 'crypto';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { QRVerificationService } from '@/services/qr/qr-verification.service';
import { createServiceClient } from '@/lib/supabase/server';

vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: vi.fn(),
}));

const VALID_PRC = 'PRC-2026-000042';
const VALID_SSCC = '089012340000000014';

const validPayload = {
  v: 1,
  prc: VALID_PRC,
  sscc: VALID_SSCC,
  data: {
    product_name: 'Amoxicillin Trihydrate',
    batch_no: 'AMX-2026-01',
    net_weight: '25.00',
  },
};

function encodeBase64Url(obj: unknown): string {
  return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
}

function makeDbClient(record: any, queryError: any = null) {
  return {
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: record, error: queryError }),
          }),
        }),
      }),
    }),
  };
}

describe('QRVerificationService', () => {
  const originalSecret = process.env.QR_VERIFICATION_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.QR_VERIFICATION_SECRET;
  });

  afterEach(() => {
    if (originalSecret !== undefined) {
      process.env.QR_VERIFICATION_SECRET = originalSecret;
    } else {
      delete process.env.QR_VERIFICATION_SECRET;
    }
  });

  it('returns INVALID for malformed payload or missing identifiers', async () => {
    const empty = await QRVerificationService.verifyPayload({});
    expect(empty.status).toBe('INVALID');
    expect(empty.verified).toBe(false);

    const badB64 = await QRVerificationService.verifyPayload({ rawPayload: '!!!not-valid-base64!!!' });
    expect(badB64.status).toBe('INVALID');

    const badCheckDigit = await QRVerificationService.verifyPayload({ sscc: '089012340000000019' });
    expect(badCheckDigit.status).toBe('INVALID');
    expect(badCheckDigit.reason).toContain('Mod-10');

    const badPrc = await QRVerificationService.verifyPayload({ prc: 'PRC-BAD-000001' });
    expect(badPrc.status).toBe('INVALID');
  });

  it('returns SERVICE_UNAVAILABLE when registry client cannot initialize or query fails', async () => {
    (createServiceClient as any).mockImplementation(() => {
      throw new Error('Missing service key');
    });

    const res = await QRVerificationService.verifyPayload({
      rawPayload: encodeBase64Url(validPayload),
    });
    expect(res.status).toBe('SERVICE_UNAVAILABLE');
    expect(res.verified).toBe(false);

    (createServiceClient as any).mockReturnValue(makeDbClient(null, { message: 'connection refused' }));
    const dbErr = await QRVerificationService.verifyPayload({ prc: VALID_PRC });
    expect(dbErr.status).toBe('SERVICE_UNAVAILABLE');
  });

  it('returns NOT_FOUND when PRC/SSCC is absent from registry', async () => {
    (createServiceClient as any).mockReturnValue(makeDbClient(null, null));

    const res = await QRVerificationService.verifyPayload({
      rawPayload: encodeBase64Url(validPayload),
    });
    expect(res.status).toBe('NOT_FOUND');
    expect(res.verified).toBe(false);
  });

  it('returns VERIFIED when Base64URL payload matches authoritative database record', async () => {
    (createServiceClient as any).mockReturnValue(
      makeDbClient({
        id: 'qr-100',
        payload: validPayload,
        payload_version: '1',
        status: 'GENERATED',
        created_at: '2026-12-06T00:00:00Z',
        product_references: { id: 'p-1', code: VALID_PRC },
        sscc_records: { id: 's-1', sscc: VALID_SSCC },
        units: { id: 'u-1', unit_name: 'Unit Alpha', unit_code: 'UA', is_active: true },
        products: { id: 'prod-1', product_name: 'Amoxicillin Trihydrate', product_code: 'AMX', is_active: true },
        batches: { id: 'b-1', batch_no: 'AMX-2026-01', retest_expiry_date: '2028-12-31', is_active: true },
        containers: { id: 'c-1', container_no: '001/010' },
      })
    );

    const res = await QRVerificationService.verifyPayload({
      rawPayload: encodeBase64Url(validPayload),
    });

    expect(res.status).toBe('VERIFIED');
    expect(res.verified).toBe(true);
    expect(res.payload?.prc).toBe(VALID_PRC);
    expect(res.masterData?.unitName).toBe('Unit Alpha');
  });

  it('returns TAMPERED when payload fields differ from stored registry record or signature fails', async () => {
    const tamperedPayload = {
      ...validPayload,
      data: { ...validPayload.data, batch_no: 'FORGED-BATCH' },
    };

    (createServiceClient as any).mockReturnValue(
      makeDbClient({
        id: 'qr-100',
        payload: validPayload,
        payload_version: '1',
        status: 'GENERATED',
        created_at: '2026-12-06T00:00:00Z',
        product_references: { id: 'p-1', code: VALID_PRC },
        sscc_records: { id: 's-1', sscc: VALID_SSCC },
        units: null,
        products: null,
        batches: null,
        containers: null,
      })
    );

    const mismatch = await QRVerificationService.verifyPayload({
      rawPayload: encodeBase64Url(tamperedPayload),
    });
    expect(mismatch.status).toBe('TAMPERED');
    expect(mismatch.verified).toBe(false);
    expect(mismatch.mismatchDetails?.[0]).toContain('batch_no');

    process.env.QR_VERIFICATION_SECRET = 'test-hmac-secret';
    const canonical = JSON.stringify(validPayload);
    const validSig = crypto.createHmac('sha256', 'test-hmac-secret').update(canonical).digest('hex');

    const badSig = await QRVerificationService.verifyPayload({
      rawPayload: encodeBase64Url({ ...validPayload, sig: '0'.repeat(validSig.length) }),
    });
    expect(badSig.status).toBe('TAMPERED');
    expect(badSig.reason).toContain('signature');
  });

  it('returns REVOKED when authoritative record status is VOID or CANCELLED', async () => {
    (createServiceClient as any).mockReturnValue(
      makeDbClient({
        id: 'qr-101',
        payload: validPayload,
        payload_version: '1',
        status: 'VOID',
        created_at: '2026-12-06T00:00:00Z',
        product_references: { id: 'p-1', code: VALID_PRC },
        sscc_records: { id: 's-1', sscc: VALID_SSCC },
        units: null,
        products: null,
        batches: null,
        containers: null,
      })
    );

    const res = await QRVerificationService.verifyPayload({
      rawPayload: encodeBase64Url(validPayload),
    });
    expect(res.status).toBe('REVOKED');
    expect(res.verified).toBe(false);
    expect(res.recordStatus).toBe('VOID');
  });
});
