/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FormsService, FormValidationError } from '@/services/forms/forms.service';
import { AuthorizationService } from '@/lib/auth/AuthorizationService';
import { MasterDataService } from '@/services/master-data/master-data.service';
import { createClient } from '@/lib/supabase/server';

vi.mock('@/lib/auth/AuthorizationService');
vi.mock('@/services/master-data/master-data.service', () => ({
  MasterDataService: {
    isMasterDataEnforced: vi.fn(),
    getUserUnitAccess: vi.fn(),
    assertUnitAuthorized: vi.fn(),
  },
}));
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}));

const activeWorker = {
  id: 'worker-1',
  email: 'worker@pharmatrace.test',
  fullName: 'Worker One',
  roleId: 'WORKER' as const,
  isActive: true,
  defaultUnitId: 'unit-1',
  canSwitchUnits: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

const sampleForm = {
  id: 'form-1',
  name: 'Batch Record Form',
  description: 'Standard traceability schema',
  fields: [
    {
      id: 'f1',
      fieldKey: 'product_name',
      label: 'Product Name',
      fieldType: 'short_text',
      isRequired: true,
      sortOrder: 1,
    },
    {
      id: 'f2',
      fieldKey: 'grade',
      label: 'Grade',
      fieldType: 'dropdown',
      isRequired: false,
      sortOrder: 2,
      config: {
        options: [
          { label: 'IP', value: 'IP' },
          { label: 'USP', value: 'USP' },
        ],
      },
    },
    {
      id: 'f3',
      fieldKey: 'gross_weight',
      label: 'Gross Weight',
      fieldType: 'number',
      isRequired: true,
      sortOrder: 3,
    },
    {
      id: 'f4',
      fieldKey: 'tare_weight',
      label: 'Tare Weight',
      fieldType: 'number',
      isRequired: true,
      sortOrder: 4,
    },
    {
      id: 'f5',
      fieldKey: 'net_weight',
      label: 'Net Weight',
      fieldType: 'number',
      isRequired: true,
      sortOrder: 5,
    },
  ],
};

describe('FormsService.submitForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(AuthorizationService.requireActiveUser).mockResolvedValue(activeWorker);
    vi.mocked(AuthorizationService.hasPermission).mockImplementation(async (perm) => perm === 'qr.create');
    vi.mocked(MasterDataService.isMasterDataEnforced).mockResolvedValue(true);
    vi.mocked(MasterDataService.getUserUnitAccess).mockResolvedValue({
      defaultUnitId: 'unit-1',
      canSwitchUnits: true,
      authorizedUnitIds: ['unit-1'],
    });
    vi.mocked(MasterDataService.assertUnitAuthorized).mockResolvedValue();
  });

  it('rejects users without forms.view or qr.create permission', async () => {
    vi.mocked(AuthorizationService.hasPermission).mockResolvedValue(false);

    await expect(
      FormsService.submitForm('worker-1', 'form-1', { values: {} })
    ).rejects.toThrow('Unauthorized');
  });

  it('rejects workers with zero assigned units when master data is enforced', async () => {
    vi.spyOn(FormsService, 'getFormById').mockResolvedValue(sampleForm as any);
    vi.mocked(MasterDataService.getUserUnitAccess).mockResolvedValue({
      defaultUnitId: null,
      canSwitchUnits: false,
      authorizedUnitIds: [],
    });

    await expect(
      FormsService.submitForm('worker-1', 'form-1', {
        values: { product_name: 'Amoxicillin', gross_weight: '10', tare_weight: '2' },
      })
    ).rejects.toThrow('UNAUTHORIZED_UNIT');
  });

  it('validates required fields, dropdown options, and weight relationships server-side', async () => {
    vi.spyOn(FormsService, 'getFormById').mockResolvedValue(sampleForm as any);

    await expect(
      FormsService.submitForm('worker-1', 'form-1', {
        unitId: 'unit-1',
        values: {
          product_name: '',
          grade: 'INVALID_GRADE',
          gross_weight: '5',
          tare_weight: '10',
        },
      })
    ).rejects.toBeInstanceOf(FormValidationError);
  });

  it('rejects duplicate submissions sharing an idempotency submissionKey', async () => {
    vi.spyOn(FormsService, 'getFormById').mockResolvedValue(sampleForm as any);

    const mockFrom = vi.fn().mockImplementation((table: string) => {
      if (table === 'audit_logs') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  contains: vi.fn().mockReturnValue({
                    limit: vi.fn().mockResolvedValue({ data: [{ id: 'audit-existing' }], error: null }),
                  }),
                }),
              }),
            }),
          }),
        };
      }
      return {};
    });

    (createClient as any).mockResolvedValue({ from: mockFrom });

    await expect(
      FormsService.submitForm('worker-1', 'form-1', {
        unitId: 'unit-1',
        submissionKey: 'dup-key-123',
        values: {
          product_name: 'Paracetamol',
          grade: 'IP',
          gross_weight: '25.5',
          tare_weight: '2.5',
        },
      })
    ).rejects.toThrow('DUPLICATE_SUBMISSION');
  });

  it('persists submission, computed weights, values, and audit log entry', async () => {
    vi.spyOn(FormsService, 'getFormById').mockResolvedValue(sampleForm as any);

    const insertedValues: any[] = [];
    const insertedAudits: any[] = [];

    const mockFrom = vi.fn().mockImplementation((table: string) => {
      if (table === 'audit_logs') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  contains: vi.fn().mockReturnValue({
                    limit: vi.fn().mockResolvedValue({ data: [], error: null }),
                  }),
                }),
              }),
            }),
          }),
          insert: vi.fn().mockImplementation((row: any) => {
            insertedAudits.push(row);
            return Promise.resolve({ error: null });
          }),
        };
      }
      if (table === 'form_submissions') {
        return {
          insert: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { id: 'sub-999', created_at: '2026-12-06T12:00:00Z' },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'submission_values') {
        return {
          insert: vi.fn().mockImplementation((rows: any[]) => {
            insertedValues.push(...rows);
            return Promise.resolve({ error: null });
          }),
        };
      }
      return {};
    });

    (createClient as any).mockResolvedValue({ from: mockFrom });

    const res = await FormsService.submitForm('worker-1', 'form-1', {
      unitId: 'unit-1',
      submissionKey: 'key-unique-1',
      values: {
        product_name: 'Cefixime',
        grade: 'USP',
        gross_weight: '25.50',
        tare_weight: '2.25',
      },
    });

    expect(res.submissionId).toBe('sub-999');
    expect(res.unitId).toBe('unit-1');
    expect(res.valuesCount).toBe(5);
    const netEntry = insertedValues.find((v) => v.field_key === 'net_weight');
    expect(netEntry?.value).toBe('23.25');
    expect(insertedAudits[0]?.action).toBe('FORM_SUBMITTED');
  });
});
