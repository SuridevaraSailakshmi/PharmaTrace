/**
 * PharmaTrace — Master Data & Container Tracking Types
 */

export interface UnitRecord {
  id: string;
  unitCode: string;
  unitName: string;
  manufacturerName: string;
  manufacturerAddress: string;
  countryOfOrigin: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductRecord {
  id: string;
  productCode: string | null;
  productName: string;
  casNo: string;
  storageConditions: string | null;
  defaultCountryOfOrigin: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BatchRecord {
  id: string;
  productId: string;
  productName?: string;
  unitId: string | null;
  unitName?: string | null;
  batchNo: string;
  mfgDate: string;
  retestExpiryDate: string;
  totalContainers: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LicenseRecord {
  id: string;
  licenseNo: string;
  unitId: string;
  unitName?: string;
  productId: string | null;
  productName?: string | null;
  description: string | null;
  validFrom: string | null;
  validTo: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WarehouseFormatRecord {
  id: string;
  formatCode: string;
  formatName: string;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UnitConfigurationRecord {
  id: string;
  unitId: string;
  defaultProductId: string | null;
  defaultLicenseId: string | null;
  defaultWhFormatId: string | null;
  defaultStorage: string | null;
  defaultCountryOfOrigin: string | null;
  weightUnit: string;
  updatedAt: string;
}

export interface ContainerRecord {
  id: string;
  productId: string;
  productName?: string;
  batchId: string;
  batchNo?: string;
  unitId: string;
  unitName?: string;
  containerNo: string;
  containerSequence: number | null;
  totalContainers: number | null;
  grossWeight: number;
  tareWeight: number;
  netWeight: number;
  weightUnit: string;
  submissionId: string | null;
  qrRecordId: string | null;
  productReferenceCode?: string | null;
  createdBy: string;
  createdAt: string;
}

export interface OperatorMasterContext {
  migrationApplied: boolean;
  userId: string;
  roleId: string;
  defaultUnitId: string | null;
  activeUnitId?: string | null;
  canSwitchUnits: boolean;
  authorizedUnits: UnitRecord[];
  unitConfigurations: UnitConfigurationRecord[];
  products: ProductRecord[];
  warehouseFormats: WarehouseFormatRecord[];
}

export interface MasterDataSelection {
  unitId: string;
  productId: string;
  batchId: string;
  licenseId: string;
  whFormatId: string;
  containerNo: string;
  containerSequence?: number | null;
  totalContainers?: number | null;
  grossWeight: number;
  tareWeight: number;
  netWeight: number;
  weightUnit?: string;
}
