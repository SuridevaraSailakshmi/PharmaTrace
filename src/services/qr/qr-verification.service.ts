import crypto from 'crypto';
import { createServiceClient } from '@/lib/supabase/server';
import { ProductReferenceService } from '@/services/product-reference/product-reference.service';
import { SSCCUtils } from '@/services/sscc/sscc.utils';
import { QRGeneratorService } from '@/services/qr/qr-generator.service';
import type { QRPayload } from '@/services/qr/qr.types';

export type VerificationStatus =
  | 'VERIFIED'
  | 'TAMPERED'
  | 'REVOKED'
  | 'NOT_FOUND'
  | 'INVALID'
  | 'SERVICE_UNAVAILABLE';

export interface VerifyPayloadInput {
  rawPayload?: string | null;
  prc?: string | null;
  sscc?: string | null;
}

export interface VerifiedMasterDataSummary {
  unitName: string | null;
  unitCode: string | null;
  unitActive: boolean | null;
  productName: string | null;
  productCode: string | null;
  batchNumber: string | null;
  batchExpiry: string | null;
  containerCode: string | null;
}

export interface VerificationResult {
  verified: boolean;
  status: VerificationStatus;
  reason: string;
  mismatchDetails?: string[];
  recordId?: string;
  recordStatus?: string;
  createdAt?: string;
  payload?: QRPayload;
  qrSvg?: string;
  masterData?: VerifiedMasterDataSummary;
}

interface ParsedPayloadResult {
  payload: (QRPayload & { sig?: string }) | null;
  prcOnly?: string;
  ssccOnly?: string;
  error?: string;
}

interface DbQrRecordRow {
  id: string;
  payload: (QRPayload & { sig?: string }) | null;
  payload_version: string | number;
  status: string;
  created_at: string;
  product_references: { id: string; code: string } | { id: string; code: string }[] | null;
  sscc_records: { id: string; sscc: string } | { id: string; sscc: string }[] | null;
  units: { id: string; unit_name: string; unit_code: string; is_active: boolean } | { id: string; unit_name: string; unit_code: string; is_active: boolean }[] | null;
  products: { id: string; product_name: string; product_code: string | null; is_active: boolean } | { id: string; product_name: string; product_code: string | null; is_active: boolean }[] | null;
  batches: { id: string; batch_no: string; retest_expiry_date: string; is_active: boolean } | { id: string; batch_no: string; retest_expiry_date: string; is_active: boolean }[] | null;
  containers: { id: string; container_no: string } | { id: string; container_no: string }[] | null;
}

function firstRelation<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function decodeBase64Json(input: string): string {
  const normalized = input.trim().replace(/\s/g, '+').replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  return Buffer.from(padded, 'base64').toString('utf8');
}

function parseRawQrInput(raw: string): ParsedPayloadResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { payload: null, error: 'Verification input is empty.' };
  }

  // Handle full verify URL pasted directly by an operator/inspector
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/verify?')) {
    try {
      const parsedUrl = new URL(trimmed.startsWith('/') ? `https://pharmatrace.local${trimmed}` : trimmed);
      const dataParam = parsedUrl.searchParams.get('data');
      const prcParam = parsedUrl.searchParams.get('prc');
      const ssccParam = parsedUrl.searchParams.get('sscc');
      if (dataParam) {
        return parseRawQrInput(dataParam);
      }
      if (prcParam || ssccParam) {
        return {
          payload: null,
          prcOnly: prcParam?.trim() || undefined,
          ssccOnly: ssccParam?.trim() || undefined,
        };
      }
    } catch {
      // Continue to other parsers
    }
  }

  // Handle human-readable QR text encoded on labels
  if (trimmed.startsWith('PHARMATRACE RECORD')) {
    const prcMatch = trimmed.match(/^PRC:\s*(PRC-\d{4}-\d{6})$/m);
    const ssccMatch = trimmed.match(/^SSCC:\s*(\d{18})$/m);
    if (prcMatch || ssccMatch) {
      return {
        payload: null,
        prcOnly: prcMatch?.[1],
        ssccOnly: ssccMatch?.[1],
      };
    }
  }

  // Handle raw JSON object or Base64/Base64URL encoded JSON payload
  let jsonCandidate = trimmed;
  if (!trimmed.startsWith('{')) {
    try {
      jsonCandidate = decodeBase64Json(trimmed);
    } catch {
      return { payload: null, error: 'Payload is not valid JSON or Base64URL traceability data.' };
    }
  }

  try {
    const parsed = JSON.parse(jsonCandidate) as Partial<QRPayload & { sig?: string }>;
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      typeof parsed.v !== 'number' ||
      typeof parsed.prc !== 'string' ||
      typeof parsed.sscc !== 'string' ||
      typeof parsed.data !== 'object' ||
      parsed.data === null ||
      Array.isArray(parsed.data)
    ) {
      return { payload: null, error: 'Payload failed structural validation (missing v, prc, sscc, or data).' };
    }

    if (!ProductReferenceService.isValidPrc(parsed.prc)) {
      return { payload: null, error: `Invalid Product Reference Code format: ${parsed.prc}` };
    }

    if (!SSCCUtils.isValidSscc(parsed.sscc)) {
      return { payload: null, error: 'SSCC-18 failed GS1 Mod-10 check digit validation.' };
    }

    return {
      payload: {
        v: parsed.v,
        prc: parsed.prc,
        sscc: parsed.sscc,
        data: parsed.data,
        ...(typeof parsed.sig === 'string' ? { sig: parsed.sig } : {}),
      },
    };
  } catch {
    return { payload: null, error: 'Payload failed structural validation or contains malformed JSON.' };
  }
}

function normalizeScalar(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return String(value).trim();
}

function comparePayloads(
  submitted: QRPayload,
  authoritative: QRPayload
): string[] {
  const mismatches: string[] = [];

  if (submitted.v !== authoritative.v) {
    mismatches.push(`Payload version mismatch (submitted v${submitted.v}, registered v${authoritative.v}).`);
  }
  if (submitted.prc !== authoritative.prc) {
    mismatches.push(`PRC mismatch (submitted ${submitted.prc}, registered ${authoritative.prc}).`);
  }
  if (submitted.sscc !== authoritative.sscc) {
    mismatches.push(`SSCC mismatch (submitted ${submitted.sscc}, registered ${authoritative.sscc}).`);
  }

  const submittedKeys = Object.keys(submitted.data ?? {});
  const authKeys = Object.keys(authoritative.data ?? {});
  const allKeys = new Set([...submittedKeys, ...authKeys]);

  for (const key of allKeys) {
    const subVal = normalizeScalar(submitted.data?.[key]);
    const authVal = normalizeScalar(authoritative.data?.[key]);
    if (subVal !== authVal) {
      mismatches.push(`Field "${key}" does not match authoritative traceability record.`);
    }
  }

  return mismatches;
}

function verifyOptionalHmacSignature(payload: QRPayload & { sig?: string }): boolean {
  const secret = process.env.QR_VERIFICATION_SECRET;
  if (!secret || !payload.sig) return true;

  const canonical = JSON.stringify({
    v: payload.v,
    prc: payload.prc,
    sscc: payload.sscc,
    data: payload.data,
  });
  const expected = crypto.createHmac('sha256', secret).update(canonical).digest('hex');
  const providedBuf = Buffer.from(payload.sig, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

const QR_RECORD_VERIFY_SELECT = `
  id,
  payload,
  payload_version,
  status,
  created_at,
  product_references!inner(id, code),
  sscc_records!inner(id, sscc),
  units(id, unit_name, unit_code, is_active),
  products(id, product_name, product_code, is_active),
  batches(id, batch_no, retest_expiry_date, is_active),
  containers!qr_records_container_id_fkey(id, container_no)
`;

export class QRVerificationService {
  static async verifyPayload(input: VerifyPayloadInput): Promise<VerificationResult> {
    let submittedPayload: (QRPayload & { sig?: string }) | null = null;
    let lookupPrc = input.prc?.trim() || undefined;
    let lookupSscc = input.sscc?.trim() || undefined;

    if (input.rawPayload && input.rawPayload.trim().length > 0) {
      const parsed = parseRawQrInput(input.rawPayload);
      if (parsed.error) {
        return {
          verified: false,
          status: 'INVALID',
          reason: parsed.error,
        };
      }
      if (parsed.payload) {
        submittedPayload = parsed.payload;
        lookupPrc = parsed.payload.prc;
        lookupSscc = parsed.payload.sscc;
      } else {
        lookupPrc = lookupPrc ?? parsed.prcOnly;
        lookupSscc = lookupSscc ?? parsed.ssccOnly;
      }
    }

    if (!submittedPayload) {
      if (!lookupPrc && !lookupSscc) {
        return {
          verified: false,
          status: 'INVALID',
          reason: 'Provide a QR payload, Product Reference Code (PRC), or SSCC-18 identifier to verify.',
        };
      }
      if (lookupPrc && !ProductReferenceService.isValidPrc(lookupPrc)) {
        return {
          verified: false,
          status: 'INVALID',
          reason: `Invalid Product Reference Code format: ${lookupPrc}. Expected PRC-YYYY-NNNNNN.`,
        };
      }
      if (lookupSscc && !SSCCUtils.isValidSscc(lookupSscc)) {
        return {
          verified: false,
          status: 'INVALID',
          reason: 'SSCC-18 failed GS1 Mod-10 check digit validation.',
        };
      }
    }

    if (submittedPayload && !verifyOptionalHmacSignature(submittedPayload)) {
      return {
        verified: false,
        status: 'TAMPERED',
        reason: 'Cryptographic payload signature verification failed.',
      };
    }

    let supabase;
    try {
      supabase = createServiceClient();
    } catch {
      return {
        verified: false,
        status: 'SERVICE_UNAVAILABLE',
        reason: 'Verification registry is currently unavailable. Decoded data has NOT been verified.',
      };
    }

    try {
      let matchedRecord: DbQrRecordRow | null = null;

      if (lookupPrc) {
        const { data, error } = await supabase
          .from('qr_records')
          .select(QR_RECORD_VERIFY_SELECT)
          .eq('product_references.code', lookupPrc)
          .limit(1)
          .maybeSingle();

        if (error) {
          return {
            verified: false,
            status: 'SERVICE_UNAVAILABLE',
            reason: 'Verification registry query failed. Decoded data has NOT been verified.',
          };
        }
        matchedRecord = (data as unknown as DbQrRecordRow | null) ?? null;
      }

      if (!matchedRecord && lookupSscc) {
        const { data, error } = await supabase
          .from('qr_records')
          .select(QR_RECORD_VERIFY_SELECT)
          .eq('sscc_records.sscc', lookupSscc)
          .limit(1)
          .maybeSingle();

        if (error) {
          return {
            verified: false,
            status: 'SERVICE_UNAVAILABLE',
            reason: 'Verification registry query failed. Decoded data has NOT been verified.',
          };
        }
        matchedRecord = (data as unknown as DbQrRecordRow | null) ?? null;
      }

      if (!matchedRecord) {
        return {
          verified: false,
          status: 'NOT_FOUND',
          reason: 'No registered traceability record matches this PRC or SSCC identifier.',
        };
      }

      const prcRel = firstRelation(matchedRecord.product_references);
      const ssccRel = firstRelation(matchedRecord.sscc_records);
      const unitRel = firstRelation(matchedRecord.units);
      const productRel = firstRelation(matchedRecord.products);
      const batchRel = firstRelation(matchedRecord.batches);
      const containerRel = firstRelation(matchedRecord.containers);

      const authoritativePayload: QRPayload = {
        v: Number(matchedRecord.payload?.v ?? matchedRecord.payload_version ?? 1),
        prc: prcRel?.code ?? matchedRecord.payload?.prc ?? '',
        sscc: ssccRel?.sscc ?? matchedRecord.payload?.sscc ?? '',
        data: matchedRecord.payload?.data ?? {},
      };

      const masterData: VerifiedMasterDataSummary = {
        unitName: unitRel?.unit_name ?? null,
        unitCode: unitRel?.unit_code ?? null,
        unitActive: unitRel?.is_active ?? null,
        productName: productRel?.product_name ?? null,
        productCode: productRel?.product_code ?? null,
        batchNumber: batchRel?.batch_no ?? null,
        batchExpiry: batchRel?.retest_expiry_date ?? null,
        containerCode: containerRel?.container_no ?? null,
      };

      // Cross-check lookup keys against matched record before accepting as valid
      if (lookupPrc && authoritativePayload.prc && lookupPrc !== authoritativePayload.prc) {
        return {
          verified: false,
          status: 'TAMPERED',
          reason: 'Submitted PRC does not match the registered traceability record.',
          mismatchDetails: [`Submitted PRC ${lookupPrc} conflicts with registered ${authoritativePayload.prc}.`],
          recordId: matchedRecord.id,
          recordStatus: matchedRecord.status,
          createdAt: matchedRecord.created_at,
          payload: authoritativePayload,
          masterData,
        };
      }

      if (lookupSscc && authoritativePayload.sscc && lookupSscc !== authoritativePayload.sscc) {
        return {
          verified: false,
          status: 'TAMPERED',
          reason: 'Submitted SSCC-18 does not match the registered traceability record.',
          mismatchDetails: [`Submitted SSCC ${lookupSscc} conflicts with registered ${authoritativePayload.sscc}.`],
          recordId: matchedRecord.id,
          recordStatus: matchedRecord.status,
          createdAt: matchedRecord.created_at,
          payload: authoritativePayload,
          masterData,
        };
      }

      if (submittedPayload) {
        const mismatches = comparePayloads(submittedPayload, authoritativePayload);
        if (mismatches.length > 0) {
          return {
            verified: false,
            status: 'TAMPERED',
            reason: 'Submitted QR payload content differs from the authoritative server record.',
            mismatchDetails: mismatches,
            recordId: matchedRecord.id,
            recordStatus: matchedRecord.status,
            createdAt: matchedRecord.created_at,
            payload: authoritativePayload,
            masterData,
          };
        }
      }

      if (matchedRecord.status !== 'GENERATED') {
        return {
          verified: false,
          status: 'REVOKED',
          reason: `This traceability record has been ${matchedRecord.status.toLowerCase()} and is no longer valid for distribution.`,
          recordId: matchedRecord.id,
          recordStatus: matchedRecord.status,
          createdAt: matchedRecord.created_at,
          payload: authoritativePayload,
          masterData,
        };
      }

      let qrSvg: string | undefined;
      try {
        const rendered = await QRGeneratorService.generateSvg(
          JSON.stringify(authoritativePayload)
        );
        qrSvg = rendered.svg;
      } catch {
        qrSvg = undefined;
      }

      return {
        verified: true,
        status: 'VERIFIED',
        reason: 'Traceability record matches authoritative PharmaTrace registry data.',
        recordId: matchedRecord.id,
        recordStatus: matchedRecord.status,
        createdAt: matchedRecord.created_at,
        payload: authoritativePayload,
        qrSvg,
        masterData,
      };
    } catch {
      return {
        verified: false,
        status: 'SERVICE_UNAVAILABLE',
        reason: 'Verification service encountered a network or database error. Decoded data has NOT been verified.',
      };
    }
  }
}
