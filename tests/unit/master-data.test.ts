/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MasterDataService } from '@/services/master-data/master-data.service';
import { AdminUserService } from '@/services/admin/admin-user.service';
import { AuthorizationService } from '@/lib/auth/AuthorizationService';
import { readActiveUnitCookie } from '@/lib/master-data/active-unit-cookie';
import { createClient } from '@/lib/supabase/server';

vi.mock('@/lib/auth/AuthorizationService');
vi.mock('@/lib/master-data/active-unit-cookie', () => ({
  ACTIVE_UNIT_COOKIE_NAME: 'pt_active_unit_id',
  readActiveUnitCookie: vi.fn().mockResolvedValue(null),
}));
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}));

describe('MasterDataService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const workerUser = {
    id: 'worker-1',
    email: 'worker@pharmatrace.com',
    fullName: 'Worker One',
    roleId: 'WORKER',
    isActive: true,
  };

  it('gracefully reports migrationApplied=false when master tables do not exist yet', async () => {
    vi.mocked(AuthorizationService.requireActiveUser).mockResolvedValue(workerUser);
    vi.mocked(AuthorizationService.hasPermission).mockResolvedValue(true);

    const mockFrom = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          order: vi.fn().mockResolvedValue({
            data: null,
            error: { code: 'PGRST205', message: "Could not find the table 'public.units' in the schema cache" },
          }),
        }),
      }),
    });

    (createClient as any).mockResolvedValue({ from: mockFrom });

    const ctx = await MasterDataService.getOperatorContext();
    expect(ctx.migrationApplied).toBe(false);
    expect(ctx.authorizedUnits).toEqual([]);
  });

  it('blocks worker from accessing an unauthorized unit', async () => {
    const mockFrom = vi.fn().mockImplementation((table: string) => {
      if (table === 'users') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { default_unit_id: 'unit-1', can_switch_units: false },
                error: null,
              }),
            }),
          }),
        };
      }
      return {};
    });

    (createClient as any).mockResolvedValue({ from: mockFrom });

    await expect(MasterDataService.assertUnitAuthorized(workerUser, 'unit-2')).rejects.toThrow(
      'UNAUTHORIZED_UNIT'
    );
  });

  it('allows worker to access their default unit and authorized switch units', async () => {
    const mockFrom = vi.fn().mockImplementation((table: string) => {
      if (table === 'users') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { default_unit_id: 'unit-1', can_switch_units: true },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'user_authorized_units') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({
              data: [{ unit_id: 'unit-2' }],
              error: null,
            }),
          }),
        };
      }
      return {};
    });

    (createClient as any).mockResolvedValue({ from: mockFrom });

    await expect(MasterDataService.assertUnitAuthorized(workerUser, 'unit-1')).resolves.toBeUndefined();
    await expect(MasterDataService.assertUnitAuthorized(workerUser, 'unit-2')).resolves.toBeUndefined();
    await expect(MasterDataService.assertUnitAuthorized(workerUser, 'unit-3')).rejects.toThrow('UNAUTHORIZED_UNIT');
  });

  it('validates product-batch relationship and resolves authoritative label fields', async () => {
    vi.mocked(AuthorizationService.requireActiveUser).mockResolvedValue({
      ...workerUser,
      roleId: 'ADMIN',
    });

    const mockFrom = vi.fn().mockImplementation((table: string) => {
      if (table === 'units') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: {
                  id: 'u1',
                  unit_code: 'UNIT-I',
                  unit_name: 'Unit I',
                  manufacturer_name: 'ALMELO PRIVATE LIMITED, UNIT-I',
                  manufacturer_address: 'Plot No. A-38 & 39, Road No. 7',
                  country_of_origin: 'India',
                  is_active: true,
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'products') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: {
                  id: 'p1',
                  product_name: 'EMPAGLIFLOZIN MICRONIZED IH',
                  cas_no: '915095-99-7',
                  storage_conditions: 'Store at Ambient Condition',
                  is_active: true,
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'batches') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: {
                  id: 'b1',
                  product_id: 'p1',
                  unit_id: 'u1',
                  batch_no: 'PGB 00325AL',
                  mfg_date: '2026-04-01',
                  retest_expiry_date: '2029-04-20',
                  total_containers: 2,
                  is_active: true,
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'licenses') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: {
                  id: 'l1',
                  license_no: '49/HD/AP/2004/B/R',
                  unit_id: 'u1',
                  product_id: null,
                  is_active: true,
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'warehouse_formats') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: {
                  id: 'w1',
                  format_code: 'WH/SOP/011/F-03/07-01-01-2025',
                  format_name: 'Standard Export Format',
                  is_active: true,
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'unit_configurations') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { id: 'c1', unit_id: 'u1', weight_unit: 'Kgs' },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'containers') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
              }),
            }),
          }),
        };
      }
      return {};
    });

    (createClient as any).mockResolvedValue({ from: mockFrom });

    const resolved = await MasterDataService.validateAndResolveSelection(workerUser.id, {
      unitId: 'u1',
      productId: 'p1',
      batchId: 'b1',
      licenseId: 'l1',
      whFormatId: 'w1',
      containerNo: '01/02',
      grossWeight: 28.44,
      tareWeight: 3.44,
      netWeight: 25,
    });

    expect(resolved.product.casNo).toBe('915095-99-7');
    expect(resolved.netWeight).toBe(25);
    expect(resolved.formattedWeights.gross).toBe('28.44 Kgs');
    expect(resolved.formattedWeights.tare).toBe('3.44 Kgs');
    expect(resolved.formattedWeights.net).toBe('25.00 Kgs');
    expect(resolved.warehouseFormat.formatCode).toBe('WH/SOP/011/F-03/07-01-01-2025');
  });

  it('rejects duplicate container number within the same batch and invalid product-batch mismatch', async () => {
    vi.mocked(AuthorizationService.requireActiveUser).mockResolvedValue({
      ...workerUser,
      roleId: 'ADMIN',
    });

    const makeFrom = (batchProductId: string, dupContainer: boolean) =>
      vi.fn().mockImplementation((table: string) => {
        if (table === 'units') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: 'u1', unit_code: 'U1', unit_name: 'Unit I', manufacturer_name: 'Mfg', manufacturer_address: 'Addr', is_active: true },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'products') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: 'p1', product_name: 'Prod 1', cas_no: '123-45-6', is_active: true },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'batches') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: 'b1', product_id: batchProductId, unit_id: 'u1', batch_no: 'B1', mfg_date: '2026-01-01', retest_expiry_date: '2028-01-01', is_active: true },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'licenses') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: 'l1', license_no: 'L1', unit_id: 'u1', product_id: null, is_active: true },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'warehouse_formats') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: 'w1', format_code: 'WH/01', format_name: 'WH', is_active: true },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'unit_configurations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
              }),
            }),
          };
        }
        if (table === 'containers') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: dupContainer ? { id: 'existing-c1' } : null,
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        return {};
      });

    (createClient as any).mockResolvedValue({ from: makeFrom('p-OTHER', false) });
    await expect(
      MasterDataService.validateAndResolveSelection(workerUser.id, {
        unitId: 'u1',
        productId: 'p1',
        batchId: 'b1',
        licenseId: 'l1',
        whFormatId: 'w1',
        containerNo: '01/02',
        grossWeight: 28.44,
        tareWeight: 3.44,
        netWeight: 25,
      })
    ).rejects.toThrow('Invalid product-batch combination');

    (createClient as any).mockResolvedValue({ from: makeFrom('p1', true) });
    await expect(
      MasterDataService.validateAndResolveSelection(workerUser.id, {
        unitId: 'u1',
        productId: 'p1',
        batchId: 'b1',
        licenseId: 'l1',
        whFormatId: 'w1',
        containerNo: '01/02',
        grossWeight: 28.44,
        tareWeight: 3.44,
        netWeight: 25,
      })
    ).rejects.toThrow('Duplicate container');
  });

  it('rejects batch update when retestExpiryDate is earlier than mfgDate', async () => {
    vi.mocked(AuthorizationService.requireRole).mockResolvedValue({
      ...workerUser,
      roleId: 'ADMIN',
    });
    const mockFrom = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: { mfg_date: '2026-06-01', retest_expiry_date: '2028-06-01' },
            error: null,
          }),
        }),
      }),
    });
    (createClient as any).mockResolvedValue({ from: mockFrom });

    await expect(
      MasterDataService.updateBatch('b1', { retestExpiryDate: '2026-01-01' })
    ).rejects.toThrow('Re-test / Expiry Date cannot be earlier than Manufacturing Date.');
  });

  it('rejects unit configuration when default license belongs to a different unit', async () => {
    vi.mocked(AuthorizationService.requireRole).mockResolvedValue({
      ...workerUser,
      roleId: 'ADMIN',
    });
    const mockFrom = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: { id: 'lic-other', unit_id: 'unit-2', product_id: null },
            error: null,
          }),
        }),
      }),
    });
    (createClient as any).mockResolvedValue({ from: mockFrom });

    await expect(
      MasterDataService.upsertUnitConfiguration({
        unitId: 'unit-1',
        defaultLicenseId: 'lic-other',
      })
    ).rejects.toThrow('Invalid default license');
  });

  it('rejects assigning multiple authorized units when unit switching is disabled', async () => {
    vi.mocked(AuthorizationService.hasRole).mockResolvedValue(true);

    await expect(
      AdminUserService.updateUserUnitAssignment('admin-1', 'worker-1', 'unit-1', false, [
        'unit-1',
        'unit-2',
      ])
    ).rejects.toThrow('VALIDATION_ERROR');
  });

  it('rejects assigning a default unit excluded from explicit authorized units list', async () => {
    vi.mocked(AuthorizationService.hasRole).mockResolvedValue(true);

    await expect(
      AdminUserService.updateUserUnitAssignment('admin-1', 'worker-1', 'unit-1', true, [
        'unit-2',
        'unit-3',
      ])
    ).rejects.toThrow('VALIDATION_ERROR');
  });

  it('deduplicates multi-unit assignments when saving admin unit access', async () => {
    vi.mocked(AuthorizationService.hasRole).mockResolvedValue(true);
    const mockRpc = vi.fn().mockResolvedValue({ error: null });
    (createClient as any).mockResolvedValue({ rpc: mockRpc });

    await AdminUserService.updateUserUnitAssignment('admin-1', 'worker-1', 'unit-1', true, [
      'unit-1',
      'unit-2',
      'unit-1',
    ]);

    expect(mockRpc).toHaveBeenCalledWith('admin_update_user_unit', {
      p_target_user_id: 'worker-1',
      p_default_unit_id: 'unit-1',
      p_can_switch_units: true,
      p_authorized_unit_ids: ['unit-1', 'unit-2'],
      p_admin_id: 'admin-1',
    });
  });

  it('resolves activeUnitId from cookie when authorized and falls back to defaultUnitId when unauthorized', async () => {
    const multiWorker = {
      ...workerUser,
      defaultUnitId: 'unit-1',
      canSwitchUnits: true,
    };
    vi.mocked(AuthorizationService.requireActiveUser).mockResolvedValue(multiWorker);
    vi.mocked(AuthorizationService.hasPermission).mockResolvedValue(true);

    const mockFrom = vi.fn().mockImplementation((table: string) => {
      if (table === 'units') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({
                data: [
                  { id: 'unit-1', unit_code: 'UA', unit_name: 'Unit Alpha', manufacturer_name: 'M1', manufacturer_address: 'A1', country_of_origin: 'India', is_active: true, created_at: '2026-01-01', updated_at: '2026-01-01' },
                  { id: 'unit-2', unit_code: 'UB', unit_name: 'Unit Beta', manufacturer_name: 'M2', manufacturer_address: 'A2', country_of_origin: 'India', is_active: true, created_at: '2026-01-01', updated_at: '2026-01-01' },
                ],
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'users') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { default_unit_id: 'unit-1', can_switch_units: true },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'user_authorized_units') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({
              data: [{ unit_id: 'unit-1' }, { unit_id: 'unit-2' }],
              error: null,
            }),
          }),
        };
      }
      if (table === 'unit_configurations') {
        return {
          select: vi.fn().mockReturnValue({
            in: vi.fn().mockResolvedValue({ data: [], error: null }),
          }),
        };
      }
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: [], error: null }),
          }),
        }),
      };
    });

    (createClient as any).mockResolvedValue({ from: mockFrom });

    vi.mocked(readActiveUnitCookie).mockResolvedValueOnce('unit-2');
    const switchedCtx = await MasterDataService.getOperatorContext();
    expect(switchedCtx.activeUnitId).toBe('unit-2');
    expect(switchedCtx.authorizedUnits.map((u) => u.id)).toEqual(['unit-1', 'unit-2']);

    vi.mocked(readActiveUnitCookie).mockResolvedValueOnce('unit-unauthorized');
    const fallbackCtx = await MasterDataService.getOperatorContext();
    expect(fallbackCtx.activeUnitId).toBe('unit-1');
  });
});
