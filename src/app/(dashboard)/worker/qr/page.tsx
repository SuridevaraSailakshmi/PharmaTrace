'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { AlertBanner } from '@/components/ui/alert';
import { PageHeader } from '@/components/ui/page-header';
import { FormSkeleton } from '@/components/ui/skeleton-loader';
import { EmptyState } from '@/components/ui/empty-state';
import { DimensionalIcon } from '@/components/ui/dimensional-icon';
import { Download, Printer, RotateCcw, ArrowRight, ShieldCheck, QrCode, Lock, Package } from 'lucide-react';
import { FormDefinition } from '@/types/forms';
import { LabelPreviewFrame } from '@/components/qr/LabelPreviewFrame';
import { exportLabelAsPng } from '@/lib/qr/export-label-png';
import {
  calculateAndValidateWeights,
  formatWeightNumber,
  formatContainerNumber,
} from '@/lib/validation/weight';
import type {
  OperatorMasterContext,
  BatchRecord,
  LicenseRecord,
  ContainerRecord,
  MasterDataSelection,
} from '@/types/master-data';
import Link from 'next/link';

interface TraceabilityGenerationResult {
  qrRecordId: string;
  submissionId: string;
  productReferenceCode: string;
  sscc: string;
  qrPayload: string;
  qrRepresentationSvg: string;
  qrRepresentationPng: string;
  createdAt: string;
  resolvedFormData?: Record<string, string | number>;
}

const MASTER_MANAGED_KEYS = new Set([
  'product_name',
  'batch_no',
  'license_no',
  'cas_no',
  'mfg_date',
  'retest_expiry_date',
  'container_no',
  'country_of_origin',
  'storage',
  'manufactured_by',
  'manufacturer_address',
  'wh_format',
  'gross_weight',
  'tare_weight',
  'net_weight',
]);

export default function WorkerQrPage() {
  const [form, setForm] = useState<FormDefinition | null>(null);
  const [formData, setFormData] = useState<Record<string, string | number>>({});
  const [masterContext, setMasterContext] = useState<OperatorMasterContext | null>(null);

  // Master Data Dependent Selections
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [selectedBatchId, setSelectedBatchId] = useState<string>('');
  const [selectedLicenseId, setSelectedLicenseId] = useState<string>('');
  const [selectedWhFormatId, setSelectedWhFormatId] = useState<string>('');

  const [batches, setBatches] = useState<BatchRecord[]>([]);
  const [licenses, setLicenses] = useState<LicenseRecord[]>([]);
  const [batchContainers, setBatchContainers] = useState<ContainerRecord[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(false);
  const [loadingLicenses, setLoadingLicenses] = useState(false);

  // Weight & Container inputs
  const [containerNo, setContainerNo] = useState<string>('');
  const [containerSeq, setContainerSeq] = useState<number>(1);
  const [totalContainers, setTotalContainers] = useState<string>('');
  const [grossWeight, setGrossWeight] = useState<string>('');
  const [tareWeight, setTareWeight] = useState<string>('');
  const [countryOfOrigin, setCountryOfOrigin] = useState<string>('');
  const [storageConditions, setStorageConditions] = useState<string>('');

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TraceabilityGenerationResult | null>(null);
  const idempotencyKeyRef = useRef<string>('');

  const createIdempotencyKey = useCallback(() => {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }, []);

  const rotateIdempotencyKey = useCallback(() => {
    idempotencyKeyRef.current = createIdempotencyKey();
  }, [createIdempotencyKey]);

  const getIdempotencyKey = useCallback(() => {
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = createIdempotencyKey();
    }
    return idempotencyKeyRef.current;
  }, [createIdempotencyKey]);

  const masterMigrationPending = masterContext !== null && !masterContext.migrationApplied;
  const masterCatalogIncomplete = Boolean(
    masterContext?.migrationApplied &&
    (masterContext.authorizedUnits.length === 0 ||
      masterContext.products.length === 0 ||
      masterContext.warehouseFormats.length === 0)
  );
  const masterModeActive = Boolean(
    masterContext?.migrationApplied &&
    masterContext.authorizedUnits.length > 0 &&
    masterContext.products.length > 0 &&
    masterContext.warehouseFormats.length > 0
  );

  const selectedUnit = useMemo(
    () => masterContext?.authorizedUnits.find((u) => u.id === selectedUnitId) || null,
    [masterContext, selectedUnitId]
  );

  const selectedUnitConfig = useMemo(
    () => masterContext?.unitConfigurations.find((c) => c.unitId === selectedUnitId) || null,
    [masterContext, selectedUnitId]
  );

  const selectedProduct = useMemo(
    () => masterContext?.products.find((p) => p.id === selectedProductId) || null,
    [masterContext, selectedProductId]
  );

  const selectedBatch = useMemo(
    () => batches.find((b) => b.id === selectedBatchId) || null,
    [batches, selectedBatchId]
  );

  const selectedLicense = useMemo(
    () => licenses.find((l) => l.id === selectedLicenseId) || null,
    [licenses, selectedLicenseId]
  );

  const selectedWhFormat = useMemo(
    () => masterContext?.warehouseFormats.find((w) => w.id === selectedWhFormatId) || null,
    [masterContext, selectedWhFormatId]
  );

  const weightUnit = selectedUnitConfig?.weightUnit || 'Kgs';

  const weightCalc = useMemo(() => {
    if (!grossWeight.trim() && !tareWeight.trim()) {
      return { valid: false, grossWeight: 0, tareWeight: 0, netWeight: 0, error: undefined };
    }
    return calculateAndValidateWeights(grossWeight, tareWeight);
  }, [grossWeight, tareWeight]);

  const computedNetWeightDisplay = useMemo(() => {
    if (!grossWeight.trim() || !tareWeight.trim()) return '';
    if (!weightCalc.valid) return '';
    return formatWeightNumber(weightCalc.netWeight);
  }, [grossWeight, tareWeight, weightCalc]);

  const duplicateContainerExists = useMemo(() => {
    if (!containerNo.trim()) return false;
    return batchContainers.some(
      (c) => c.containerNo.toLowerCase() === containerNo.trim().toLowerCase()
    );
  }, [batchContainers, containerNo]);

  // Apply unit defaults cleanly when selectedUnitId or masterContext changes
  const applyUnitDefaults = useCallback(
    (unitId: string, ctx: OperatorMasterContext) => {
      const unit = ctx.authorizedUnits.find((u) => u.id === unitId);
      const cfg = ctx.unitConfigurations.find((c) => c.unitId === unitId);

      setCountryOfOrigin(cfg?.defaultCountryOfOrigin || unit?.countryOfOrigin || 'India');
      setStorageConditions(cfg?.defaultStorage || '');

      // Default WH Format for unit
      if (cfg?.defaultWhFormatId && ctx.warehouseFormats.some((w) => w.id === cfg.defaultWhFormatId)) {
        setSelectedWhFormatId(cfg.defaultWhFormatId);
      } else if (ctx.warehouseFormats.length === 1 && ctx.warehouseFormats[0]) {
        setSelectedWhFormatId(ctx.warehouseFormats[0].id);
      } else {
        setSelectedWhFormatId('');
      }

      // Default Product for unit
      if (cfg?.defaultProductId && ctx.products.some((p) => p.id === cfg.defaultProductId)) {
        setSelectedProductId(cfg.defaultProductId);
      } else {
        setSelectedProductId('');
      }

      // Clear dependent batch & container
      setSelectedBatchId('');
      setBatches([]);
      setBatchContainers([]);
      setContainerNo('');
      setTotalContainers('');
      setSelectedLicenseId(cfg?.defaultLicenseId || '');
    },
    []
  );

  // Initial load: active form + operator master context
  useEffect(() => {
    const loadInitial = async () => {
      try {
        const [formRes, ctxRes] = await Promise.all([
          fetch('/api/protected/forms/active'),
          fetch('/api/protected/master-data/context'),
        ]);

        if (!formRes.ok) {
          const errData = await formRes.json().catch(() => ({}));
          throw new Error(errData.error || 'Failed to fetch form definition');
        }
        const def = await formRes.json();
        setForm(def);

        if (ctxRes.ok) {
          const ctx: OperatorMasterContext = await ctxRes.json();
          setMasterContext(ctx);
          if (ctx.migrationApplied && ctx.authorizedUnits.length > 0) {
            const initialUnit =
              ctx.activeUnitId || ctx.defaultUnitId || ctx.authorizedUnits[0]!.id;
            setSelectedUnitId(initialUnit);
            applyUnitDefaults(initialUnit, ctx);
          }
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'An unknown error occurred');
      } finally {
        setIsLoading(false);
      }
    };
    loadInitial();
  }, [applyUnitDefaults]);

  // Load batches & licenses whenever Unit or Product changes
  useEffect(() => {
    if (!masterModeActive || !selectedUnitId) return;
    let cancelled = false;

    const loadLicenses = async () => {
      setLoadingLicenses(true);
      try {
        const params = new URLSearchParams({ unitId: selectedUnitId });
        if (selectedProductId) params.set('productId', selectedProductId);
        const res = await fetch(`/api/protected/master-data/licenses?${params.toString()}`);
        if (cancelled) return;
        if (res.ok) {
          const json = await res.json();
          const list: LicenseRecord[] = json.data || [];
          setLicenses(list);

          const defaultLicId = selectedUnitConfig?.defaultLicenseId;
          if (defaultLicId && list.some((l) => l.id === defaultLicId)) {
            setSelectedLicenseId(defaultLicId);
          } else if (list.length === 1 && list[0]) {
            setSelectedLicenseId(list[0].id);
          } else {
            setSelectedLicenseId((prev) => (list.some((l) => l.id === prev) ? prev : ''));
          }
        } else {
          const errJson = await res.json().catch(() => ({}));
          setError(errJson.error || 'Failed to load applicable licenses');
        }
      } catch {
        if (!cancelled) {
          setError('Unable to load applicable licenses. Please retry.');
        }
      } finally {
        if (!cancelled) {
          setLoadingLicenses(false);
        }
      }
    };

    loadLicenses();
    return () => {
      cancelled = true;
    };
  }, [masterModeActive, selectedUnitId, selectedProductId, selectedUnitConfig]);

  useEffect(() => {
    if (!masterModeActive || !selectedProductId) return;
    let cancelled = false;

    const loadBatches = async () => {
      setLoadingBatches(true);
      try {
        const params = new URLSearchParams({ productId: selectedProductId });
        if (selectedUnitId) params.set('unitId', selectedUnitId);
        const res = await fetch(`/api/protected/master-data/batches?${params.toString()}`);
        if (cancelled) return;
        if (res.ok) {
          const json = await res.json();
          const list: BatchRecord[] = json.data || [];
          setBatches(list);
          setSelectedBatchId((prev) => (list.some((b) => b.id === prev) ? prev : ''));
        } else {
          const errJson = await res.json().catch(() => ({}));
          setError(errJson.error || 'Failed to load product batches');
        }
      } catch {
        if (!cancelled) {
          setError('Unable to load product batches. Please retry.');
        }
      } finally {
        if (!cancelled) {
          setLoadingBatches(false);
        }
      }
    };

    loadBatches();
    return () => {
      cancelled = true;
    };
  }, [masterModeActive, selectedProductId, selectedUnitId]);

  // Load existing containers when Batch changes
  const fetchContainersForBatch = useCallback(async (batchId: string, batchTotal?: number | null) => {
    if (!batchId) return;
    setBatchContainers([]);
    try {
      const res = await fetch(`/api/protected/master-data/containers?batchId=${encodeURIComponent(batchId)}`);
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Failed to load recorded containers for batch');
      }
      const json = await res.json();
      const list: ContainerRecord[] = json.data || [];
      setBatchContainers(list);
      const effectiveTotal = batchTotal || list[0]?.totalContainers || null;
      if (effectiveTotal) {
        setTotalContainers(String(effectiveTotal));
      }
      const existingNos = new Set(list.map((c) => c.containerNo.trim().toLowerCase()));
      let nextSeq = 1;
      while (existingNos.has(formatContainerNumber(nextSeq, effectiveTotal).toLowerCase())) {
        nextSeq += 1;
      }
      setContainerSeq(nextSeq);
      setContainerNo(formatContainerNumber(nextSeq, effectiveTotal));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load containers for selected batch');
    }
  }, []);

  useEffect(() => {
    if (!selectedBatchId) return;
    const run = async () => {
      await fetchContainersForBatch(selectedBatchId, selectedBatch?.totalContainers);
    };
    run();
  }, [selectedBatchId, selectedBatch?.totalContainers, fetchContainersForBatch]);

  const handleUnitChange = (newUnitId: string) => {
    if (!masterContext) return;
    setSelectedUnitId(newUnitId);
    applyUnitDefaults(newUnitId, masterContext);
    fetch('/api/protected/master-data/active-unit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ unitId: newUnitId }),
    }).catch(() => undefined);
  };

  const handleProductChange = (newProductId: string) => {
    setSelectedProductId(newProductId);
    setSelectedBatchId('');
    setBatches([]);
    setBatchContainers([]);
    setContainerNo('');
    setTotalContainers('');

    const prod = masterContext?.products.find((p) => p.id === newProductId);
    if (!selectedUnitConfig?.defaultStorage) {
      setStorageConditions(prod?.storageConditions || '');
    }
    if (!selectedUnitConfig?.defaultCountryOfOrigin) {
      setCountryOfOrigin(prod?.defaultCountryOfOrigin || selectedUnit?.countryOfOrigin || 'India');
    }
  };

  const handleBatchChange = (newBatchId: string) => {
    setSelectedBatchId(newBatchId);
    const b = batches.find((item) => item.id === newBatchId);
    if (b?.totalContainers) {
      setTotalContainers(String(b.totalContainers));
    } else {
      setTotalContainers('');
    }
  };

  const handleInputChange = (fieldKey: string, value: string | number) => {
    setFormData((prev) => {
      const updated = { ...prev, [fieldKey]: value };
      if (fieldKey === 'gross_weight' || fieldKey === 'tare_weight') {
        const calc = calculateAndValidateWeights(
          fieldKey === 'gross_weight' ? value : updated.gross_weight,
          fieldKey === 'tare_weight' ? value : updated.tare_weight
        );
        updated.net_weight = calc.valid ? formatWeightNumber(calc.netWeight) : '';
      }
      return updated;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;

    setError(null);

    if (masterModeActive) {
      if (!selectedUnitId || !selectedProductId || !selectedBatchId || !selectedLicenseId || !selectedWhFormatId) {
        setError('Please select Unit, Product, Batch, License, and WH Format.');
        return;
      }
      if (!containerNo.trim()) {
        setError('Container No. is required.');
        return;
      }
      if (duplicateContainerExists) {
        setError(`Container "${containerNo.trim()}" already exists for this batch. Please use a unique container number.`);
        return;
      }
      if (!weightCalc.valid) {
        setError(weightCalc.error || 'Please enter valid Gross Weight and Tare Weight.');
        return;
      }

      const payloadFormData: Record<string, string | number> = {
        ...formData,
        product_name: selectedProduct?.productName || '',
        cas_no: selectedProduct?.casNo || '',
        batch_no: selectedBatch?.batchNo || '',
        mfg_date: selectedBatch?.mfgDate || '',
        retest_expiry_date: selectedBatch?.retestExpiryDate || '',
        license_no: selectedLicense?.licenseNo || '',
        wh_format: selectedWhFormat?.formatCode || '',
        manufactured_by: selectedUnit?.manufacturerName || '',
        manufacturer_address: selectedUnit?.manufacturerAddress || '',
        country_of_origin: countryOfOrigin.trim() || selectedUnit?.countryOfOrigin || 'India',
        storage: storageConditions.trim() || selectedProduct?.storageConditions || '',
        container_no: containerNo.trim(),
        gross_weight: `${formatWeightNumber(weightCalc.grossWeight)} ${weightUnit}`,
        tare_weight: `${formatWeightNumber(weightCalc.tareWeight)} ${weightUnit}`,
        net_weight: `${formatWeightNumber(weightCalc.netWeight)} ${weightUnit}`,
      };

      const selection: MasterDataSelection = {
        unitId: selectedUnitId,
        productId: selectedProductId,
        batchId: selectedBatchId,
        licenseId: selectedLicenseId,
        whFormatId: selectedWhFormatId,
        containerNo: containerNo.trim(),
        containerSequence: containerSeq,
        totalContainers: totalContainers ? parseInt(totalContainers, 10) : null,
        grossWeight: weightCalc.grossWeight,
        tareWeight: weightCalc.tareWeight,
        netWeight: weightCalc.netWeight,
        weightUnit,
      };

      setIsSubmitting(true);
      try {
        const res = await fetch('/api/protected/qr/generate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': getIdempotencyKey(),
          },
          body: JSON.stringify({
            formId: form.id,
            formData: payloadFormData,
            masterDataSelection: selection,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to generate QR');

        setFormData(data.resolvedFormData || payloadFormData);
        setResult(data);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'An unknown error occurred');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // Legacy fallback mode (pre-migration or empty master catalog)
    if (formData.gross_weight !== undefined || formData.tare_weight !== undefined) {
      const legacyWeights = calculateAndValidateWeights(formData.gross_weight, formData.tare_weight);
      if (!legacyWeights.valid) {
        setError(legacyWeights.error || 'Invalid Gross/Tare weight values.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/protected/qr/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': getIdempotencyKey(),
        },
        body: JSON.stringify({
          formId: form.id,
          formData,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate QR');

      setResult(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An unknown error occurred');
    } finally {
      setIsSubmitting(false);
    }
  };

  const labelRef = React.useRef<HTMLDivElement>(null);

  const resetFlow = () => {
    setResult(null);
    setError(null);
    setFormData({});
    setGrossWeight('');
    setTareWeight('');
    rotateIdempotencyKey();
    if (masterModeActive && masterContext && selectedUnitId) {
      applyUnitDefaults(selectedUnitId, masterContext);
    }
  };

  const nextContainerSameBatch = async () => {
    setResult(null);
    setError(null);
    setGrossWeight('');
    setTareWeight('');
    rotateIdempotencyKey();
    if (selectedBatchId) {
      await fetchContainersForBatch(selectedBatchId, selectedBatch?.totalContainers);
    }
  };

  const printQr = () => {
    window.print();
  };

  const downloadLabel = async () => {
    if (!labelRef.current || !result) return;
    try {
      await exportLabelAsPng(labelRef.current, `${result.productReferenceCode}_Label.png`);
    } catch (err) {
      console.error('Failed to generate label image', err);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="OPERATIONAL TRACEABILITY WORKFLOW"
          title="Generate Traceability QR &amp; SSCC"
          description="Loading active form schema and unit configuration..."
          icon="qr"
        />
        <FormSkeleton />
      </div>
    );
  }

  if (error && !form && !result) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="OPERATIONAL ERROR"
          title="Traceability Form Unavailable"
          description="Could not load the active traceability form."
          icon="qr"
        />
        <EmptyState
          icon="document"
          title="Active Form Configuration Missing"
          description={error}
          action={
            <Button onClick={() => window.location.reload()} variant="gold">
              Retry Connection
            </Button>
          }
        />
      </div>
    );
  }

  // --- STAGE 2: RESULT VIEW ---
  if (result) {
    const labelData = result.resolvedFormData || formData;
    return (
      <div className="space-y-4 lg:space-y-5 animate-in fade-in duration-300">
        <PageHeader
          eyebrow="TRACEABILITY RECORD CONFIRMED"
          title="Physical Label Verified"
          description="Review the generated Product Reference Code, SSCC-18, and print-ready compliance label."
          icon="check"
          iconVariant="emerald"
        >
          {masterModeActive && selectedBatchId && (
            <Button onClick={nextContainerSameBatch} variant="gold" size="sm">
              <Package className="h-3.5 w-3.5" />
              <span>Next Container</span>
            </Button>
          )}
          <Button onClick={resetFlow} variant="outline" size="sm">
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Generate Another</span>
          </Button>
        </PageHeader>

        {/* Success Header Banner */}
        <div className="card-3d p-4 bg-white border-l-4 border-l-[var(--color-success)] flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <DimensionalIcon name="check" variant="emerald" size="md" />
            <div className="min-w-0 flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[var(--color-success)] uppercase tracking-wider">
                GS1 Serialization Complete
              </span>
              <Badge variant="success">Immutable</Badge>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 text-xs w-full md:w-auto">
            <div className="px-3 py-1.5 rounded-lg bg-[var(--color-bg-secondary)] border border-[var(--color-border)] flex flex-col flex-1 md:flex-initial min-w-[150px]">
              <span className="text-[9.5px] uppercase tracking-wider font-bold text-[var(--color-text-muted)]">
                Product Reference Code
              </span>
              <span className="font-mono font-bold text-xs text-[#001840] mt-0.5">{result.productReferenceCode}</span>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-[var(--color-bg-secondary)] border border-[var(--color-border)] flex flex-col flex-1 md:flex-initial min-w-[150px]">
              <span className="text-[9.5px] uppercase tracking-wider font-bold text-[var(--color-text-muted)]">
                Logistics Unit SSCC
              </span>
              <span className="font-mono font-bold text-xs text-[var(--color-accent-accessible)] mt-0.5">{result.sscc}</span>
            </div>
          </div>
        </div>

        {/* Label Inspection Canvas Frame */}
        <div className="card-3d p-3.5 sm:p-4 bg-white">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#001840] uppercase tracking-wider pb-3 mb-3 border-b border-[var(--color-border-subtle)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-accent-accessible)]" />
            <span>Standard Physical Label Preview</span>
          </div>

          <LabelPreviewFrame
            prc={result.productReferenceCode}
            qrSvg={result.qrRepresentationSvg}
            payloadData={labelData as Record<string, string | number>}
            weightUnit={weightUnit}
            labelRef={labelRef}
          />
        </div>

        {/* Action Controls Toolbar */}
        <div className="card-3d p-3 sm:p-3.5 bg-white flex flex-wrap items-center justify-end gap-2 print:hidden">
          <Button onClick={printQr} variant="default" size="sm" className="flex-1 sm:flex-initial">
            <Printer className="h-3.5 w-3.5" />
            <span>Print Label</span>
          </Button>
          <Button onClick={downloadLabel} variant="gold" size="sm" className="flex-1 sm:flex-initial">
            <Download className="h-3.5 w-3.5" />
            <span>Download PNG</span>
          </Button>
          <Button asChild variant="outline" size="sm" className="flex-1 sm:flex-initial">
            <Link href={`/history/${result.qrRecordId || result.submissionId}`}>
              Audit Entry
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  // --- STAGE 1: FORM ENTRY ---
  return (
    <div className="space-y-4 lg:space-y-5 animate-in fade-in duration-300">
      <PageHeader
        eyebrow="OPERATIONAL DISPATCH"
        title="Generate Traceability QR & SSCC"
        description="Select unit, product, batch, license, warehouse format, and container weights to generate GS1 labels."
        icon="qr"
        iconVariant="gold"
      />

      {masterMigrationPending && (
        <AlertBanner variant="warning" title="Master Data Migration Pending">
          Master data tables are not yet provisioned on the connected Supabase instance. Falling back to schema field entry with automatic Net Weight calculation.
        </AlertBanner>
      )}

      {masterCatalogIncomplete && (
        <AlertBanner variant="error" title="Unit Assignment or Master Data Incomplete">
          {masterContext?.authorizedUnits.length === 0
            ? 'No active manufacturing unit is assigned to your operator account. Contact an Administrator to assign your default Unit.'
            : 'Active Units, Products, and Warehouse Formats must be configured in Admin Master Data before label generation.'}
        </AlertBanner>
      )}

      {/* Form Card */}
      <Card className="overflow-hidden">
        <CardHeader className="bg-[var(--color-bg-secondary)] border-b border-[var(--color-border-subtle)] py-3 px-4 flex flex-row items-center gap-2.5 space-y-0">
          <DimensionalIcon name="document" variant="navy" size="sm" />
          <CardTitle className="text-sm text-[#001840] truncate">
            {form?.name || 'Traceability Form'}
          </CardTitle>
        </CardHeader>

        <CardContent className="p-4 sm:p-5">
          <form id="qr-form" onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <AlertBanner variant="error" title="Validation Notice">
                {error}
              </AlertBanner>
            )}

            {masterModeActive && masterContext ? (
              <div className="space-y-4">
                {/* Section 1: Unit & Manufacturer Context */}
                <div className="p-3.5 sm:p-4 rounded-lg bg-[var(--color-bg-secondary)] border border-[var(--color-border)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#001840]">
                      1. Manufacturing Unit &amp; Warehouse Format
                    </h3>
                    {!masterContext.canSwitchUnits && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--color-text-muted)]">
                        <Lock className="h-3 w-3 text-[var(--color-accent-accessible)]" />
                        <span>Assigned Default Unit</span>
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="unit_select" required>
                        Manufacturing Unit
                      </Label>
                      <Select
                        id="unit_select"
                        required
                        disabled={!masterContext.canSwitchUnits && masterContext.authorizedUnits.length <= 1}
                        value={selectedUnitId}
                        onChange={(e) => handleUnitChange(e.target.value)}
                      >
                        <option value="" disabled>Select Unit</option>
                        {masterContext.authorizedUnits.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.unitName} ({u.unitCode})
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="wh_format_select" required>
                        Warehouse (WH) Format
                      </Label>
                      <Select
                        id="wh_format_select"
                        required
                        value={selectedWhFormatId}
                        onChange={(e) => setSelectedWhFormatId(e.target.value)}
                      >
                        <option value="" disabled>Select Warehouse Format</option>
                        {masterContext.warehouseFormats.map((wf) => (
                          <option key={wf.id} value={wf.id}>
                            {wf.formatCode} — {wf.formatName}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label>Manufactured By</Label>
                      <Input
                        value={selectedUnit?.manufacturerName || ''}
                        readOnly
                        disabled
                        className="font-semibold"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label>Manufacturer Address</Label>
                      <Input
                        value={selectedUnit?.manufacturerAddress || ''}
                        readOnly
                        disabled
                        className="text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Section 2: Product, Batch, CAS & License */}
                <div className="p-3.5 sm:p-4 rounded-lg bg-white border border-[var(--color-border)] space-y-3">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#001840]">
                    2. Product, Batch &amp; Regulatory Identifiers
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="product_select" required>
                        Product Name
                      </Label>
                      <Select
                        id="product_select"
                        required
                        value={selectedProductId}
                        onChange={(e) => handleProductChange(e.target.value)}
                      >
                        <option value="" disabled>Select Product</option>
                        {masterContext.products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.productName}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="cas_no_auto">CAS No.</Label>
                      <Input
                        id="cas_no_auto"
                        value={selectedProduct?.casNo || ''}
                        readOnly
                        disabled
                        placeholder="Auto-populated from Product"
                        className="font-mono"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="batch_select" required>
                        Batch No.
                      </Label>
                      <Select
                        id="batch_select"
                        required
                        disabled={!selectedProductId || loadingBatches}
                        value={selectedBatchId}
                        onChange={(e) => handleBatchChange(e.target.value)}
                      >
                        <option value="" disabled>
                          {loadingBatches
                            ? 'Loading batches...'
                            : !selectedProductId
                              ? 'Select a Product first'
                              : batches.length === 0
                                ? 'No active batches for this product'
                                : 'Select Batch'}
                        </option>
                        {batches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.batchNo}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="license_select" required>
                        License No.
                      </Label>
                      <Select
                        id="license_select"
                        required
                        disabled={!selectedUnitId || loadingLicenses}
                        value={selectedLicenseId}
                        onChange={(e) => setSelectedLicenseId(e.target.value)}
                      >
                        <option value="" disabled>
                          {loadingLicenses
                            ? 'Loading licenses...'
                            : licenses.length === 0
                              ? 'No applicable licenses found'
                              : 'Select License'}
                        </option>
                        {licenses.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.licenseNo}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="mfg_date_auto">Manufacturing Date</Label>
                      <Input
                        id="mfg_date_auto"
                        value={selectedBatch?.mfgDate || ''}
                        readOnly
                        disabled
                        placeholder="Auto-populated from Batch"
                        className="font-mono"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="expiry_date_auto">Re-test / Expiry Date</Label>
                      <Input
                        id="expiry_date_auto"
                        value={selectedBatch?.retestExpiryDate || ''}
                        readOnly
                        disabled
                        placeholder="Auto-populated from Batch"
                        className="font-mono"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="country_of_origin" required>
                        Country of Origin
                      </Label>
                      <Input
                        id="country_of_origin"
                        required
                        value={countryOfOrigin}
                        onChange={(e) => setCountryOfOrigin(e.target.value)}
                        placeholder="Country name"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="storage_conditions" required>
                        Storage Conditions
                      </Label>
                      <Input
                        id="storage_conditions"
                        required
                        value={storageConditions}
                        onChange={(e) => setStorageConditions(e.target.value)}
                        placeholder="Storage conditions"
                      />
                    </div>
                  </div>
                </div>

                {/* Section 3: Individual Container & Weight Calculation */}
                <div className="p-3.5 sm:p-4 rounded-lg bg-[var(--color-bg-secondary)] border border-[var(--color-border)] space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#001840]">
                      3. Container &amp; Weight Metrics ({weightUnit})
                    </h3>
                    {selectedBatch && (
                      <span className="text-[11px] font-mono text-[var(--color-text-muted)]">
                        Existing Containers in Batch: <strong className="text-[#001840]">{batchContainers.length}</strong>
                        {selectedBatch.totalContainers ? ` / ${selectedBatch.totalContainers}` : ''}
                      </span>
                    )}
                  </div>

                  {batchContainers.length > 0 && (
                    <div className="p-2.5 rounded-lg bg-white border border-[var(--color-border-subtle)] space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                        Recorded Containers for Batch {selectedBatch?.batchNo}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {batchContainers.map((c) => (
                          <span
                            key={c.id}
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[11px] font-mono text-[#001840]"
                          >
                            <span className="font-bold">{c.containerNo}</span>
                            <span className="text-[var(--color-text-muted)]">
                              ({formatWeightNumber(c.netWeight)} {c.weightUnit} Net)
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="container_no" required>
                        Container No.
                      </Label>
                      <Input
                        id="container_no"
                        required
                        value={containerNo}
                        onChange={(e) => setContainerNo(e.target.value)}
                        placeholder="e.g. 01/02"
                        className={`font-mono ${duplicateContainerExists ? 'border-[var(--color-error)] focus-visible:ring-[var(--color-error)]' : ''}`}
                      />
                      {duplicateContainerExists && (
                        <p className="text-xs text-[var(--color-error)] font-medium">
                          Container already exists in this batch.
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="gross_weight" required>
                        Gross Weight ({weightUnit})
                      </Label>
                      <Input
                        id="gross_weight"
                        type="number"
                        step="0.001"
                        min="0"
                        required
                        value={grossWeight}
                        onChange={(e) => setGrossWeight(e.target.value)}
                        placeholder="0.00"
                        className="font-mono"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="tare_weight" required>
                        Tare Weight ({weightUnit})
                      </Label>
                      <Input
                        id="tare_weight"
                        type="number"
                        step="0.001"
                        min="0"
                        required
                        value={tareWeight}
                        onChange={(e) => setTareWeight(e.target.value)}
                        placeholder="0.00"
                        className="font-mono"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="net_weight">
                        Net Weight ({weightUnit})
                      </Label>
                      <Input
                        id="net_weight"
                        value={computedNetWeightDisplay}
                        readOnly
                        disabled
                        placeholder="Gross - Tare"
                        className="font-mono font-bold text-[#001840]"
                      />
                    </div>
                  </div>

                  {grossWeight && tareWeight && !weightCalc.valid && weightCalc.error && (
                    <p className="text-xs text-[var(--color-error)] font-semibold">{weightCalc.error}</p>
                  )}
                </div>

                {form?.fields?.some(
                  (f) => f.fieldType !== 'system_generated' && !MASTER_MANAGED_KEYS.has(f.fieldKey)
                ) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
                      {form.fields
                        .filter((f) => f.fieldType !== 'system_generated' && !MASTER_MANAGED_KEYS.has(f.fieldKey))
                        .map((field) => (
                          <div key={field.id} className="space-y-1.5">
                            <Label htmlFor={field.fieldKey} required={field.isRequired}>
                              {field.label}
                            </Label>
                            <Input
                              id={field.fieldKey}
                              required={field.isRequired}
                              value={(formData[field.fieldKey] as string) || ''}
                              onChange={(e) => handleInputChange(field.fieldKey, e.target.value)}
                            />
                          </div>
                        ))}
                    </div>
                  )}
              </div>
            ) : masterCatalogIncomplete ? (
              <div className="py-10 text-center text-sm text-[var(--color-text-muted)]">
                Label generation is locked until your operator unit assignment and required Master Data records are active.
              </div>
            ) : (
              /* Fallback / Pre-Migration Dynamic Form with Auto-Computed Net Weight */
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {form?.fields
                  ?.filter((f) => f.fieldType !== 'system_generated')
                  .map((field) => {
                    const isNetWeight = field.fieldKey === 'net_weight';
                    const isWeightField = ['gross_weight', 'tare_weight', 'net_weight'].includes(field.fieldKey);
                    return (
                      <div key={field.id} className="space-y-1.5">
                        <Label htmlFor={field.fieldKey} className="flex items-center justify-between gap-2">
                          <span>{field.label}</span>
                          {isNetWeight ? (
                            <span className="text-[var(--color-text-muted)] font-normal lowercase text-[11px] tracking-normal">
                              auto-calculated
                            </span>
                          ) : field.isRequired ? (
                            <span className="text-[var(--color-error)] font-bold text-[11px] normal-case tracking-normal">
                              * Required
                            </span>
                          ) : (
                            <span className="text-[var(--color-text-muted)] font-normal lowercase text-[11px] tracking-normal">
                              optional
                            </span>
                          )}
                        </Label>

                        {['short_text', 'long_text', 'integer', 'decimal'].includes(field.fieldType) && (
                          <Input
                            id={field.fieldKey}
                            type={['integer', 'decimal'].includes(field.fieldType) ? 'number' : 'text'}
                            step={isWeightField || field.fieldType === 'decimal' ? '0.001' : '1'}
                            min={isWeightField ? '0' : undefined}
                            required={field.isRequired && !isNetWeight}
                            readOnly={isNetWeight}
                            disabled={isNetWeight}
                            placeholder={
                              isNetWeight
                                ? 'Calculated automatically (Gross - Tare)'
                                : field.config?.placeholder || `Enter ${field.label.toLowerCase()}`
                            }
                            value={(formData[field.fieldKey] as string) ?? ''}
                            onChange={(e) => handleInputChange(field.fieldKey, e.target.value)}
                            className={isNetWeight ? 'font-mono font-bold' : ''}
                          />
                        )}

                        {field.fieldType === 'date' && (
                          <Input
                            id={field.fieldKey}
                            type="date"
                            required={field.isRequired}
                            value={(formData[field.fieldKey] as string) || ''}
                            onChange={(e) => handleInputChange(field.fieldKey, e.target.value)}
                          />
                        )}

                        {field.fieldType === 'dropdown' && field.config?.options && (
                          <Select
                            id={field.fieldKey}
                            required={field.isRequired}
                            value={(formData[field.fieldKey] as string) || ''}
                            onChange={(e) => handleInputChange(field.fieldKey, e.target.value)}
                          >
                            <option value="" disabled>
                              Select {field.label}
                            </option>
                            {field.config.options.map((opt: { value: string; label: string }) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </Select>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </form>
        </CardContent>

        <CardFooter className="bg-[var(--color-bg-secondary)] border-t border-[var(--color-border-subtle)] py-3 px-4 flex flex-wrap justify-between items-center gap-2.5">
          <Button variant="ghost" size="sm" type="button" onClick={resetFlow}>
            Clear Attributes
          </Button>

          <Button
            type="submit"
            form="qr-form"
            disabled={
              isSubmitting ||
              masterCatalogIncomplete ||
              (masterModeActive && (duplicateContainerExists || !weightCalc.valid))
            }
            variant="gold"
            size="default"
          >
            {isSubmitting ? (
              <>
                <span className="h-4 w-4 rounded-full border-2 border-[#001840] border-t-transparent animate-spin" />
                <span>Generating QR &amp; SSCC...</span>
              </>
            ) : (
              <>
                <QrCode className="h-4 w-4" />
                <span>Generate Traceability QR</span>
                <ArrowRight className="h-4 w-4 opacity-80" />
              </>
            )}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
