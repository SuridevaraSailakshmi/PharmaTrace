/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient } from '@/lib/supabase/server';
import { AuthorizationService, AppUser } from '@/lib/auth/AuthorizationService';
import { calculateAndValidateWeights, formatWeightNumber } from '@/lib/validation/weight';
import { readActiveUnitCookie } from '@/lib/master-data/active-unit-cookie';
import type {
  UnitRecord,
  ProductRecord,
  BatchRecord,
  LicenseRecord,
  WarehouseFormatRecord,
  UnitConfigurationRecord,
  ContainerRecord,
  OperatorMasterContext,
  MasterDataSelection,
} from '@/types/master-data';

function isMissingMasterTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const msg = (error.message || '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

function mapUnit(r: any): UnitRecord {
  return {
    id: r.id,
    unitCode: r.unit_code,
    unitName: r.unit_name,
    manufacturerName: r.manufacturer_name,
    manufacturerAddress: r.manufacturer_address,
    countryOfOrigin: r.country_of_origin || 'India',
    isActive: Boolean(r.is_active),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapProduct(r: any): ProductRecord {
  return {
    id: r.id,
    productCode: r.product_code || null,
    productName: r.product_name,
    casNo: r.cas_no,
    storageConditions: r.storage_conditions || null,
    defaultCountryOfOrigin: r.default_country_of_origin || null,
    isActive: Boolean(r.is_active),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapBatch(r: any): BatchRecord {
  return {
    id: r.id,
    productId: r.product_id,
    productName: r.products?.product_name || undefined,
    unitId: r.unit_id || null,
    unitName: r.units?.unit_name || null,
    batchNo: r.batch_no,
    mfgDate: r.mfg_date,
    retestExpiryDate: r.retest_expiry_date,
    totalContainers: r.total_containers ?? null,
    isActive: Boolean(r.is_active),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapLicense(r: any): LicenseRecord {
  return {
    id: r.id,
    licenseNo: r.license_no,
    unitId: r.unit_id,
    unitName: r.units?.unit_name || undefined,
    productId: r.product_id || null,
    productName: r.products?.product_name || null,
    description: r.description || null,
    validFrom: r.valid_from || null,
    validTo: r.valid_to || null,
    isActive: Boolean(r.is_active),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapWarehouseFormat(r: any): WarehouseFormatRecord {
  return {
    id: r.id,
    formatCode: r.format_code,
    formatName: r.format_name,
    description: r.description || null,
    isActive: Boolean(r.is_active),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapUnitConfig(r: any): UnitConfigurationRecord {
  return {
    id: r.id,
    unitId: r.unit_id,
    defaultProductId: r.default_product_id || null,
    defaultLicenseId: r.default_license_id || null,
    defaultWhFormatId: r.default_wh_format_id || null,
    defaultStorage: r.default_storage || null,
    defaultCountryOfOrigin: r.default_country_of_origin || null,
    weightUnit: r.weight_unit || 'Kgs',
    updatedAt: r.updated_at,
  };
}

function mapContainer(r: any): ContainerRecord {
  return {
    id: r.id,
    productId: r.product_id,
    productName: r.products?.product_name || undefined,
    batchId: r.batch_id,
    batchNo: r.batches?.batch_no || undefined,
    unitId: r.unit_id,
    unitName: r.units?.unit_name || undefined,
    containerNo: r.container_no,
    containerSequence: r.container_sequence ?? null,
    totalContainers: r.total_containers ?? null,
    grossWeight: Number(r.gross_weight),
    tareWeight: Number(r.tare_weight),
    netWeight: Number(r.net_weight),
    weightUnit: r.weight_unit || 'Kgs',
    submissionId: r.submission_id || null,
    qrRecordId: r.qr_record_id || null,
    productReferenceCode: r.qr_records?.product_references?.code || null,
    createdBy: r.created_by,
    createdAt: r.created_at,
  };
}

export class MasterDataService {
  /**
   * Resolves a user's unit assignment and authorized unit IDs from DB.
   */
  static async getUserUnitAccess(user: AppUser): Promise<{
    defaultUnitId: string | null;
    canSwitchUnits: boolean;
    authorizedUnitIds: string[];
  }> {
    const supabase = await createClient();

    const { data: userRow } = await (supabase
      .from('users')
      .select('default_unit_id, can_switch_units')
      .eq('id', user.id)
      .single() as any);

    const defaultUnitId: string | null = userRow?.default_unit_id || null;
    const canSwitchUnits = user.roleId === 'ADMIN' || Boolean(userRow?.can_switch_units);

    if (user.roleId === 'ADMIN') {
      const { data: allUnits } = await (supabase.from('units').select('id').eq('is_active', true) as any);
      return {
        defaultUnitId,
        canSwitchUnits: true,
        authorizedUnitIds: (allUnits || []).map((u: any) => u.id),
      };
    }

    const authorizedSet = new Set<string>();
    if (defaultUnitId) authorizedSet.add(defaultUnitId);

    if (canSwitchUnits) {
      const { data: assignedRows } = await (supabase
        .from('user_authorized_units')
        .select('unit_id')
        .eq('user_id', user.id) as any);
      for (const row of assignedRows || []) {
        if (row.unit_id) authorizedSet.add(row.unit_id);
      }
    }

    return {
      defaultUnitId,
      canSwitchUnits,
      authorizedUnitIds: Array.from(authorizedSet),
    };
  }

  /**
   * Checks whether Master Data tables exist and have active units configured.
   */
  static async isMasterDataEnforced(): Promise<boolean> {
    const supabase = await createClient();
    const { data, error } = await (supabase
      .from('units')
      .select('id')
      .eq('is_active', true)
      .limit(1) as any);

    if (error) {
      if (isMissingMasterTableError(error)) return false;
      return false;
    }
    return Array.isArray(data) && data.length > 0;
  }

  /**
   * Ensures the current user is authorized for the given unitId.
   */
  static async assertUnitAuthorized(user: AppUser, unitId: string): Promise<void> {
    if (user.roleId === 'ADMIN') return;
    const access = await this.getUserUnitAccess(user);
    if (!access.authorizedUnitIds.includes(unitId)) {
      throw new Error('UNAUTHORIZED_UNIT: You are not authorized to access the selected unit.');
    }
  }

  /**
   * Returns operator context for /worker/qr (authorized units, defaults, products, WH formats).
   */
  static async getOperatorContext(): Promise<OperatorMasterContext> {
    const user = await AuthorizationService.requireActiveUser();
    const canCreate = await AuthorizationService.hasPermission('qr.create');
    const isAdmin = user.roleId === 'ADMIN';
    if (!canCreate && !isAdmin) {
      throw new Error('Unauthorized');
    }

    const supabase = await createClient();

    // Probe units table to gracefully handle pre-migration state
    const { data: unitsProbe, error: probeError } = await (supabase
      .from('units')
      .select('*')
      .eq('is_active', true)
      .order('unit_name', { ascending: true }) as any);

    if (probeError) {
      if (isMissingMasterTableError(probeError)) {
        return {
          migrationApplied: false,
          userId: user.id,
          roleId: user.roleId,
          defaultUnitId: null,
          activeUnitId: null,
          canSwitchUnits: false,
          authorizedUnits: [],
          unitConfigurations: [],
          products: [],
          warehouseFormats: [],
        };
      }
      throw new Error(`Failed to fetch master units: ${probeError.message}`);
    }

    const access = await this.getUserUnitAccess(user);
    const allActiveUnits = (unitsProbe || []).map(mapUnit);
    const authorizedUnits = isAdmin
      ? allActiveUnits
      : allActiveUnits.filter((u: UnitRecord) => access.authorizedUnitIds.includes(u.id));

    const authorizedIds = authorizedUnits.map((u: UnitRecord) => u.id);

    const [configsRes, productsRes, whFormatsRes] = await Promise.all([
      authorizedIds.length > 0
        ? (supabase.from('unit_configurations').select('*').in('unit_id', authorizedIds) as any)
        : Promise.resolve({ data: [], error: null }),
      supabase.from('products').select('*').eq('is_active', true).order('product_name', { ascending: true }) as any,
      supabase.from('warehouse_formats').select('*').eq('is_active', true).order('format_code', { ascending: true }) as any,
    ]);

    if (configsRes.error) throw new Error(configsRes.error.message);
    if (productsRes.error) throw new Error(productsRes.error.message);
    if (whFormatsRes.error) throw new Error(whFormatsRes.error.message);

    // Ensure defaultUnitId is valid and active, else fallback to first authorized unit if any
    const effectiveDefaultUnitId =
      access.defaultUnitId && authorizedIds.includes(access.defaultUnitId)
        ? access.defaultUnitId
        : authorizedUnits[0]?.id || null;

    const cookieUnitId = await readActiveUnitCookie();
    const canUseCookieUnit =
      Boolean(cookieUnitId) &&
      authorizedIds.includes(cookieUnitId!) &&
      (isAdmin || access.canSwitchUnits || access.defaultUnitId === cookieUnitId);
    const activeUnitId = canUseCookieUnit ? cookieUnitId : effectiveDefaultUnitId;

    return {
      migrationApplied: true,
      userId: user.id,
      roleId: user.roleId,
      defaultUnitId: effectiveDefaultUnitId,
      activeUnitId,
      canSwitchUnits: access.canSwitchUnits,
      authorizedUnits,
      unitConfigurations: (configsRes.data || []).map(mapUnitConfig),
      products: (productsRes.data || []).map(mapProduct),
      warehouseFormats: (whFormatsRes.data || []).map(mapWarehouseFormat),
    };
  }

  /**
   * Lists active batches for a given product (and optionally filtered by authorized unit).
   */
  static async getBatchesForProduct(productId: string, unitId?: string): Promise<BatchRecord[]> {
    const user = await AuthorizationService.requireActiveUser();
    const isAdmin = user.roleId === 'ADMIN';
    if (unitId) {
      await this.assertUnitAuthorized(user, unitId);
    }

    const supabase = await createClient();
    const query = (supabase
      .from('batches')
      .select('*, products(product_name), units(unit_name)')
      .eq('product_id', productId)
      .eq('is_active', true)
      .order('created_at', { ascending: false }) as any);

    const { data, error } = await query;
    if (error) throw new Error(`Failed to fetch batches: ${error.message}`);

    const access = isAdmin ? null : await this.getUserUnitAccess(user);

    return (data || [])
      .filter((b: any) => {
        if (unitId && b.unit_id && b.unit_id !== unitId) return false;
        if (!isAdmin && b.unit_id && access && !access.authorizedUnitIds.includes(b.unit_id)) return false;
        return true;
      })
      .map(mapBatch);
  }

  /**
   * Lists applicable active licenses for a given unit & product.
   */
  static async getLicensesForUnitAndProduct(unitId: string, productId?: string): Promise<LicenseRecord[]> {
    const user = await AuthorizationService.requireActiveUser();
    await this.assertUnitAuthorized(user, unitId);

    const supabase = await createClient();
    const { data, error } = await (supabase
      .from('licenses')
      .select('*, units(unit_name), products(product_name)')
      .eq('unit_id', unitId)
      .eq('is_active', true)
      .order('license_no', { ascending: true }) as any);

    if (error) throw new Error(`Failed to fetch licenses: ${error.message}`);

    return (data || [])
      .filter((l: any) => !productId || l.product_id === null || l.product_id === productId)
      .map(mapLicense);
  }

  /**
   * Lists existing containers for a batch (for container numbering & duplicate checking).
   */
  static async getContainersForBatch(batchId: string): Promise<ContainerRecord[]> {
    const user = await AuthorizationService.requireActiveUser();
    const supabase = await createClient();

    const { data: batch } = await (supabase
      .from('batches')
      .select('id, unit_id')
      .eq('id', batchId)
      .single() as any);

    if (batch?.unit_id) {
      await this.assertUnitAuthorized(user, batch.unit_id);
    }

    const { data, error } = await (supabase
      .from('containers')
      .select(
        '*, products(product_name), batches(batch_no), units(unit_name), qr_records!containers_qr_record_id_fkey(product_references(code))'
      )
      .eq('batch_id', batchId)
      .order('created_at', { ascending: true }) as any);

    if (error) throw new Error(`Failed to fetch containers: ${error.message}`);
    return (data || []).map(mapContainer);
  }

  /**
   * Server-side validation & resolution of Master Data selection during QR generation.
   */
  static async validateAndResolveSelection(
    userId: string,
    selection: MasterDataSelection,
    options?: { skipDuplicateContainerPrecheck?: boolean }
  ): Promise<{
    unit: UnitRecord;
    product: ProductRecord;
    batch: BatchRecord;
    license: LicenseRecord;
    warehouseFormat: WarehouseFormatRecord;
    unitConfig: UnitConfigurationRecord | null;
    weightUnit: string;
    grossWeight: number;
    tareWeight: number;
    netWeight: number;
    formattedWeights: { gross: string; tare: string; net: string };
  }> {
    const user = await AuthorizationService.requireActiveUser();
    if (user.id !== userId && user.roleId !== 'ADMIN') {
      throw new Error('Unauthorized');
    }

    await this.assertUnitAuthorized(user, selection.unitId);

    const weights = calculateAndValidateWeights(selection.grossWeight, selection.tareWeight);
    if (!weights.valid) {
      throw new Error(`Invalid weight values: ${weights.error}`);
    }

    if (!selection.containerNo || !selection.containerNo.trim()) {
      throw new Error('Missing required field: Container No.');
    }

    const supabase = await createClient();

    const [unitRes, productRes, batchRes, licenseRes, whRes, configRes, dupContainerRes] = await Promise.all([
      supabase.from('units').select('*').eq('id', selection.unitId).single() as any,
      supabase.from('products').select('*').eq('id', selection.productId).single() as any,
      supabase.from('batches').select('*').eq('id', selection.batchId).single() as any,
      supabase.from('licenses').select('*').eq('id', selection.licenseId).single() as any,
      supabase.from('warehouse_formats').select('*').eq('id', selection.whFormatId).single() as any,
      supabase.from('unit_configurations').select('*').eq('unit_id', selection.unitId).maybeSingle() as any,
      supabase
        .from('containers')
        .select('id')
        .eq('batch_id', selection.batchId)
        .eq('container_no', selection.containerNo.trim())
        .maybeSingle() as any,
    ]);

    if (unitRes.error || !unitRes.data) throw new Error('Invalid Unit selected.');
    if (!unitRes.data.is_active) throw new Error('Selected Unit is inactive.');

    if (productRes.error || !productRes.data) throw new Error('Invalid Product selected.');
    if (!productRes.data.is_active) throw new Error('Selected Product is inactive.');

    if (batchRes.error || !batchRes.data) throw new Error('Invalid Batch selected.');
    if (!batchRes.data.is_active) throw new Error('Selected Batch is inactive.');
    if (batchRes.data.product_id !== selection.productId) {
      throw new Error('Invalid product-batch combination: Selected batch does not belong to selected product.');
    }
    if (batchRes.data.unit_id && batchRes.data.unit_id !== selection.unitId) {
      throw new Error('Invalid unit-batch combination: Selected batch belongs to a different unit.');
    }

    if (licenseRes.error || !licenseRes.data) throw new Error('Invalid License selected.');
    if (!licenseRes.data.is_active) throw new Error('Selected License is inactive.');
    if (licenseRes.data.unit_id !== selection.unitId) {
      throw new Error('Invalid unit-license combination: Selected license is not valid for this unit.');
    }
    if (licenseRes.data.product_id && licenseRes.data.product_id !== selection.productId) {
      throw new Error('Invalid product-license combination: Selected license does not apply to this product.');
    }

    if (whRes.error || !whRes.data) throw new Error('Invalid Warehouse Format selected.');
    if (!whRes.data.is_active) throw new Error('Selected Warehouse Format is inactive.');

    if (!options?.skipDuplicateContainerPrecheck && dupContainerRes.data) {
      throw new Error(`Duplicate container: Container "${selection.containerNo.trim()}" already exists for this batch.`);
    }

    const unitConfig = configRes.data ? mapUnitConfig(configRes.data) : null;
    const weightUnit = selection.weightUnit?.trim() || unitConfig?.weightUnit || 'Kgs';

    return {
      unit: mapUnit(unitRes.data),
      product: mapProduct(productRes.data),
      batch: mapBatch(batchRes.data),
      license: mapLicense(licenseRes.data),
      warehouseFormat: mapWarehouseFormat(whRes.data),
      unitConfig,
      weightUnit,
      grossWeight: weights.grossWeight,
      tareWeight: weights.tareWeight,
      netWeight: weights.netWeight,
      formattedWeights: {
        gross: `${formatWeightNumber(weights.grossWeight)} ${weightUnit}`,
        tare: `${formatWeightNumber(weights.tareWeight)} ${weightUnit}`,
        net: `${formatWeightNumber(weights.netWeight)} ${weightUnit}`,
      },
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ADMIN MASTER DATA CRUD
  // ═══════════════════════════════════════════════════════════════════════════

  private static async requireAdmin(): Promise<AppUser> {
    const user = await AuthorizationService.requireRole('ADMIN');
    return user;
  }

  static async getAdminCatalog() {
    await this.requireAdmin();
    const supabase = await createClient();

    const { data: unitsData, error: probeError } = await (supabase
      .from('units')
      .select('*')
      .order('unit_name', { ascending: true }) as any);

    if (probeError) {
      if (isMissingMasterTableError(probeError)) {
        return {
          migrationApplied: false,
          units: [],
          products: [],
          batches: [],
          licenses: [],
          warehouseFormats: [],
          unitConfigurations: [],
          containers: [],
        };
      }
      throw new Error(probeError.message);
    }

    const sectionResults = await Promise.allSettled([
      supabase.from('products').select('*').order('product_name', { ascending: true }) as unknown as Promise<any>,
      supabase.from('batches').select('*, products(product_name), units(unit_name)').order('created_at', { ascending: false }) as unknown as Promise<any>,
      supabase.from('licenses').select('*, units(unit_name), products(product_name)').order('license_no', { ascending: true }) as unknown as Promise<any>,
      supabase.from('warehouse_formats').select('*').order('format_code', { ascending: true }) as unknown as Promise<any>,
      supabase.from('unit_configurations').select('*') as unknown as Promise<any>,
      supabase
        .from('containers')
        .select(
          '*, products(product_name), batches(batch_no), units(unit_name), qr_records!containers_qr_record_id_fkey(product_references(code))'
        )
        .order('created_at', { ascending: false })
        .limit(100) as unknown as Promise<any>,
    ]);

    const sectionLabels = [
      'Products',
      'Batches',
      'Licenses',
      'Warehouse Formats',
      'Unit Defaults',
      'Containers',
    ] as const;
    const partialErrors: string[] = [];

    const extractRows = (res: PromiseSettledResult<any>, label: string): any[] => {
      if (res.status === 'rejected') {
        console.error(`[MasterDataService.getAdminCatalog] ${label} query rejected:`, res.reason);
        partialErrors.push(label);
        return [];
      }
      if (res.value?.error) {
        console.error(`[MasterDataService.getAdminCatalog] ${label} query error:`, res.value.error.message);
        partialErrors.push(label);
        return [];
      }
      return res.value?.data || [];
    };

    const productsRows = extractRows(sectionResults[0], sectionLabels[0]);
    const batchesRows = extractRows(sectionResults[1], sectionLabels[1]);
    const licensesRows = extractRows(sectionResults[2], sectionLabels[2]);
    const whRows = extractRows(sectionResults[3], sectionLabels[3]);
    const configRows = extractRows(sectionResults[4], sectionLabels[4]);
    const containerRows = extractRows(sectionResults[5], sectionLabels[5]);

    if (partialErrors.length === sectionLabels.length) {
      throw new Error('Failed to load master data catalog.');
    }

    return {
      migrationApplied: true,
      units: (unitsData || []).map(mapUnit),
      products: productsRows.map(mapProduct),
      batches: batchesRows.map(mapBatch),
      licenses: licensesRows.map(mapLicense),
      warehouseFormats: whRows.map(mapWarehouseFormat),
      unitConfigurations: configRows.map(mapUnitConfig),
      containers: containerRows.map(mapContainer),
      partialErrors,
    };
  }

  // --- Units ---
  static async createUnit(input: {
    unitCode: string;
    unitName: string;
    manufacturerName: string;
    manufacturerAddress: string;
    countryOfOrigin?: string;
    isActive?: boolean;
  }): Promise<UnitRecord> {
    const admin = await this.requireAdmin();
    if (!input.unitCode.trim() || !input.unitName.trim() || !input.manufacturerName.trim() || !input.manufacturerAddress.trim()) {
      throw new Error('Unit Code, Unit Name, Manufacturer Name, and Manufacturer Address are required.');
    }
    const supabase = await createClient();
    const { data, error } = await (supabase
      .from('units')
      .insert({
        unit_code: input.unitCode.trim(),
        unit_name: input.unitName.trim(),
        manufacturer_name: input.manufacturerName.trim(),
        manufacturer_address: input.manufacturerAddress.trim(),
        country_of_origin: input.countryOfOrigin?.trim() || 'India',
        is_active: input.isActive ?? true,
        created_by: admin.id,
      } as any)
      .select('*')
      .single() as any);

    if (error) throw new Error(error.message);
    await this.logAudit(admin.id, 'UNIT_CREATED', 'units', data.id, { unit_code: data.unit_code });
    return mapUnit(data);
  }

  static async updateUnit(
    id: string,
    input: Partial<{
      unitCode: string;
      unitName: string;
      manufacturerName: string;
      manufacturerAddress: string;
      countryOfOrigin: string;
      isActive: boolean;
    }>
  ): Promise<UnitRecord> {
    const admin = await this.requireAdmin();
    const supabase = await createClient();
    const patch: Record<string, unknown> = {};
    if (input.unitCode !== undefined) patch.unit_code = input.unitCode.trim();
    if (input.unitName !== undefined) patch.unit_name = input.unitName.trim();
    if (input.manufacturerName !== undefined) patch.manufacturer_name = input.manufacturerName.trim();
    if (input.manufacturerAddress !== undefined) patch.manufacturer_address = input.manufacturerAddress.trim();
    if (input.countryOfOrigin !== undefined) patch.country_of_origin = input.countryOfOrigin.trim();
    if (input.isActive !== undefined) patch.is_active = input.isActive;

    const { data, error } = await ((supabase.from('units') as any).update(patch).eq('id', id).select('*').single());
    if (error) throw new Error(error.message);
    await this.logAudit(admin.id, 'UNIT_UPDATED', 'units', id, patch);
    return mapUnit(data);
  }

  // --- Products ---
  static async createProduct(input: {
    productCode?: string | null;
    productName: string;
    casNo: string;
    storageConditions?: string | null;
    defaultCountryOfOrigin?: string | null;
    isActive?: boolean;
  }): Promise<ProductRecord> {
    const admin = await this.requireAdmin();
    if (!input.productName.trim() || !input.casNo.trim()) {
      throw new Error('Product Name and CAS Number are required.');
    }
    const supabase = await createClient();
    const { data, error } = await (supabase
      .from('products')
      .insert({
        product_code: input.productCode?.trim() || null,
        product_name: input.productName.trim(),
        cas_no: input.casNo.trim(),
        storage_conditions: input.storageConditions?.trim() || null,
        default_country_of_origin: input.defaultCountryOfOrigin?.trim() || null,
        is_active: input.isActive ?? true,
        created_by: admin.id,
      } as any)
      .select('*')
      .single() as any);

    if (error) throw new Error(error.message);
    await this.logAudit(admin.id, 'PRODUCT_CREATED', 'products', data.id, { product_name: data.product_name });
    return mapProduct(data);
  }

  static async updateProduct(
    id: string,
    input: Partial<{
      productCode: string | null;
      productName: string;
      casNo: string;
      storageConditions: string | null;
      defaultCountryOfOrigin: string | null;
      isActive: boolean;
    }>
  ): Promise<ProductRecord> {
    const admin = await this.requireAdmin();
    const supabase = await createClient();
    const patch: Record<string, unknown> = {};
    if (input.productCode !== undefined) patch.product_code = input.productCode?.trim() || null;
    if (input.productName !== undefined) patch.product_name = input.productName.trim();
    if (input.casNo !== undefined) patch.cas_no = input.casNo.trim();
    if (input.storageConditions !== undefined) patch.storage_conditions = input.storageConditions?.trim() || null;
    if (input.defaultCountryOfOrigin !== undefined) patch.default_country_of_origin = input.defaultCountryOfOrigin?.trim() || null;
    if (input.isActive !== undefined) patch.is_active = input.isActive;

    const { data, error } = await ((supabase.from('products') as any).update(patch).eq('id', id).select('*').single());
    if (error) throw new Error(error.message);
    await this.logAudit(admin.id, 'PRODUCT_UPDATED', 'products', id, patch);
    return mapProduct(data);
  }

  // --- Batches ---
  static async createBatch(input: {
    productId: string;
    unitId?: string | null;
    batchNo: string;
    mfgDate: string;
    retestExpiryDate: string;
    totalContainers?: number | null;
    isActive?: boolean;
  }): Promise<BatchRecord> {
    const admin = await this.requireAdmin();
    if (!input.productId || !input.batchNo.trim() || !input.mfgDate || !input.retestExpiryDate) {
      throw new Error('Product, Batch No., Manufacturing Date, and Re-test/Expiry Date are required.');
    }
    if (new Date(input.retestExpiryDate) < new Date(input.mfgDate)) {
      throw new Error('Re-test / Expiry Date cannot be earlier than Manufacturing Date.');
    }
    const supabase = await createClient();
    const { data, error } = await (supabase
      .from('batches')
      .insert({
        product_id: input.productId,
        unit_id: input.unitId || null,
        batch_no: input.batchNo.trim(),
        mfg_date: input.mfgDate,
        retest_expiry_date: input.retestExpiryDate,
        total_containers: input.totalContainers || null,
        is_active: input.isActive ?? true,
        created_by: admin.id,
      } as any)
      .select('*, products(product_name), units(unit_name)')
      .single() as any);

    if (error) throw new Error(error.message);
    await this.logAudit(admin.id, 'BATCH_CREATED', 'batches', data.id, { batch_no: data.batch_no, product_id: data.product_id });
    return mapBatch(data);
  }

  static async updateBatch(
    id: string,
    input: Partial<{
      productId: string;
      unitId: string | null;
      batchNo: string;
      mfgDate: string;
      retestExpiryDate: string;
      totalContainers: number | null;
      isActive: boolean;
    }>
  ): Promise<BatchRecord> {
    const admin = await this.requireAdmin();
    const supabase = await createClient();

    if (input.mfgDate !== undefined || input.retestExpiryDate !== undefined) {
      const { data: existing } = await (supabase
        .from('batches')
        .select('mfg_date, retest_expiry_date')
        .eq('id', id)
        .single() as any);
      const effectiveMfg = input.mfgDate ?? existing?.mfg_date;
      const effectiveExpiry = input.retestExpiryDate ?? existing?.retest_expiry_date;
      if (effectiveMfg && effectiveExpiry && new Date(effectiveExpiry) < new Date(effectiveMfg)) {
        throw new Error('Re-test / Expiry Date cannot be earlier than Manufacturing Date.');
      }
    }

    const patch: Record<string, unknown> = {};
    if (input.productId !== undefined) patch.product_id = input.productId;
    if (input.unitId !== undefined) patch.unit_id = input.unitId || null;
    if (input.batchNo !== undefined) patch.batch_no = input.batchNo.trim();
    if (input.mfgDate !== undefined) patch.mfg_date = input.mfgDate;
    if (input.retestExpiryDate !== undefined) patch.retest_expiry_date = input.retestExpiryDate;
    if (input.totalContainers !== undefined) patch.total_containers = input.totalContainers || null;
    if (input.isActive !== undefined) patch.is_active = input.isActive;

    const { data, error } = await ((supabase.from('batches') as any)
      .update(patch)
      .eq('id', id)
      .select('*, products(product_name), units(unit_name)')
      .single());
    if (error) throw new Error(error.message);
    await this.logAudit(admin.id, 'BATCH_UPDATED', 'batches', id, patch);
    return mapBatch(data);
  }

  // --- Licenses ---
  static async createLicense(input: {
    licenseNo: string;
    unitId: string;
    productId?: string | null;
    description?: string | null;
    validFrom?: string | null;
    validTo?: string | null;
    isActive?: boolean;
  }): Promise<LicenseRecord> {
    const admin = await this.requireAdmin();
    if (!input.licenseNo.trim() || !input.unitId) {
      throw new Error('License No. and Unit are required.');
    }
    const supabase = await createClient();
    const { data, error } = await (supabase
      .from('licenses')
      .insert({
        license_no: input.licenseNo.trim(),
        unit_id: input.unitId,
        product_id: input.productId || null,
        description: input.description?.trim() || null,
        valid_from: input.validFrom || null,
        valid_to: input.validTo || null,
        is_active: input.isActive ?? true,
        created_by: admin.id,
      } as any)
      .select('*, units(unit_name), products(product_name)')
      .single() as any);

    if (error) throw new Error(error.message);
    await this.logAudit(admin.id, 'LICENSE_CREATED', 'licenses', data.id, { license_no: data.license_no });
    return mapLicense(data);
  }

  static async updateLicense(
    id: string,
    input: Partial<{
      licenseNo: string;
      unitId: string;
      productId: string | null;
      description: string | null;
      validFrom: string | null;
      validTo: string | null;
      isActive: boolean;
    }>
  ): Promise<LicenseRecord> {
    const admin = await this.requireAdmin();
    const supabase = await createClient();
    const patch: Record<string, unknown> = {};
    if (input.licenseNo !== undefined) patch.license_no = input.licenseNo.trim();
    if (input.unitId !== undefined) patch.unit_id = input.unitId;
    if (input.productId !== undefined) patch.product_id = input.productId || null;
    if (input.description !== undefined) patch.description = input.description?.trim() || null;
    if (input.validFrom !== undefined) patch.valid_from = input.validFrom || null;
    if (input.validTo !== undefined) patch.valid_to = input.validTo || null;
    if (input.isActive !== undefined) patch.is_active = input.isActive;

    const { data, error } = await ((supabase.from('licenses') as any)
      .update(patch)
      .eq('id', id)
      .select('*, units(unit_name), products(product_name)')
      .single());
    if (error) throw new Error(error.message);
    await this.logAudit(admin.id, 'LICENSE_UPDATED', 'licenses', id, patch);
    return mapLicense(data);
  }

  // --- Warehouse Formats ---
  static async createWarehouseFormat(input: {
    formatCode: string;
    formatName: string;
    description?: string | null;
    isActive?: boolean;
  }): Promise<WarehouseFormatRecord> {
    const admin = await this.requireAdmin();
    if (!input.formatCode.trim() || !input.formatName.trim()) {
      throw new Error('Format Reference Code and Format Name are required.');
    }
    const supabase = await createClient();
    const { data, error } = await (supabase
      .from('warehouse_formats')
      .insert({
        format_code: input.formatCode.trim(),
        format_name: input.formatName.trim(),
        description: input.description?.trim() || null,
        is_active: input.isActive ?? true,
        created_by: admin.id,
      } as any)
      .select('*')
      .single() as any);

    if (error) throw new Error(error.message);
    await this.logAudit(admin.id, 'WH_FORMAT_CREATED', 'warehouse_formats', data.id, { format_code: data.format_code });
    return mapWarehouseFormat(data);
  }

  static async updateWarehouseFormat(
    id: string,
    input: Partial<{
      formatCode: string;
      formatName: string;
      description: string | null;
      isActive: boolean;
    }>
  ): Promise<WarehouseFormatRecord> {
    const admin = await this.requireAdmin();
    const supabase = await createClient();
    const patch: Record<string, unknown> = {};
    if (input.formatCode !== undefined) patch.format_code = input.formatCode.trim();
    if (input.formatName !== undefined) patch.format_name = input.formatName.trim();
    if (input.description !== undefined) patch.description = input.description?.trim() || null;
    if (input.isActive !== undefined) patch.is_active = input.isActive;

    const { data, error } = await ((supabase.from('warehouse_formats') as any).update(patch).eq('id', id).select('*').single());
    if (error) throw new Error(error.message);
    await this.logAudit(admin.id, 'WH_FORMAT_UPDATED', 'warehouse_formats', id, patch);
    return mapWarehouseFormat(data);
  }

  // --- Unit Configurations ---
  static async upsertUnitConfiguration(input: {
    unitId: string;
    defaultProductId?: string | null;
    defaultLicenseId?: string | null;
    defaultWhFormatId?: string | null;
    defaultStorage?: string | null;
    defaultCountryOfOrigin?: string | null;
    weightUnit?: string;
  }): Promise<UnitConfigurationRecord> {
    const admin = await this.requireAdmin();
    if (!input.unitId) throw new Error('Unit ID is required.');

    const supabase = await createClient();

    if (input.defaultLicenseId) {
      const { data: lic } = await (supabase
        .from('licenses')
        .select('id, unit_id, product_id')
        .eq('id', input.defaultLicenseId)
        .single() as any);
      if (!lic || lic.unit_id !== input.unitId) {
        throw new Error('Invalid default license: License must belong to the selected unit.');
      }
      if (input.defaultProductId && lic.product_id && lic.product_id !== input.defaultProductId) {
        throw new Error('Invalid default license: License does not apply to the selected default product.');
      }
    }

    const { data, error } = await (supabase
      .from('unit_configurations')
      .upsert(
        {
          unit_id: input.unitId,
          default_product_id: input.defaultProductId || null,
          default_license_id: input.defaultLicenseId || null,
          default_wh_format_id: input.defaultWhFormatId || null,
          default_storage: input.defaultStorage?.trim() || null,
          default_country_of_origin: input.defaultCountryOfOrigin?.trim() || null,
          weight_unit: input.weightUnit?.trim() || 'Kgs',
          updated_by: admin.id,
        } as any,
        { onConflict: 'unit_id' }
      )
      .select('*')
      .single() as any);

    if (error) throw new Error(error.message);
    await this.logAudit(admin.id, 'UNIT_CONFIG_UPDATED', 'unit_configurations', data.id, { unit_id: input.unitId });
    return mapUnitConfig(data);
  }

  private static async logAudit(
    userId: string,
    action: string,
    resourceType: string,
    resourceId: string,
    details: Record<string, unknown>
  ): Promise<void> {
    const supabase = await createClient();
    await (supabase.from('audit_logs').insert({
      user_id: userId,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      details,
    } as any) as any);
  }
}
