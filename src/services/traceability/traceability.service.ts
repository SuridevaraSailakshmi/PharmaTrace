import { createHash } from 'crypto';
import { createClient } from '@/lib/supabase/server';
import { AuthorizationService } from '@/lib/auth/AuthorizationService';
import { FormsService } from '../forms/forms.service';
import { SSCCService } from '../sscc/sscc.service';
import { QRPayloadService } from '../qr/qr-payload.service';
import { QRGeneratorService } from '../qr/qr-generator.service';
import { MasterDataService } from '../master-data/master-data.service';
import { calculateAndValidateWeights, formatWeightNumber } from '@/lib/validation/weight';
import type { MasterDataSelection } from '@/types/master-data';

export interface TraceabilityGenerationRequest {
  formId: string;
  formData: Record<string, unknown>;
  masterDataSelection?: MasterDataSelection;
  idempotencyKey?: string;
  baseUrl?: string;
}

export interface TraceabilityGenerationResult {
  qrRecordId: string;
  submissionId: string;
  productReferenceCode: string;
  sscc: string;
  qrPayload: string; // JSON string representation
  qrRepresentationSvg: string; // SVG image
  qrRepresentationPng: string; // PNG base64
  createdAt: string;
  resolvedFormData?: Record<string, unknown>;
}

export class TraceabilityService {
  /**
   * Final atomic Traceability Transaction Workflow.
   * Performs authorization, master-data & weight validation, and QR preparation before executing
   * a SINGLE atomic PostgreSQL RPC (`persist_traceability_record`) that increments sequence numbers
   * for PRC & SSCC, inserts the submission, submission values snapshot, PRC record, SSCC record,
   * QR record, optional container record, and audit log atomically.
   */
  static async submitAndGenerateQr(
    userId: string,
    request: TraceabilityGenerationRequest
  ): Promise<TraceabilityGenerationResult> {
    // 1. Authorization: Only permitted workers can generate QRs
    const isAuthorized = await AuthorizationService.hasPermission('qr.create');
    if (!isAuthorized) {
      throw new Error('Unauthorized to generate QR records');
    }

    const supabase = await createClient();

    // 2. Compute canonical request payload + 64-char SHA-256 hash for atomic DB idempotency
    const cleanIdempotencyKey = request.idempotencyKey?.trim() || undefined;
    const rawRequestCanonical = JSON.stringify({
      formId: request.formId,
      formData: request.formData,
      ...(request.masterDataSelection ? { masterDataSelection: request.masterDataSelection } : {}),
    });
    // SHA-256 hex digest is always 64 chars, fitting traceability_idempotency.request_hash VARCHAR(64)
    const requestHash = createHash('sha256').update(rawRequestCanonical).digest('hex');

    // 3. Resolve & Validate Master Data + Container + Weights (when masterDataSelection is provided)
    const effectiveFormData: Record<string, unknown> = { ...request.formData };
    let resolvedMaster: Awaited<ReturnType<typeof MasterDataService.validateAndResolveSelection>> | null = null;

    if (request.masterDataSelection) {
      resolvedMaster = await MasterDataService.validateAndResolveSelection(
        userId,
        request.masterDataSelection,
        cleanIdempotencyKey ? { skipDuplicateContainerPrecheck: true } : undefined
      );

      // Populate authoritative database-backed values server-side so client tampering cannot forge them
      effectiveFormData.product_name = resolvedMaster.product.productName;
      effectiveFormData.cas_no = resolvedMaster.product.casNo;
      effectiveFormData.batch_no = resolvedMaster.batch.batchNo;
      effectiveFormData.mfg_date = resolvedMaster.batch.mfgDate;
      effectiveFormData.retest_expiry_date = resolvedMaster.batch.retestExpiryDate;
      effectiveFormData.license_no = resolvedMaster.license.licenseNo;
      effectiveFormData.manufactured_by = resolvedMaster.unit.manufacturerName;
      effectiveFormData.manufacturer_address = resolvedMaster.unit.manufacturerAddress;
      effectiveFormData.wh_format = resolvedMaster.warehouseFormat.formatCode;
      effectiveFormData.container_no = request.masterDataSelection.containerNo.trim();

      if (!effectiveFormData.country_of_origin) {
        effectiveFormData.country_of_origin =
          resolvedMaster.unitConfig?.defaultCountryOfOrigin ||
          resolvedMaster.product.defaultCountryOfOrigin ||
          resolvedMaster.unit.countryOfOrigin ||
          'India';
      }
      if (!effectiveFormData.storage) {
        effectiveFormData.storage =
          resolvedMaster.unitConfig?.defaultStorage ||
          resolvedMaster.product.storageConditions ||
          '';
      }

      effectiveFormData.gross_weight = resolvedMaster.formattedWeights.gross;
      effectiveFormData.tare_weight = resolvedMaster.formattedWeights.tare;
      effectiveFormData.net_weight = resolvedMaster.formattedWeights.net;
    } else {
      if (await MasterDataService.isMasterDataEnforced()) {
        throw new Error('Invalid request: Master Data selection (Unit, Product, Batch, License, WH Format, Container) is required.');
      }
      if (
        effectiveFormData.gross_weight !== undefined &&
        effectiveFormData.tare_weight !== undefined &&
        String(effectiveFormData.gross_weight).trim() !== '' &&
        String(effectiveFormData.tare_weight).trim() !== ''
      ) {
        // Legacy form submission path (pre-migration): still validate and auto-compute Net Weight = Gross - Tare
        const weights = calculateAndValidateWeights(
          effectiveFormData.gross_weight as string | number,
          effectiveFormData.tare_weight as string | number
        );
        if (!weights.valid) {
          throw new Error(`Invalid weight values: ${weights.error}`);
        }
        effectiveFormData.net_weight = formatWeightNumber(weights.netWeight);
      }
    }

    // 4. Validate Form (Single Form)
    const formDefinition = await FormsService.getFormById(userId, request.formId);

    // Map provided formData to snapshot metadata for persistence.
    const submissionValues: Array<{ field_key: string; label: string; field_type: string; sort_order: number; value: string | null }> = [];
    for (const field of formDefinition.fields) {
      if (field.fieldType === 'system_generated') continue;

      const val = effectiveFormData[field.fieldKey];
      if (field.isRequired && (val === undefined || val === null || val === '')) {
        throw new Error(`Missing required field: ${field.label}`);
      }
      submissionValues.push({
        field_key: field.fieldKey,
        label: field.label,
        field_type: field.fieldType,
        sort_order: field.sortOrder,
        value: val !== undefined && val !== null ? String(val) : null
      });
    }

    // 5. Obtain Active SSCC Config
    const ssccConfig = await SSCCService.getActiveConfiguration();

    // 6. Pre-build template QR Payload with temporary placeholders for memory SVG generation validation
    const tempPrc = 'PRC-9999-999999';
    const tempSscc = '000000000000000000';
    const tempPayloads = QRPayloadService.buildPayload(
      formDefinition,
      effectiveFormData,
      tempPrc,
      tempSscc,
      request.baseUrl
    );
    const qrPayloadObj = JSON.parse(tempPayloads.jsonPayload);

    // Ensure wh_format is preserved inside QR payload data if present even before form_fields sync
    if (effectiveFormData.wh_format && qrPayloadObj?.data && qrPayloadObj.data.wh_format === undefined) {
      qrPayloadObj.data.wh_format = String(effectiveFormData.wh_format);
    }

    // 7. Generate QR Images safely in memory before starting DB transaction
    await QRGeneratorService.generateSvg(tempPayloads.readableText);
    await QRGeneratorService.generatePng(tempPayloads.readableText);

    // 8. Execute Single Atomic DB RPC Transaction
    interface RpcClient {
      rpc(fn: 'persist_traceability_record', args: Record<string, unknown>): Promise<{ data: string | null, error: Error | null }>
    }
    const rpcClient = supabase as unknown as RpcClient;

    const rpcArgs: Record<string, unknown> = {
      p_form_id: request.formId,
      p_user_id: userId,
      p_sscc_config_id: ssccConfig.id,
      p_extension_digit: ssccConfig.extension_digit,
      p_company_prefix: ssccConfig.gs1_company_prefix,
      p_qr_payload: qrPayloadObj,
      p_qr_payload_version: '1',
      p_submission_values: submissionValues as unknown as Record<string, unknown>
    };

    if (request.masterDataSelection && resolvedMaster) {
      rpcArgs.p_unit_id = resolvedMaster.unit.id;
      rpcArgs.p_product_id = resolvedMaster.product.id;
      rpcArgs.p_batch_id = resolvedMaster.batch.id;
      rpcArgs.p_license_id = resolvedMaster.license.id;
      rpcArgs.p_wh_format_id = resolvedMaster.warehouseFormat.id;
      rpcArgs.p_container_no = request.masterDataSelection.containerNo.trim();
      rpcArgs.p_container_sequence = request.masterDataSelection.containerSequence ?? null;
      rpcArgs.p_total_containers = request.masterDataSelection.totalContainers ?? resolvedMaster.batch.totalContainers ?? null;
      rpcArgs.p_gross_weight = resolvedMaster.grossWeight;
      rpcArgs.p_tare_weight = resolvedMaster.tareWeight;
      rpcArgs.p_net_weight = resolvedMaster.netWeight;
      rpcArgs.p_weight_unit = resolvedMaster.weightUnit;
    }

    if (cleanIdempotencyKey) {
      rpcArgs.p_idempotency_key = cleanIdempotencyKey;
      rpcArgs.p_request_hash = requestHash;
      rpcArgs.p_legacy_request_hash = rawRequestCanonical;
    }

    const { data: qrRecordId, error } = await rpcClient.rpc('persist_traceability_record', rpcArgs);

    if (error || !qrRecordId) {
      const msg = error?.message || 'Empty response';
      if (
        msg.includes('IDEMPOTENCY_CONFLICT') ||
        msg.includes('Duplicate container') ||
        msg.includes('UNAUTHORIZED_UNIT') ||
        msg.includes('Unauthorized')
      ) {
        throw new Error(msg);
      }
      throw new Error(`Failed to persist traceability record atomically: ${msg}`);
    }

    // Fetch authoritative persisted record (converges identical concurrent/replayed requests)
    const { data: qrRecord, error: fetchError } = await (supabase
      .from('qr_records')
      .select('id, submission_id, created_at, payload, product_references(code), sscc_records(sscc)')
      .eq('id', qrRecordId)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .single() as any);

    if (fetchError || !qrRecord) {
      throw new Error('Failed to retrieve newly created QR record');
    }

    const prcCode = (qrRecord.product_references as unknown as {code: string}).code;
    const ssccCode = (qrRecord.sscc_records as unknown as {sscc: string}).sscc;
    const storedPayloadData =
      qrRecord.payload && typeof qrRecord.payload === 'object' && 'data' in qrRecord.payload
        ? (qrRecord.payload as { data?: Record<string, unknown> }).data
        : undefined;
    const authoritativeFormData: Record<string, unknown> = storedPayloadData
      ? { ...effectiveFormData, ...storedPayloadData }
      : effectiveFormData;

    // Re-render QR SVGs/PNGs deterministically with exact committed PRC & SSCC
    const finalPayloads = QRPayloadService.buildPayload(
      formDefinition,
      authoritativeFormData,
      prcCode,
      ssccCode,
      request.baseUrl
    );

    const finalSvg = await QRGeneratorService.generateSvg(finalPayloads.readableText);
    const finalPng = await QRGeneratorService.generatePng(finalPayloads.readableText);

    return {
      qrRecordId: qrRecord.id,
      submissionId: qrRecord.submission_id,
      productReferenceCode: prcCode,
      sscc: ssccCode,
      qrPayload: finalPayloads.jsonPayload,
      qrRepresentationSvg: finalSvg.svg,
      qrRepresentationPng: finalPng,
      createdAt: qrRecord.created_at,
      ...(request.masterDataSelection ? { resolvedFormData: authoritativeFormData } : {}),
    };
  }
}
