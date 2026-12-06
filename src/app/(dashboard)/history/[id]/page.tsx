'use client';

import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import { Printer, ArrowLeft, FileText, Download } from 'lucide-react';
import Link from 'next/link';
import { LabelPreviewFrame } from '@/components/qr/LabelPreviewFrame';
import { exportLabelAsPng } from '@/lib/qr/export-label-png';
import { PageHeader } from '@/components/ui/page-header';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { DimensionalIcon } from '@/components/ui/dimensional-icon';
import { FormSkeleton } from '@/components/ui/skeleton-loader';
import { EmptyState } from '@/components/ui/empty-state';

interface FormField {
  label: string;
  fieldKey: string;
  fieldType: string;
  value?: string;
}

interface HistoryRecord {
  id: string;
  createdAt: string;
  status: string;
  productReferenceCode: string;
  sscc: string;
  form: { name: string };
  fields: FormField[];
  payload: Record<string, unknown>;
  createdByName?: string;
  container?: {
    id: string;
    container_no: string;
    gross_weight: number;
    tare_weight: number;
    net_weight: number;
    weight_unit: string;
  } | null;
}

export default function HistoryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const [record, setRecord] = useState<HistoryRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [svgUrl, setSvgUrl] = useState<string | null>(null);
  const [scale, setScale] = useState(1);
  const labelRef = useRef<HTMLDivElement>(null);

  const fetchRecord = async (id: string) => {
    try {
      const res = await fetch(`/api/protected/history/${id}`);
      if (!res.ok) throw new Error('Failed to fetch record');
      const data = await res.json();
      setRecord(data);

      const svgRes = await fetch(`/api/protected/history/${id}/render`);
      if (svgRes.ok) {
        const svgData = await svgRes.json();
        setSvgUrl(svgData.svg);
      }
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('An unknown error occurred');
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const resolveParams = async () => {
      const resolved = await params;
      fetchRecord(resolved.id);
    };
    resolveParams();
  }, [params]);

  const printRecord = () => {
    window.print();
  };

  const downloadRecordPng = async () => {
    if (!labelRef.current || !record) return;
    try {
      await exportLabelAsPng(labelRef.current, `${record.productReferenceCode}_Label.png`);
    } catch (err) {
      console.error('Failed to generate label image', err);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="SERIALIZATION INSPECTION"
          title="Loading Traceability Record..."
          description="Retrieving traceability audit record..."
          icon="history"
        />
        <FormSkeleton />
      </div>
    );
  }

  if (error || !record) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="INSPECTION ERROR"
          title="Record Not Found"
          description="Could not locate the requested traceability record."
          icon="history"
        />
        <EmptyState
          icon="search"
          title="Traceability Record Missing"
          description={error || 'The requested record identifier does not exist or has been archived.'}
          action={
            <Button asChild variant="gold">
              <Link href="/history">Back to History</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const labelPayloadData = (() => {
    if (!record) return {};
    const nested =
      record.payload && typeof record.payload.data === 'object' && record.payload.data !== null
        ? (record.payload.data as Record<string, string | number>)
        : {};
    const fromFields: Record<string, string | number> = {};
    for (const f of record.fields || []) {
      if (f.fieldKey && f.value !== undefined && f.value !== null) {
        fromFields[f.fieldKey] = f.value;
      }
    }
    return {
      ...fromFields,
      ...nested,
      ...(record.container?.weight_unit ? { weight_unit: record.container.weight_unit } : {}),
    };
  })();

  return (
    <div className="space-y-4 lg:space-y-5 animate-in fade-in duration-300">
      <PageHeader
        eyebrow="SERIALIZATION AUDIT RECORD"
        title={`PRC: ${record.productReferenceCode}`}
        description={`${record.form?.name || 'Traceability Form'} • ${new Date(record.createdAt).toLocaleString()}`}
        icon="history"
        iconVariant="gold"
      >
        <Button asChild variant="outline" size="sm">
          <Link href="/history">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Ledger</span>
          </Link>
        </Button>
        <Button onClick={downloadRecordPng} variant="outline" size="sm">
          <Download className="h-3.5 w-3.5" />
          <span>Download PNG</span>
        </Button>
        <Button onClick={printRecord} variant="gold" size="sm">
          <Printer className="h-3.5 w-3.5" />
          <span>Print Label</span>
        </Button>
      </PageHeader>

      {/* Top Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <Card className="p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block">
              Product Reference Code
            </span>
            <span className="inline-block font-mono font-bold text-xs text-[#001840] bg-[var(--color-bg-secondary)] px-2 py-0.5 rounded border border-[var(--color-border)] break-all">
              {record.productReferenceCode}
            </span>
          </div>
          <DimensionalIcon name="qr" variant="navy" size="md" className="shrink-0" />
        </Card>

        <Card className="p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block">
              Logistics Unit (SSCC-18)
            </span>
            <span className="font-mono font-bold text-xs text-[var(--color-accent-accessible)] break-all block">
              {record.sscc || 'N/A'}
            </span>
          </div>
          <DimensionalIcon name="sscc" variant="royal" size="md" className="shrink-0" />
        </Card>

        <Card className="p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block">
              Verification Status
            </span>
            <div>
              <StatusBadge status={record.status} />
            </div>
          </div>
          <DimensionalIcon name="shield" variant="emerald" size="md" className="shrink-0" />
        </Card>
      </div>

      {/* Main Inspection Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        <div className="lg:col-span-1 space-y-4">
          <Card className="overflow-hidden">
            <CardHeader className="bg-[var(--color-bg-secondary)] border-b border-[var(--color-border-subtle)] py-3 px-4">
              <CardTitle className="text-[11px] font-bold uppercase tracking-wider text-[#001840] flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-[var(--color-accent-accessible)]" />
                <span>Serialized Attributes</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 divide-y divide-[var(--color-border-subtle)]">
              {record.fields?.map((f) => (
                <div key={f.fieldKey} className="py-2 first:pt-0 last:pb-0 flex flex-col gap-0.5">
                  <span className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase tracking-wide">
                    {f.label}
                  </span>
                  <span className="text-xs font-semibold text-[#001840] break-words leading-snug">
                    {f.value || String(record.payload[f.fieldKey] || '—')}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Physical Label Preview Canvas */}
        <div className="lg:col-span-2">
          <div className="card-3d p-3.5 sm:p-4 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[var(--color-border-subtle)]">
              <span className="text-[11px] font-bold text-[#001840] uppercase tracking-wider">
                Standard GS1 Physical Label Rendering
              </span>
              <span className="text-[10.5px] font-mono text-[var(--color-text-muted)]">
                Scale: {Math.round(scale * 100)}%
              </span>
            </div>

            <LabelPreviewFrame
              prc={record.productReferenceCode}
              qrSvg={svgUrl || ''}
              payloadData={labelPayloadData}
              weightUnit={record.container?.weight_unit}
              labelRef={labelRef}
              onScaleChange={setScale}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
