'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader } from '@/components/ui/page-header';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { AlertBanner } from '@/components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table';
import { FormSkeleton } from '@/components/ui/skeleton-loader';
import { EmptyState } from '@/components/ui/empty-state';
import { Edit3, Plus, RefreshCw, Save, Power } from 'lucide-react';
import type {
  UnitRecord,
  ProductRecord,
  BatchRecord,
  LicenseRecord,
  WarehouseFormatRecord,
  UnitConfigurationRecord,
  ContainerRecord,
} from '@/types/master-data';
import { formatWeightNumber } from '@/lib/validation/weight';

type TabKey = 'units' | 'unit_configs' | 'products' | 'batches' | 'licenses' | 'wh_formats' | 'containers';

interface AdminCatalog {
  migrationApplied: boolean;
  units: UnitRecord[];
  products: ProductRecord[];
  batches: BatchRecord[];
  licenses: LicenseRecord[];
  warehouseFormats: WarehouseFormatRecord[];
  unitConfigurations: UnitConfigurationRecord[];
  containers: ContainerRecord[];
  partialErrors?: string[];
}

export default function AdminMasterDataPage() {
  const [activeTab, setActiveTab] = useState<TabKey>('units');
  const [catalog, setCatalog] = useState<AdminCatalog | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Unit form state
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [unitCode, setUnitCode] = useState('');
  const [unitName, setUnitName] = useState('');
  const [manufacturerName, setManufacturerName] = useState('');
  const [manufacturerAddress, setManufacturerAddress] = useState('');
  const [unitCountry, setUnitCountry] = useState('India');

  // Product form state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productCode, setProductCode] = useState('');
  const [productName, setProductName] = useState('');
  const [casNo, setCasNo] = useState('');
  const [productStorage, setProductStorage] = useState('');
  const [productCountry, setProductCountry] = useState('');

  // Batch form state
  const [editingBatchId, setEditingBatchId] = useState<string | null>(null);
  const [batchProductId, setBatchProductId] = useState('');
  const [batchUnitId, setBatchUnitId] = useState('');
  const [batchNo, setBatchNo] = useState('');
  const [batchMfgDate, setBatchMfgDate] = useState('');
  const [batchExpiryDate, setBatchExpiryDate] = useState('');
  const [batchTotalContainers, setBatchTotalContainers] = useState('');

  // License form state
  const [editingLicenseId, setEditingLicenseId] = useState<string | null>(null);
  const [licenseNo, setLicenseNo] = useState('');
  const [licenseUnitId, setLicenseUnitId] = useState('');
  const [licenseProductId, setLicenseProductId] = useState('');
  const [licenseDesc, setLicenseDesc] = useState('');

  // WH Format form state
  const [editingWhId, setEditingWhId] = useState<string | null>(null);
  const [whCode, setWhCode] = useState('');
  const [whName, setWhName] = useState('');
  const [whDesc, setWhDesc] = useState('');

  // Unit Config form state
  const [cfgUnitId, setCfgUnitId] = useState('');
  const [cfgProductId, setCfgProductId] = useState('');
  const [cfgLicenseId, setCfgLicenseId] = useState('');
  const [cfgWhFormatId, setCfgWhFormatId] = useState('');
  const [cfgStorage, setCfgStorage] = useState('');
  const [cfgCountry, setCfgCountry] = useState('');
  const [cfgWeightUnit, setCfgWeightUnit] = useState('Kgs');

  const fetchCatalog = useCallback(async (manualRefresh = false) => {
    if (manualRefresh) {
      setIsRefreshing(true);
    }
    setLoadError(null);
    try {
      const res = await fetch('/api/protected/admin/master-data/catalog');
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        const safeMessage =
          res.status === 401 || res.status === 403
            ? 'You are not authorized to view Master Data.'
            : 'Unable to load Master Data right now. Please try refreshing.';
        throw new Error(safeMessage);
      }
      setCatalog(data);
    } catch (err: unknown) {
      const text =
        err instanceof Error && !err.message.toLowerCase().includes('pgrst')
          ? err.message
          : 'Unable to load Master Data right now. Please try refreshing.';
      setLoadError(text);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const run = async () => {
      await fetchCatalog();
    };
    run();
  }, [fetchCatalog]);

  const selectConfigUnit = (unitId: string) => {
    setCfgUnitId(unitId);
    const existing = catalog?.unitConfigurations.find((c) => c.unitId === unitId);
    setCfgProductId(existing?.defaultProductId || '');
    setCfgLicenseId(existing?.defaultLicenseId || '');
    setCfgWhFormatId(existing?.defaultWhFormatId || '');
    setCfgStorage(existing?.defaultStorage || '');
    setCfgCountry(existing?.defaultCountryOfOrigin || '');
    setCfgWeightUnit(existing?.weightUnit || 'Kgs');
  };

  const apiCall = async (url: string, method: string, body: unknown, successMessage: string) => {
    setFeedback(null);
    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Operation failed');
      setFeedback({ type: 'success', text: successMessage });
      await fetchCatalog();
      return true;
    } catch (err: unknown) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Operation failed' });
      return false;
    }
  };

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      unitCode,
      unitName,
      manufacturerName,
      manufacturerAddress,
      countryOfOrigin: unitCountry,
    };
    const ok = editingUnitId
      ? await apiCall(`/api/protected/admin/master-data/units/${editingUnitId}`, 'PATCH', payload, 'Unit updated.')
      : await apiCall('/api/protected/admin/master-data/units', 'POST', payload, 'Unit created.');
    if (ok) {
      setEditingUnitId(null);
      setUnitCode('');
      setUnitName('');
      setManufacturerName('');
      setManufacturerAddress('');
      setUnitCountry('India');
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      productCode: productCode || null,
      productName,
      casNo,
      storageConditions: productStorage || null,
      defaultCountryOfOrigin: productCountry || null,
    };
    const ok = editingProductId
      ? await apiCall(`/api/protected/admin/master-data/products/${editingProductId}`, 'PATCH', payload, 'Product updated.')
      : await apiCall('/api/protected/admin/master-data/products', 'POST', payload, 'Product created.');
    if (ok) {
      setEditingProductId(null);
      setProductCode('');
      setProductName('');
      setCasNo('');
      setProductStorage('');
      setProductCountry('');
    }
  };

  const handleSaveBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      productId: batchProductId,
      unitId: batchUnitId || null,
      batchNo,
      mfgDate: batchMfgDate,
      retestExpiryDate: batchExpiryDate,
      totalContainers: batchTotalContainers ? parseInt(batchTotalContainers, 10) : null,
    };
    const ok = editingBatchId
      ? await apiCall(`/api/protected/admin/master-data/batches/${editingBatchId}`, 'PATCH', payload, 'Batch updated.')
      : await apiCall('/api/protected/admin/master-data/batches', 'POST', payload, 'Batch created.');
    if (ok) {
      setEditingBatchId(null);
      setBatchNo('');
      setBatchMfgDate('');
      setBatchExpiryDate('');
      setBatchTotalContainers('');
    }
  };

  const handleSaveLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      licenseNo,
      unitId: licenseUnitId,
      productId: licenseProductId || null,
      description: licenseDesc || null,
    };
    const ok = editingLicenseId
      ? await apiCall(`/api/protected/admin/master-data/licenses/${editingLicenseId}`, 'PATCH', payload, 'License updated.')
      : await apiCall('/api/protected/admin/master-data/licenses', 'POST', payload, 'License created.');
    if (ok) {
      setEditingLicenseId(null);
      setLicenseNo('');
      setLicenseProductId('');
      setLicenseDesc('');
    }
  };

  const handleSaveWhFormat = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      formatCode: whCode,
      formatName: whName,
      description: whDesc || null,
    };
    const ok = editingWhId
      ? await apiCall(`/api/protected/admin/master-data/warehouse-formats/${editingWhId}`, 'PATCH', payload, 'Warehouse format updated.')
      : await apiCall('/api/protected/admin/master-data/warehouse-formats', 'POST', payload, 'Warehouse format created.');
    if (ok) {
      setEditingWhId(null);
      setWhCode('');
      setWhName('');
      setWhDesc('');
    }
  };

  const handleSaveUnitConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiCall(
      '/api/protected/admin/master-data/unit-configs',
      'PUT',
      {
        unitId: cfgUnitId,
        defaultProductId: cfgProductId || null,
        defaultLicenseId: cfgLicenseId || null,
        defaultWhFormatId: cfgWhFormatId || null,
        defaultStorage: cfgStorage || null,
        defaultCountryOfOrigin: cfgCountry || null,
        weightUnit: cfgWeightUnit || 'Kgs',
      },
      'Unit default configuration saved.'
    );
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="MASTER DATA GOVERNANCE"
          title="Loading Master Data..."
          description="Loading manufacturing units, products, batches, licenses, and warehouse formats..."
          icon="database"
        />
        <FormSkeleton />
      </div>
    );
  }

  const tabs: Array<{ key: TabKey; label: string; count?: number }> = [
    { key: 'units', label: 'Units & Addresses', count: catalog?.units.length },
    { key: 'unit_configs', label: 'Unit Defaults', count: catalog?.unitConfigurations.length },
    { key: 'products', label: 'Products (CAS)', count: catalog?.products.length },
    { key: 'batches', label: 'Batches', count: catalog?.batches.length },
    { key: 'licenses', label: 'Licenses', count: catalog?.licenses.length },
    { key: 'wh_formats', label: 'WH Formats', count: catalog?.warehouseFormats.length },
    { key: 'containers', label: 'Containers', count: catalog?.containers.length },
  ];

  return (
    <div className="space-y-4 lg:space-y-5 animate-in fade-in duration-300">
      <PageHeader
        eyebrow="ENTERPRISE MASTER DATA"
        title="Master Data & Unit Configuration"
        description="Manage manufacturing units, default configurations, products, batches, licenses, warehouse formats, and containers."
        icon="database"
        iconVariant="gold"
      >
        <Button
          variant="outline"
          size="sm"
          onClick={() => fetchCatalog(true)}
          disabled={isRefreshing}
        >
          <RefreshCw className={isRefreshing ? 'h-3 w-3 animate-spin' : 'h-3 w-3'} />
          <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
        </Button>
      </PageHeader>

      {loadError && !catalog && (
        <div className="space-y-3">
          <AlertBanner variant="error" title="Master Data Unavailable">
            {loadError}
          </AlertBanner>
          <EmptyState
            icon="database"
            title="Could Not Load Master Data"
            description={loadError}
            action={
              <Button variant="gold" size="sm" onClick={() => fetchCatalog(true)} disabled={isRefreshing}>
                <RefreshCw className={isRefreshing ? 'h-3 w-3 animate-spin' : 'h-3 w-3'} />
                <span>Retry</span>
              </Button>
            }
          />
        </div>
      )}

      {loadError && catalog && (
        <AlertBanner variant="error" title="Refresh Failed">
          {loadError}
        </AlertBanner>
      )}

      {catalog?.partialErrors && catalog.partialErrors.length > 0 && (
        <AlertBanner variant="warning" title="Partial Data Unavailable">
          Some sections could not be retrieved ({catalog.partialErrors.join(', ')}). Other sections remain available; click Refresh to retry.
        </AlertBanner>
      )}

      {catalog && !catalog.migrationApplied && (
        <AlertBanner variant="warning" title="Database Migration Required">
          The Master Data and Container Tracking tables have not been created on your remote Supabase database yet.
          Execute <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-[var(--color-border)]">supabase/migrations/20261205000000_master_data_and_containers.sql</code> in the Supabase SQL Editor, then click Refresh.
        </AlertBanner>
      )}

      {feedback && (
        <AlertBanner variant={feedback.type === 'success' ? 'success' : 'error'}>
          {feedback.text}
        </AlertBanner>
      )}

      {catalog?.migrationApplied && (
        <>
          {/* Tab Strip */}
          <div className="p-1.5 rounded-lg bg-white border border-[var(--color-border)] shadow-xs flex flex-wrap gap-1.5">
            {tabs.map((t) => (
              <Button
                key={t.key}
                variant={activeTab === t.key ? 'gold' : 'ghost'}
                size="sm"
                onClick={() => {
                  setActiveTab(t.key);
                  setFeedback(null);
                }}
              >
                <span>{t.label}</span>
                {t.count !== undefined && (
                  <Badge variant={activeTab === t.key ? 'default' : 'outline'} className="text-[9.5px] px-1.5 py-0">
                    {t.count}
                  </Badge>
                )}
              </Button>
            ))}
          </div>

          {/* UNITS TAB */}
          {activeTab === 'units' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
              <Card className="lg:col-span-1 overflow-hidden">
                <CardHeader className="bg-[var(--color-bg-secondary)] border-b border-[var(--color-border-subtle)] py-3 px-4">
                  <CardTitle className="text-xs font-bold text-[#001840]">
                    {editingUnitId ? 'Edit Unit' : 'Create New Unit'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4">
                  <form onSubmit={handleSaveUnit} className="space-y-3">
                    <div className="space-y-1">
                      <Label required>Unit Code</Label>
                      <Input required value={unitCode} onChange={(e) => setUnitCode(e.target.value)} placeholder="Unit code" />
                    </div>
                    <div className="space-y-1">
                      <Label required>Unit Name</Label>
                      <Input required value={unitName} onChange={(e) => setUnitName(e.target.value)} placeholder="Unit display name" />
                    </div>
                    <div className="space-y-1">
                      <Label required>Manufacturer Name</Label>
                      <Input required value={manufacturerName} onChange={(e) => setManufacturerName(e.target.value)} placeholder="Legal manufacturer name" />
                    </div>
                    <div className="space-y-1">
                      <Label required>Manufacturer Address</Label>
                      <Textarea
                        required
                        value={manufacturerAddress}
                        onChange={(e) => setManufacturerAddress(e.target.value)}
                        placeholder="Full unit address displayed on label"
                        className="text-xs min-h-[68px]"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Default Country of Origin</Label>
                      <Input value={unitCountry} onChange={(e) => setUnitCountry(e.target.value)} placeholder="Country name" />
                    </div>
                    <div className="flex gap-2 pt-1.5">
                      <Button type="submit" variant="gold" size="sm" className="flex-1">
                        {editingUnitId ? <Save className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                        <span>{editingUnitId ? 'Update Unit' : 'Create Unit'}</span>
                      </Button>
                      {editingUnitId && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditingUnitId(null);
                            setUnitCode('');
                            setUnitName('');
                            setManufacturerName('');
                            setManufacturerAddress('');
                          }}
                        >
                          Cancel
                        </Button>
                      )}
                    </div>
                  </form>
                </CardContent>
              </Card>

              <Card className="lg:col-span-2 overflow-hidden">
                {catalog.units.length === 0 ? (
                  <div className="p-5">
                    <EmptyState
                      icon="database"
                      title="No Units Configured"
                      description="Create a manufacturing unit to assign operators and generate labels."
                    />
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Unit</TableHead>
                        <TableHead>Manufacturer &amp; Address</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {catalog.units.map((u) => (
                        <TableRow key={u.id}>
                          <TableCell>
                            <div className="font-bold text-xs text-[#001840]">{u.unitName}</div>
                            <div className="font-mono text-[10.5px] text-[var(--color-text-muted)]">{u.unitCode}</div>
                          </TableCell>
                          <TableCell className="text-xs">
                            <div className="font-semibold text-[#001840]">{u.manufacturerName}</div>
                            <div className="text-[11px] text-[var(--color-text-muted)] max-w-xs break-words leading-snug mt-0.5">{u.manufacturerAddress}</div>
                          </TableCell>
                          <TableCell>
                            <Badge variant={u.isActive ? 'success' : 'destructive'}>
                              {u.isActive ? 'Active' : 'Inactive'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap space-x-1">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              aria-label={`Edit ${u.unitName}`}
                              onClick={() => {
                                setEditingUnitId(u.id);
                                setUnitCode(u.unitCode);
                                setUnitName(u.unitName);
                                setManufacturerName(u.manufacturerName);
                                setManufacturerAddress(u.manufacturerAddress);
                                setUnitCountry(u.countryOfOrigin);
                              }}
                            >
                              <Edit3 className="h-3 w-3" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              aria-label={`Toggle status for ${u.unitName}`}
                              onClick={() =>
                                apiCall(
                                  `/api/protected/admin/master-data/units/${u.id}`,
                                  'PATCH',
                                  { isActive: !u.isActive },
                                  `Unit ${u.isActive ? 'deactivated' : 'activated'}.`
                                )
                              }
                            >
                              <Power className="h-3 w-3" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </div>
          )}

          {/* UNIT DEFAULTS CONFIG TAB */}
          {activeTab === 'unit_configs' && (
            <Card className="overflow-hidden">
              <CardHeader className="bg-[var(--color-bg-secondary)] border-b border-[var(--color-border-subtle)] py-3 px-4">
                <CardTitle className="text-xs font-bold text-[#001840]">
                  Unit-Wise Persistent Default Configuration
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4">
                <form onSubmit={handleSaveUnitConfig} className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label required>Select Unit</Label>
                    <Select required value={cfgUnitId} onChange={(e) => selectConfigUnit(e.target.value)}>
                      <option value="" disabled>Select Unit to Configure</option>
                      {catalog.units.map((u) => (
                        <option key={u.id} value={u.id}>{u.unitName} ({u.unitCode})</option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs font-bold">Weight Unit *</Label>
                    <Input required value={cfgWeightUnit} onChange={(e) => setCfgWeightUnit(e.target.value)} placeholder="Kgs" />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs font-bold">Default Product</Label>
                    <Select value={cfgProductId} onChange={(e) => setCfgProductId(e.target.value)}>
                      <option value="">None</option>
                      {catalog.products.filter((p) => p.isActive).map((p) => (
                        <option key={p.id} value={p.id}>{p.productName} ({p.casNo})</option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs font-bold">Default License</Label>
                    <Select value={cfgLicenseId} onChange={(e) => setCfgLicenseId(e.target.value)}>
                      <option value="">None</option>
                      {catalog.licenses
                        .filter((l) => l.isActive && (!cfgUnitId || l.unitId === cfgUnitId))
                        .map((l) => (
                          <option key={l.id} value={l.id}>{l.licenseNo}</option>
                        ))}
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs font-bold">Default Warehouse Format</Label>
                    <Select value={cfgWhFormatId} onChange={(e) => setCfgWhFormatId(e.target.value)}>
                      <option value="">None</option>
                      {catalog.warehouseFormats.filter((w) => w.isActive).map((w) => (
                        <option key={w.id} value={w.id}>{w.formatCode} — {w.formatName}</option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs font-bold">Default Country of Origin</Label>
                    <Input value={cfgCountry} onChange={(e) => setCfgCountry(e.target.value)} placeholder="Country name" />
                  </div>

                  <div className="space-y-1 md:col-span-2">
                    <Label className="text-xs font-bold">Default Storage Conditions</Label>
                    <Input value={cfgStorage} onChange={(e) => setCfgStorage(e.target.value)} placeholder="Storage conditions" />
                  </div>

                  <div className="md:col-span-2 flex justify-end pt-1.5">
                    <Button type="submit" variant="gold" size="sm" className="gap-1.5" disabled={!cfgUnitId}>
                      <Save className="h-3.5 w-3.5" />
                      Save Unit Defaults
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {/* PRODUCTS TAB */}
          {activeTab === 'products' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
              <Card className="lg:col-span-1 overflow-hidden">
                <CardHeader className="bg-[#FAF8F3] border-b border-[rgba(16,42,113,0.08)] py-3 px-4">
                  <CardTitle className="text-xs font-bold text-[#001840]">
                    {editingProductId ? 'Edit Product' : 'Create Product'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4">
                  <form onSubmit={handleSaveProduct} className="space-y-3">
                    <div className="space-y-1">
                      <Label>Product Code</Label>
                      <Input value={productCode} onChange={(e) => setProductCode(e.target.value)} placeholder="Optional SKU" />
                    </div>
                    <div className="space-y-1">
                      <Label required>Product Name</Label>
                      <Input required value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="Product name" />
                    </div>
                    <div className="space-y-1">
                      <Label required>CAS Number</Label>
                      <Input required value={casNo} onChange={(e) => setCasNo(e.target.value)} placeholder="CAS registry number" />
                    </div>
                    <div className="space-y-1">
                      <Label>Default Storage Conditions</Label>
                      <Input value={productStorage} onChange={(e) => setProductStorage(e.target.value)} placeholder="Storage conditions" />
                    </div>
                    <div className="space-y-1">
                      <Label>Default Country of Origin</Label>
                      <Input value={productCountry} onChange={(e) => setProductCountry(e.target.value)} placeholder="Country name" />
                    </div>
                    <div className="flex gap-2 pt-1.5">
                      <Button type="submit" variant="gold" size="sm" className="flex-1 gap-1.5">
                        {editingProductId ? <Save className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                        {editingProductId ? 'Update Product' : 'Create Product'}
                      </Button>
                      {editingProductId && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditingProductId(null);
                            setProductCode('');
                            setProductName('');
                            setCasNo('');
                            setProductStorage('');
                            setProductCountry('');
                          }}
                        >
                          Cancel
                        </Button>
                      )}
                    </div>
                  </form>
                </CardContent>
              </Card>

              <Card className="lg:col-span-2 overflow-hidden">
                {catalog.products.length === 0 ? (
                  <div className="p-5">
                    <EmptyState
                      icon="product"
                      title="No Products Configured"
                      description="Add pharmaceutical products and CAS numbers to enable batch and label setup."
                    />
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Product Name</TableHead>
                        <TableHead>CAS No.</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {catalog.products.map((p) => (
                        <TableRow key={p.id}>
                          <TableCell>
                            <div className="font-bold text-xs text-[#001840]">{p.productName}</div>
                            {p.storageConditions && <div className="text-[10.5px] text-[#5E718D]">{p.storageConditions}</div>}
                          </TableCell>
                          <TableCell className="font-mono text-[11px]">{p.casNo}</TableCell>
                          <TableCell>
                            <Badge variant={p.isActive ? 'success' : 'destructive'}>
                              {p.isActive ? 'Active' : 'Inactive'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right space-x-1">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              aria-label={`Edit ${p.productName}`}
                              onClick={() => {
                                setEditingProductId(p.id);
                                setProductCode(p.productCode || '');
                                setProductName(p.productName);
                                setCasNo(p.casNo);
                                setProductStorage(p.storageConditions || '');
                                setProductCountry(p.defaultCountryOfOrigin || '');
                              }}
                            >
                              <Edit3 className="h-3 w-3" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              aria-label={`Toggle status for ${p.productName}`}
                              onClick={() =>
                                apiCall(
                                  `/api/protected/admin/master-data/products/${p.id}`,
                                  'PATCH',
                                  { isActive: !p.isActive },
                                  `Product ${p.isActive ? 'deactivated' : 'activated'}.`
                                )
                              }
                            >
                              <Power className="h-3 w-3" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </div>
          )}

          {/* BATCHES TAB */}
          {activeTab === 'batches' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
              <Card className="lg:col-span-1 overflow-hidden">
                <CardHeader className="bg-[#FAF8F3] border-b border-[rgba(16,42,113,0.08)] py-3 px-4">
                  <CardTitle className="text-xs font-bold text-[#001840]">
                    {editingBatchId ? 'Edit Batch' : 'Create Batch'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4">
                  <form onSubmit={handleSaveBatch} className="space-y-3">
                    <div className="space-y-1">
                      <Label required>Product</Label>
                      <Select required value={batchProductId} onChange={(e) => setBatchProductId(e.target.value)}>
                        <option value="" disabled>Select Product</option>
                        {catalog.products.map((p) => (
                          <option key={p.id} value={p.id}>{p.productName}</option>
                        ))}
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label>Unit Scope (Optional)</Label>
                      <Select value={batchUnitId} onChange={(e) => setBatchUnitId(e.target.value)}>
                        <option value="">All Authorized Units</option>
                        {catalog.units.map((u) => (
                          <option key={u.id} value={u.id}>{u.unitName}</option>
                        ))}
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label required>Batch No.</Label>
                      <Input required value={batchNo} onChange={(e) => setBatchNo(e.target.value)} placeholder="Batch or lot number" />
                    </div>
                    <div className="space-y-1">
                      <Label required>Manufacturing Date</Label>
                      <Input type="date" required value={batchMfgDate} onChange={(e) => setBatchMfgDate(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label required>Re-test / Expiry Date</Label>
                      <Input type="date" required value={batchExpiryDate} onChange={(e) => setBatchExpiryDate(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label>Planned Container Count</Label>
                      <Input type="number" min="1" value={batchTotalContainers} onChange={(e) => setBatchTotalContainers(e.target.value)} placeholder="Optional total containers" />
                    </div>
                    <div className="flex gap-2 pt-1.5">
                      <Button type="submit" variant="gold" size="sm" className="flex-1 gap-1.5">
                        {editingBatchId ? <Save className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                        {editingBatchId ? 'Update Batch' : 'Create Batch'}
                      </Button>
                      {editingBatchId && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditingBatchId(null);
                            setBatchProductId('');
                            setBatchUnitId('');
                            setBatchNo('');
                            setBatchMfgDate('');
                            setBatchExpiryDate('');
                            setBatchTotalContainers('');
                          }}
                        >
                          Cancel
                        </Button>
                      )}
                    </div>
                  </form>
                </CardContent>
              </Card>

              <Card className="lg:col-span-2 overflow-hidden">
                {catalog.batches.length === 0 ? (
                  <div className="p-5">
                    <EmptyState
                      icon="batch"
                      title="No Batches Configured"
                      description="Register a manufacturing batch with Mfg. and Re-test/Expiry dates."
                    />
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Batch No.</TableHead>
                        <TableHead>Product</TableHead>
                        <TableHead>Dates</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {catalog.batches.map((b) => (
                        <TableRow key={b.id}>
                          <TableCell>
                            <div className="font-mono font-bold text-xs text-[#001840]">{b.batchNo}</div>
                            {b.totalContainers && <div className="text-[10.5px] text-[#5E718D]">{b.totalContainers} containers planned</div>}
                          </TableCell>
                          <TableCell className="text-xs">
                            <div>{b.productName || b.productId}</div>
                            {b.unitName && <div className="text-[10.5px] text-[#5E718D]">Unit: {b.unitName}</div>}
                          </TableCell>
                          <TableCell className="font-mono text-[10.5px] text-[#5E718D]">
                            <div>Mfg: {b.mfgDate}</div>
                            <div>Exp: {b.retestExpiryDate}</div>
                          </TableCell>
                          <TableCell>
                            <Badge variant={b.isActive ? 'success' : 'destructive'}>
                              {b.isActive ? 'Active' : 'Inactive'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right space-x-1">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              aria-label={`Edit batch ${b.batchNo}`}
                              onClick={() => {
                                setEditingBatchId(b.id);
                                setBatchProductId(b.productId);
                                setBatchUnitId(b.unitId || '');
                                setBatchNo(b.batchNo);
                                setBatchMfgDate(b.mfgDate);
                                setBatchExpiryDate(b.retestExpiryDate);
                                setBatchTotalContainers(b.totalContainers ? String(b.totalContainers) : '');
                              }}
                            >
                              <Edit3 className="h-3 w-3" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              aria-label={`Toggle status for batch ${b.batchNo}`}
                              onClick={() =>
                                apiCall(
                                  `/api/protected/admin/master-data/batches/${b.id}`,
                                  'PATCH',
                                  { isActive: !b.isActive },
                                  `Batch ${b.isActive ? 'deactivated' : 'activated'}.`
                                )
                              }
                            >
                              <Power className="h-3 w-3" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </div>
          )}

          {/* LICENSES TAB */}
          {activeTab === 'licenses' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
              <Card className="lg:col-span-1 overflow-hidden">
                <CardHeader className="bg-[#FAF8F3] border-b border-[rgba(16,42,113,0.08)] py-3 px-4">
                  <CardTitle className="text-xs font-bold text-[#001840]">
                    {editingLicenseId ? 'Edit License' : 'Create License'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4">
                  <form onSubmit={handleSaveLicense} className="space-y-3">
                    <div className="space-y-1">
                      <Label required>License No.</Label>
                      <Input required value={licenseNo} onChange={(e) => setLicenseNo(e.target.value)} placeholder="Manufacturing license number" />
                    </div>
                    <div className="space-y-1">
                      <Label required>Unit</Label>
                      <Select required value={licenseUnitId} onChange={(e) => setLicenseUnitId(e.target.value)}>
                        <option value="" disabled>Select Unit</option>
                        {catalog.units.map((u) => (
                          <option key={u.id} value={u.id}>{u.unitName}</option>
                        ))}
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label>Product Association (Optional)</Label>
                      <Select value={licenseProductId} onChange={(e) => setLicenseProductId(e.target.value)}>
                        <option value="">All Products in Selected Unit</option>
                        {catalog.products.map((p) => (
                          <option key={p.id} value={p.id}>{p.productName}</option>
                        ))}
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label>Description</Label>
                      <Input value={licenseDesc} onChange={(e) => setLicenseDesc(e.target.value)} placeholder="Optional regulatory notes" />
                    </div>
                    <div className="flex gap-2 pt-1.5">
                      <Button type="submit" variant="gold" size="sm" className="flex-1 gap-1.5">
                        {editingLicenseId ? <Save className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                        {editingLicenseId ? 'Update License' : 'Create License'}
                      </Button>
                      {editingLicenseId && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditingLicenseId(null);
                            setLicenseNo('');
                            setLicenseUnitId('');
                            setLicenseProductId('');
                            setLicenseDesc('');
                          }}
                        >
                          Cancel
                        </Button>
                      )}
                    </div>
                  </form>
                </CardContent>
              </Card>

              <Card className="lg:col-span-2 overflow-hidden">
                {catalog.licenses.length === 0 ? (
                  <div className="p-5">
                    <EmptyState
                      icon="shield"
                      title="No Licenses Configured"
                      description="Register manufacturing licenses associated with each operational unit."
                    />
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>License No.</TableHead>
                        <TableHead>Unit / Product</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {catalog.licenses.map((l) => (
                        <TableRow key={l.id}>
                          <TableCell className="font-mono font-bold text-xs text-[#001840]">{l.licenseNo}</TableCell>
                          <TableCell className="text-xs">
                            <div className="font-semibold">{l.unitName || l.unitId}</div>
                            <div className="text-[10.5px] text-[#5E718D]">{l.productName || 'All Unit Products'}</div>
                          </TableCell>
                          <TableCell>
                            <Badge variant={l.isActive ? 'success' : 'destructive'}>
                              {l.isActive ? 'Active' : 'Inactive'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right space-x-1">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              aria-label={`Edit license ${l.licenseNo}`}
                              onClick={() => {
                                setEditingLicenseId(l.id);
                                setLicenseNo(l.licenseNo);
                                setLicenseUnitId(l.unitId);
                                setLicenseProductId(l.productId || '');
                                setLicenseDesc(l.description || '');
                              }}
                            >
                              <Edit3 className="h-3 w-3" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              aria-label={`Toggle status for license ${l.licenseNo}`}
                              onClick={() =>
                                apiCall(
                                  `/api/protected/admin/master-data/licenses/${l.id}`,
                                  'PATCH',
                                  { isActive: !l.isActive },
                                  `License ${l.isActive ? 'deactivated' : 'activated'}.`
                                )
                              }
                            >
                              <Power className="h-3 w-3" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </div>
          )}

          {/* WAREHOUSE FORMATS TAB */}
          {activeTab === 'wh_formats' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
              <Card className="lg:col-span-1 overflow-hidden">
                <CardHeader className="bg-[#FAF8F3] border-b border-[rgba(16,42,113,0.08)] py-3 px-4">
                  <CardTitle className="text-xs font-bold text-[#001840]">
                    {editingWhId ? 'Edit WH Format' : 'Create WH Format'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4">
                  <form onSubmit={handleSaveWhFormat} className="space-y-3">
                    <div className="space-y-1">
                      <Label required>Format Reference Number</Label>
                      <Input required value={whCode} onChange={(e) => setWhCode(e.target.value)} placeholder="SOP or label format code" />
                    </div>
                    <div className="space-y-1">
                      <Label required>Format Name</Label>
                      <Input required value={whName} onChange={(e) => setWhName(e.target.value)} placeholder="Format display name" />
                    </div>
                    <div className="space-y-1">
                      <Label>Description</Label>
                      <Input value={whDesc} onChange={(e) => setWhDesc(e.target.value)} placeholder="SOP / packaging scope" />
                    </div>
                    <div className="flex gap-2 pt-1.5">
                      <Button type="submit" variant="gold" size="sm" className="flex-1 gap-1.5">
                        {editingWhId ? <Save className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                        {editingWhId ? 'Update Format' : 'Create Format'}
                      </Button>
                      {editingWhId && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditingWhId(null);
                            setWhCode('');
                            setWhName('');
                            setWhDesc('');
                          }}
                        >
                          Cancel
                        </Button>
                      )}
                    </div>
                  </form>
                </CardContent>
              </Card>

              <Card className="lg:col-span-2 overflow-hidden">
                {catalog.warehouseFormats.length === 0 ? (
                  <div className="p-5">
                    <EmptyState
                      icon="document"
                      title="No Warehouse Formats Configured"
                      description="Add warehouse SOP label format references for label printing."
                    />
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Format Reference</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {catalog.warehouseFormats.map((w) => (
                        <TableRow key={w.id}>
                          <TableCell className="font-mono font-bold text-xs text-[#001840]">{w.formatCode}</TableCell>
                          <TableCell className="text-xs">{w.formatName}</TableCell>
                          <TableCell>
                            <Badge variant={w.isActive ? 'success' : 'destructive'}>
                              {w.isActive ? 'Active' : 'Inactive'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right space-x-1">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              aria-label={`Edit format ${w.formatCode}`}
                              onClick={() => {
                                setEditingWhId(w.id);
                                setWhCode(w.formatCode);
                                setWhName(w.formatName);
                                setWhDesc(w.description || '');
                              }}
                            >
                              <Edit3 className="h-3 w-3" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              aria-label={`Toggle status for format ${w.formatCode}`}
                              onClick={() =>
                                apiCall(
                                  `/api/protected/admin/master-data/warehouse-formats/${w.id}`,
                                  'PATCH',
                                  { isActive: !w.isActive },
                                  `Warehouse format ${w.isActive ? 'deactivated' : 'activated'}.`
                                )
                              }
                            >
                              <Power className="h-3 w-3" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </div>
          )}

          {/* CONTAINERS TAB */}
          {activeTab === 'containers' && (
            <Card className="overflow-hidden">
              <CardHeader className="bg-[#FAF8F3] border-b border-[rgba(16,42,113,0.08)] py-3 px-4">
                <CardTitle className="text-xs font-bold text-[#001840]">
                  Tracked Batch Containers &amp; Weights
                </CardTitle>
              </CardHeader>
              {catalog.containers.length === 0 ? (
                <div className="p-5">
                  <EmptyState
                    icon="batch"
                    title="No Tracked Containers Yet"
                    description="Containers are created automatically when operators generate traceability labels using Master Data."
                  />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Container</TableHead>
                      <TableHead>Product / Batch</TableHead>
                      <TableHead>Unit</TableHead>
                      <TableHead>Gross / Tare / Net</TableHead>
                      <TableHead>PRC</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {catalog.containers.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="font-mono font-bold text-xs text-[#001840]">{c.containerNo}</TableCell>
                        <TableCell className="text-xs">
                          <div className="font-semibold">{c.productName || c.productId}</div>
                          <div className="font-mono text-[10.5px] text-[#5E718D]">Batch: {c.batchNo || c.batchId}</div>
                        </TableCell>
                        <TableCell className="text-xs">{c.unitName || c.unitId}</TableCell>
                        <TableCell className="font-mono text-[11px]">
                          {formatWeightNumber(c.grossWeight)} / {formatWeightNumber(c.tareWeight)} /{' '}
                          <strong>{formatWeightNumber(c.netWeight)} {c.weightUnit}</strong>
                        </TableCell>
                        <TableCell className="font-mono text-xs font-bold text-[#001840]">
                          {c.productReferenceCode || '—'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
