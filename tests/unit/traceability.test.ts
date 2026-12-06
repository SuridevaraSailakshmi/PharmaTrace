/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TraceabilityService } from '@/services/traceability/traceability.service';
import { AuthorizationService } from '@/lib/auth/AuthorizationService';
import { FormsService } from '@/services/forms/forms.service';
import { SSCCService } from '@/services/sscc/sscc.service';
import { QRPayloadService } from '@/services/qr/qr-payload.service';
import { QRGeneratorService } from '@/services/qr/qr-generator.service';
import { MasterDataService } from '@/services/master-data/master-data.service';

// Mock dependencies
vi.mock('@/lib/auth/AuthorizationService');
vi.mock('@/services/forms/forms.service');
vi.mock('@/services/sscc/sscc.service');
vi.mock('@/services/qr/qr-payload.service');
vi.mock('@/services/qr/qr-generator.service');
vi.mock('@/services/master-data/master-data.service');
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}));

import { createClient } from '@/lib/supabase/server';

describe('TraceabilityService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockUser = 'worker-1';
  const mockRequest = {
    formId: 'f1',
    formData: {
      name: 'Test Product'
    }
  };

  const mockFormDef = {
    id: 'f1',
    fields: [
      { id: 'field1', fieldKey: 'name', fieldType: 'short_text', isRequired: true, label: 'Name' },
      { id: 'field2', fieldKey: 'prc', fieldType: 'system_generated' }
    ]
  };

  it('generates traceability transaction successfully with atomic RPC', async () => {
    vi.mocked(AuthorizationService.hasPermission).mockResolvedValue(true);
    vi.mocked(FormsService.getFormById).mockResolvedValue(mockFormDef as any);
    vi.mocked(SSCCService.getActiveConfiguration).mockResolvedValue({
      id: 'conf1',
      extension_digit: '0',
      gs1_company_prefix: '0614141'
    } as any);
    vi.mocked(QRPayloadService.buildPayload).mockReturnValue({
      jsonPayload: '{}',
      readableText: 'mock readable text'
    });
    vi.mocked(QRGeneratorService.generateSvg).mockResolvedValue({ svg: '<svg/>', payload: '' });
    vi.mocked(QRGeneratorService.generatePng).mockResolvedValue('data:image/png');

    const mockRpc = vi.fn().mockResolvedValue({
      data: [{
        qr_record_id: 'qr-rec-1',
        submission_id: 'sub-1',
        prc: 'PRC-2026-000001',
        sscc: '006141410000000011'
      }],
      error: null
    });

    const mockFrom = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({ 
            data: { 
              id: 'qr-rec-1', 
              submission_id: 'sub-1', 
              created_at: '2026-09-29T00:00:00.000Z',
              product_references: { code: 'PRC-2026-000001' },
              sscc_records: { sscc: '006141410000000011' }
            }, 
            error: null 
          })
        })
      })
    });

    (createClient as any).mockResolvedValue({ rpc: mockRpc, from: mockFrom });

    const result = await TraceabilityService.submitAndGenerateQr(mockUser, mockRequest);

    expect(result.qrRecordId).toBe('qr-rec-1');
    expect(result.submissionId).toBe('sub-1');
    expect(result.productReferenceCode).toBe('PRC-2026-000001');
    expect(result.sscc).toBe('006141410000000011');
    expect(mockRpc).toHaveBeenCalledWith('persist_traceability_record', expect.objectContaining({
      p_form_id: 'f1',
      p_user_id: mockUser,
      p_extension_digit: '0',
      p_company_prefix: '0614141'
    }));
  });

  it('rejects unauthorized users', async () => {
    vi.mocked(AuthorizationService.hasPermission).mockResolvedValue(false);
    await expect(TraceabilityService.submitAndGenerateQr(mockUser, mockRequest))
      .rejects.toThrow('Unauthorized to generate QR records');
  });



  it('rejects missing required fields', async () => {
    vi.mocked(AuthorizationService.hasPermission).mockResolvedValue(true);
    vi.mocked(FormsService.getFormById).mockResolvedValue(mockFormDef as any);
    
    await expect(TraceabilityService.submitAndGenerateQr(mockUser, {
      ...mockRequest,
      formData: {} // missing required 'name'
    })).rejects.toThrow('Missing required field: Name');
  });

  it('enforces idempotency atomically via persist_traceability_record without pre-RPC select or post-RPC insert', async () => {
    vi.mocked(AuthorizationService.hasPermission).mockResolvedValue(true);
    vi.mocked(MasterDataService.isMasterDataEnforced).mockResolvedValue(false);
    vi.mocked(FormsService.getFormById).mockResolvedValue(mockFormDef as any);
    vi.mocked(SSCCService.getActiveConfiguration).mockResolvedValue({
      id: 'conf1',
      extension_digit: '0',
      gs1_company_prefix: '0614141',
    } as any);
    vi.mocked(QRPayloadService.buildPayload).mockReturnValue({
      jsonPayload: '{"v":1,"prc":"PRC-2026-000001","sscc":"006141410000000011","data":{"name":"Test Product"}}',
      readableText: 'mock readable text',
    });
    vi.mocked(QRGeneratorService.generateSvg).mockResolvedValue({ svg: '<svg/>', payload: '' });
    vi.mocked(QRGeneratorService.generatePng).mockResolvedValue('data:image/png');

    const mockRpc = vi.fn().mockResolvedValue({ data: 'qr-rec-converged', error: null });
    const mockFrom = vi.fn((table: string) => {
      if (table === 'traceability_idempotency') {
        throw new Error('Must not query or insert traceability_idempotency directly from TypeScript');
      }
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: 'qr-rec-converged',
                submission_id: 'sub-converged',
                created_at: '2026-12-05T00:00:00.000Z',
                payload: {
                  v: 1,
                  prc: 'PRC-2026-000001',
                  sscc: '006141410000000011',
                  data: { name: 'Test Product' },
                },
                product_references: { code: 'PRC-2026-000001' },
                sscc_records: { sscc: '006141410000000011' },
              },
              error: null,
            }),
          }),
        }),
      };
    });

    (createClient as any).mockResolvedValue({ rpc: mockRpc, from: mockFrom });

    const result = await TraceabilityService.submitAndGenerateQr(mockUser, {
      ...mockRequest,
      idempotencyKey: '  key-123  ',
    });

    expect(result.qrRecordId).toBe('qr-rec-converged');
    expect(result.submissionId).toBe('sub-converged');
    expect(mockRpc).toHaveBeenCalledWith(
      'persist_traceability_record',
      expect.objectContaining({
        p_idempotency_key: 'key-123',
        p_request_hash: expect.stringMatching(/^[a-f0-9]{64}$/),
        p_legacy_request_hash: JSON.stringify({ formId: 'f1', formData: { name: 'Test Product' } }),
      })
    );
  });

  it('integrates masterDataSelection and passes container + weight metadata to atomic RPC', async () => {
    vi.mocked(AuthorizationService.hasPermission).mockResolvedValue(true);
    vi.mocked(FormsService.getFormById).mockResolvedValue(mockFormDef as any);
    vi.mocked(SSCCService.getActiveConfiguration).mockResolvedValue({
      id: 'conf1',
      extension_digit: '0',
      gs1_company_prefix: '0614141',
    } as any);
    vi.mocked(MasterDataService.validateAndResolveSelection).mockResolvedValue({
      unit: {
        id: 'u1',
        unitCode: 'UNIT-I',
        unitName: 'Unit I',
        manufacturerName: 'ALMELO PRIVATE LIMITED, UNIT-I',
        manufacturerAddress: 'Hyderabad',
        countryOfOrigin: 'India',
        isActive: true,
        createdAt: '',
        updatedAt: '',
      },
      product: {
        id: 'p1',
        productCode: null,
        productName: 'EMPAGLIFLOZIN',
        casNo: '915095-99-7',
        storageConditions: 'Store at Ambient Condition',
        defaultCountryOfOrigin: 'India',
        isActive: true,
        createdAt: '',
        updatedAt: '',
      },
      batch: {
        id: 'b1',
        productId: 'p1',
        unitId: 'u1',
        batchNo: 'PGB 00325AL',
        mfgDate: '2026-04-01',
        retestExpiryDate: '2029-04-20',
        totalContainers: 2,
        isActive: true,
        createdAt: '',
        updatedAt: '',
      },
      license: {
        id: 'l1',
        licenseNo: '49/HD/AP/2004/B/R',
        unitId: 'u1',
        productId: null,
        description: null,
        validFrom: null,
        validTo: null,
        isActive: true,
        createdAt: '',
        updatedAt: '',
      },
      warehouseFormat: {
        id: 'w1',
        formatCode: 'WH/SOP/011/F-03/07-01-01-2025',
        formatName: 'Standard Format',
        description: null,
        isActive: true,
        createdAt: '',
        updatedAt: '',
      },
      unitConfig: null,
      weightUnit: 'Kgs',
      grossWeight: 28.44,
      tareWeight: 3.44,
      netWeight: 25,
      formattedWeights: {
        gross: '28.44 Kgs',
        tare: '3.44 Kgs',
        net: '25.00 Kgs',
      },
    });
    vi.mocked(QRPayloadService.buildPayload).mockReturnValue({
      jsonPayload: '{"v":1,"prc":"PRC-2026-000001","sscc":"006141410000000011","data":{}}',
      readableText: 'mock readable text',
    });
    vi.mocked(QRGeneratorService.generateSvg).mockResolvedValue({ svg: '<svg/>', payload: '' });
    vi.mocked(QRGeneratorService.generatePng).mockResolvedValue('data:image/png');

    const mockRpc = vi.fn().mockResolvedValue({ data: 'qr-rec-2', error: null });
    const mockFrom = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: {
              id: 'qr-rec-2',
              submission_id: 'sub-2',
              created_at: '2026-12-05T00:00:00.000Z',
              product_references: { code: 'PRC-2026-000001' },
              sscc_records: { sscc: '006141410000000011' },
            },
            error: null,
          }),
        }),
      }),
    });
    (createClient as any).mockResolvedValue({ rpc: mockRpc, from: mockFrom });

    const res = await TraceabilityService.submitAndGenerateQr(mockUser, {
      formId: 'f1',
      formData: { name: 'EMPAGLIFLOZIN' },
      masterDataSelection: {
        unitId: 'u1',
        productId: 'p1',
        batchId: 'b1',
        licenseId: 'l1',
        whFormatId: 'w1',
        containerNo: '01/02',
        grossWeight: 28.44,
        tareWeight: 3.44,
        netWeight: 25,
      },
    });

    expect(res.resolvedFormData?.cas_no).toBe('915095-99-7');
    expect(res.resolvedFormData?.net_weight).toBe('25.00 Kgs');
    expect(mockRpc).toHaveBeenCalledWith(
      'persist_traceability_record',
      expect.objectContaining({
        p_unit_id: 'u1',
        p_product_id: 'p1',
        p_batch_id: 'b1',
        p_container_no: '01/02',
        p_gross_weight: 28.44,
        p_tare_weight: 3.44,
        p_net_weight: 25,
        p_weight_unit: 'Kgs',
      })
    );
  });

  it('rejects submissions omitting masterDataSelection once Master Data is enforced', async () => {
    vi.mocked(AuthorizationService.hasPermission).mockResolvedValue(true);
    vi.mocked(MasterDataService.isMasterDataEnforced).mockResolvedValue(true);
    (createClient as any).mockResolvedValue({});

    await expect(TraceabilityService.submitAndGenerateQr(mockUser, mockRequest)).rejects.toThrow(
      'Master Data selection'
    );
  });

  it('passes 64-char SHA-256 request_hash to atomic RPC for large payloads and propagates IDEMPOTENCY_CONFLICT', async () => {
    vi.mocked(AuthorizationService.hasPermission).mockResolvedValue(true);
    vi.mocked(MasterDataService.isMasterDataEnforced).mockResolvedValue(false);
    vi.mocked(FormsService.getFormById).mockResolvedValue(mockFormDef as any);
    vi.mocked(SSCCService.getActiveConfiguration).mockResolvedValue({
      id: 'conf1',
      extension_digit: '0',
      gs1_company_prefix: '0614141',
    } as any);
    vi.mocked(QRPayloadService.buildPayload).mockReturnValue({
      jsonPayload: '{}',
      readableText: 'mock readable text',
    });
    vi.mocked(QRGeneratorService.generateSvg).mockResolvedValue({ svg: '<svg/>', payload: '' });
    vi.mocked(QRGeneratorService.generatePng).mockResolvedValue('data:image/png');

    const mockRpc = vi.fn().mockResolvedValue({ data: 'qr-rec-99', error: null });
    const mockFrom = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: {
              id: 'qr-rec-99',
              submission_id: 'sub-99',
              created_at: '2026-12-05T00:00:00.000Z',
              product_references: { code: 'PRC-2026-000099' },
              sscc_records: { sscc: '006141410000000099' },
            },
            error: null,
          }),
        }),
      }),
    });

    (createClient as any).mockResolvedValue({ rpc: mockRpc, from: mockFrom });

    const longName = 'A'.repeat(120);
    await TraceabilityService.submitAndGenerateQr(mockUser, {
      formId: 'f1',
      formData: { name: longName },
      idempotencyKey: 'idem-long-payload-1',
    });

    const rpcCallArgs = mockRpc.mock.calls[0]![1];
    expect(rpcCallArgs.p_idempotency_key).toBe('idem-long-payload-1');
    expect(rpcCallArgs.p_request_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(rpcCallArgs.p_legacy_request_hash).toContain(longName);

    // Conflicting payload returning IDEMPOTENCY_CONFLICT from DB RPC must propagate directly
    const mockConflictRpc = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'IDEMPOTENCY_CONFLICT: Same key provided with different request payload' },
    });
    (createClient as any).mockResolvedValue({ rpc: mockConflictRpc, from: mockFrom });

    await expect(
      TraceabilityService.submitAndGenerateQr(mockUser, {
        formId: 'f1',
        formData: { name: 'DIFFERENT_PAYLOAD' },
        idempotencyKey: 'idem-long-payload-1',
      })
    ).rejects.toThrow('IDEMPOTENCY_CONFLICT');
  });

  it('passes skipDuplicateContainerPrecheck when idempotencyKey accompanies masterDataSelection and forwards Duplicate container DB error', async () => {
    vi.mocked(AuthorizationService.hasPermission).mockResolvedValue(true);
    vi.mocked(FormsService.getFormById).mockResolvedValue(mockFormDef as any);
    vi.mocked(SSCCService.getActiveConfiguration).mockResolvedValue({
      id: 'conf1',
      extension_digit: '0',
      gs1_company_prefix: '0614141',
    } as any);
    vi.mocked(MasterDataService.validateAndResolveSelection).mockResolvedValue({
      unit: { id: 'u1', unitCode: 'UNIT-I', unitName: 'Unit I', manufacturerName: 'Mfg', manufacturerAddress: 'Addr', countryOfOrigin: 'India', isActive: true, createdAt: '', updatedAt: '' },
      product: { id: 'p1', productCode: null, productName: 'Prod', casNo: '111', storageConditions: 'Ambient', defaultCountryOfOrigin: 'India', isActive: true, createdAt: '', updatedAt: '' },
      batch: { id: 'b1', productId: 'p1', unitId: 'u1', batchNo: 'B1', mfgDate: '2026-01-01', retestExpiryDate: '2028-01-01', totalContainers: 2, isActive: true, createdAt: '', updatedAt: '' },
      license: { id: 'l1', licenseNo: 'L1', unitId: 'u1', productId: null, description: null, validFrom: null, validTo: null, isActive: true, createdAt: '', updatedAt: '' },
      warehouseFormat: { id: 'w1', formatCode: 'WH-1', formatName: 'Format 1', description: null, isActive: true, createdAt: '', updatedAt: '' },
      unitConfig: null,
      weightUnit: 'Kgs',
      grossWeight: 28.44,
      tareWeight: 3.44,
      netWeight: 25,
      formattedWeights: { gross: '28.44 Kgs', tare: '3.44 Kgs', net: '25.00 Kgs' },
    });
    vi.mocked(QRPayloadService.buildPayload).mockReturnValue({ jsonPayload: '{}', readableText: 'mock' });
    vi.mocked(QRGeneratorService.generateSvg).mockResolvedValue({ svg: '<svg/>', payload: '' });
    vi.mocked(QRGeneratorService.generatePng).mockResolvedValue('data:image/png');

    const mockRpc = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'Duplicate container: Container "01/02" already exists for this batch.' },
    });
    (createClient as any).mockResolvedValue({ rpc: mockRpc, from: vi.fn() });

    await expect(
      TraceabilityService.submitAndGenerateQr(mockUser, {
        formId: 'f1',
        formData: { name: 'Prod' },
        idempotencyKey: 'idem-master-dup',
        masterDataSelection: {
          unitId: 'u1',
          productId: 'p1',
          batchId: 'b1',
          licenseId: 'l1',
          whFormatId: 'w1',
          containerNo: '01/02',
          grossWeight: 28.44,
          tareWeight: 3.44,
          netWeight: 25,
        },
      })
    ).rejects.toThrow('Duplicate container: Container "01/02" already exists for this batch.');

    expect(MasterDataService.validateAndResolveSelection).toHaveBeenCalledWith(
      mockUser,
      expect.objectContaining({ containerNo: '01/02' }),
      { skipDuplicateContainerPrecheck: true }
    );
  });
});
