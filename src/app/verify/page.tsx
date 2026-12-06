'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { LabelPreviewFrame } from '@/components/qr/LabelPreviewFrame';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { VerificationResult } from '@/services/qr/qr-verification.service';
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Ban,
  SearchX,
  ServerCrash,
  Lock,
  QrCode,
  Search,
} from 'lucide-react';

function VerifyContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const dataParam = searchParams.get('data');
  const prcParam = searchParams.get('prc');
  const ssccParam = searchParams.get('sscc');
  const hasQueryInput = Boolean(dataParam || prcParam || ssccParam);
  const queryKey = `${dataParam ?? ''}|${prcParam ?? ''}|${ssccParam ?? ''}`;

  const [lookupInput, setLookupInput] = useState(prcParam || ssccParam || dataParam || '');
  const [manualResult, setManualResult] = useState<VerificationResult | null>(null);
  const [queryVerification, setQueryVerification] = useState<{
    key: string;
    result: VerificationResult;
  } | null>(null);

  const loading = Boolean(hasQueryInput && queryVerification?.key !== queryKey);
  const result = hasQueryInput
    ? queryVerification?.key === queryKey
      ? queryVerification.result
      : null
    : manualResult;

  useEffect(() => {
    if (!hasQueryInput) return;

    const controller = new AbortController();
    fetch('/api/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rawPayload: dataParam,
        prc: prcParam,
        sscc: ssccParam,
      }),
      signal: controller.signal,
    })
      .then((res) => res.json() as Promise<VerificationResult>)
      .then((data) => {
        setQueryVerification({ key: queryKey, result: data });
      })
      .catch((err: unknown) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setQueryVerification({
          key: queryKey,
          result: {
            verified: false,
            status: 'SERVICE_UNAVAILABLE',
            reason: 'Unable to reach verification server. No decoded claims have been verified.',
          },
        });
      });

    return () => controller.abort();
  }, [hasQueryInput, dataParam, prcParam, ssccParam, queryKey]);

  const handleManualVerify = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = lookupInput.trim();
    if (!trimmed) {
      setManualResult({
        verified: false,
        status: 'INVALID',
        reason: 'Enter a Product Reference Code (PRC-YYYY-NNNNNN), SSCC-18, or QR payload string.',
      });
      return;
    }

    if (/^PRC-\d{4}-\d{6}$/i.test(trimmed)) {
      router.push(`/verify?prc=${encodeURIComponent(trimmed.toUpperCase())}`);
    } else if (/^\d{18}$/.test(trimmed)) {
      router.push(`/verify?sscc=${encodeURIComponent(trimmed)}`);
    } else {
      router.push(`/verify?data=${encodeURIComponent(trimmed)}`);
    }
  };

  const renderHeader = () => (
    <header className="site-header bg-[#001840] border-b border-white/10 text-white py-3 px-4 sticky top-0 z-50 shadow-sm">
      <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#102A71] border border-[#D9C59A]/60 flex items-center justify-center shrink-0">
            <ShieldCheck className="h-4 w-4 text-[#D9C59A]" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[13px] font-extrabold tracking-wider uppercase text-white leading-tight truncate">
              PHARMATRACE
            </span>
            <span className="text-[8.5px] font-bold tracking-[0.18em] text-[#D9C59A] uppercase leading-tight truncate">
              AUTHENTICITY VERIFICATION PORTAL
            </span>
          </div>
        </div>

        <Badge variant="gold" className="gap-1 py-0.5 shrink-0">
          <Lock className="h-2.5 w-2.5 text-[#7D612C]" />
          <span>Registry Verification</span>
        </Badge>
      </div>
    </header>
  );

  const renderLookupForm = () => (
    <form onSubmit={handleManualVerify} className="card-3d p-4 bg-white space-y-3">
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="flex-1">
          <label htmlFor="verify-lookup" className="block text-[11px] font-semibold text-[#001840] mb-1">
            Verify by PRC, SSCC-18, or Encoded Payload
          </label>
          <Input
            id="verify-lookup"
            name="lookup"
            value={lookupInput}
            onChange={(e) => setLookupInput(e.target.value)}
            placeholder="e.g. PRC-2026-000001 or 18-digit SSCC"
            className="font-mono text-xs"
          />
        </div>
        <div className="flex items-end">
          <Button type="submit" variant="default" size="sm" className="w-full sm:w-auto gap-1.5">
            <Search className="h-3.5 w-3.5" />
            <span>Verify Record</span>
          </Button>
        </div>
      </div>
    </form>
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--color-bg-secondary)] text-[#001840]">
        {renderHeader()}
        <main className="max-w-md mx-auto px-4 py-16">
          <div className="card-3d p-8 text-center space-y-3 bg-white">
            <div className="h-8 w-8 rounded-full border-3 border-[#B8975A] border-t-transparent animate-spin mx-auto" />
            <h2 className="text-sm font-bold text-[#001840]">Verifying Traceability Record</h2>
            <p className="text-xs text-[var(--color-text-muted)]">
              Checking payload structure and authoritative registry state...
            </p>
          </div>
        </main>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="min-h-screen bg-[var(--color-bg-secondary)] text-[#001840]">
        {renderHeader()}
        <main className="max-w-xl mx-auto px-4 py-10 space-y-4">
          <div className="card-3d p-6 text-center space-y-3 bg-white">
            <div className="mx-auto w-11 h-11 rounded-xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)] flex items-center justify-center">
              <QrCode className="h-5 w-5 text-[#001840]" />
            </div>
            <h1 className="text-base font-bold text-[#001840]">Verification Notice</h1>
            <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
              No pharmaceutical QR payload detected in the request parameter. Scan a PharmaTrace QR code or enter a registered identifier below.
            </p>
          </div>
          {renderLookupForm()}
        </main>
      </div>
    );
  }

  if (result.status !== 'VERIFIED') {
    const statusConfig = {
      TAMPERED: {
        title: 'Integrity Mismatch Detected',
        badge: 'TAMPERED PAYLOAD',
        icon: ShieldAlert,
        tone: 'text-[var(--color-error)] bg-[var(--color-error-bg)] border-[var(--color-error-border)]',
      },
      REVOKED: {
        title: 'Traceability Record Revoked',
        badge: result.recordStatus ? `STATUS: ${result.recordStatus}` : 'REVOKED',
        icon: Ban,
        tone: 'text-[var(--color-error)] bg-[var(--color-error-bg)] border-[var(--color-error-border)]',
      },
      NOT_FOUND: {
        title: 'Record Not Found',
        badge: 'UNREGISTERED',
        icon: SearchX,
        tone: 'text-amber-700 bg-amber-50 border-amber-200',
      },
      INVALID: {
        title: 'Verification Notice',
        badge: 'INVALID PAYLOAD',
        icon: AlertTriangle,
        tone: 'text-[var(--color-error)] bg-[var(--color-error-bg)] border-[var(--color-error-border)]',
      },
      SERVICE_UNAVAILABLE: {
        title: 'Verification Service Unavailable',
        badge: 'UNVERIFIED',
        icon: ServerCrash,
        tone: 'text-amber-700 bg-amber-50 border-amber-200',
      },
    }[result.status];

    const StatusIcon = statusConfig.icon;

    return (
      <div className="min-h-screen bg-[var(--color-bg-secondary)] text-[#001840]">
        {renderHeader()}
        <main className="max-w-xl mx-auto px-4 py-8 space-y-4">
          <div className="card-3d p-6 space-y-4 bg-white border-[var(--color-error-border)]">
            <div className="flex items-start gap-3">
              <div className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${statusConfig.tone}`}>
                <StatusIcon className="h-5 w-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-base font-bold text-[#001840]">{statusConfig.title}</h1>
                  <Badge variant="outline" className="text-[10px] font-bold">
                    {statusConfig.badge}
                  </Badge>
                </div>
                <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">{result.reason}</p>
              </div>
            </div>

            {result.mismatchDetails && result.mismatchDetails.length > 0 && (
              <div className="rounded-lg bg-[var(--color-error-bg)] border border-[var(--color-error-border)] p-3 space-y-1">
                <p className="text-[11px] font-bold text-[var(--color-error)]">Discrepancy Details</p>
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-[var(--color-text-secondary)]">
                  {result.mismatchDetails.map((detail, i) => (
                    <li key={i}>{detail}</li>
                  ))}
                </ul>
              </div>
            )}

            {result.payload && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[var(--color-border-subtle)] text-xs">
                <div>
                  <span className="text-[var(--color-text-muted)] block text-[10px] uppercase font-semibold">
                    Registered PRC
                  </span>
                  <span className="font-mono font-bold text-[#001840]">{result.payload.prc}</span>
                </div>
                <div>
                  <span className="text-[var(--color-text-muted)] block text-[10px] uppercase font-semibold">
                    Registered SSCC-18
                  </span>
                  <span className="font-mono font-bold text-[#001840]">{result.payload.sscc}</span>
                </div>
              </div>
            )}
          </div>

          {renderLookupForm()}
        </main>
      </div>
    );
  }

  const authoritativePayload = result.payload!;

  return (
    <div className="min-h-screen bg-[var(--color-bg-secondary)] text-[#001840]">
      {renderHeader()}

      <main className="max-w-4xl mx-auto px-4 py-4 sm:px-5 lg:py-6 space-y-4 lg:space-y-5">
        <div className="bg-[#001840] text-white surface-navy-3d rounded-xl p-4 sm:p-5">
          <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div className="space-y-1 max-w-xl">
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                Verified GS1 Traceability Record
              </h1>
              <p className="text-xs text-slate-200 leading-relaxed">
                Confirmed active registration against PharmaTrace authoritative serialization records.
              </p>
            </div>

            <div className="flex flex-col items-center p-3 rounded-lg bg-white/[0.08] border border-[#D9C59A]/40 text-center shrink-0 min-w-[132px]">
              <div className="w-9 h-9 rounded-full bg-[#0E8354]/25 border border-[#A6E3C7]/60 flex items-center justify-center mb-1.5">
                <CheckCircle2 className="h-5 w-5 text-[#A6E3C7]" />
              </div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-white">Authentic Record</span>
              <span className="text-[10px] text-[#D9C59A] font-mono mt-0.5">
                {result.recordStatus ?? 'GENERATED'}
              </span>
            </div>
          </div>

          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-4 pt-4 border-t border-white/15">
            <div className="p-2.5 rounded-lg bg-black/25 border border-white/10 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-200">Product Reference Code:</span>
              <span className="font-mono text-[11px] font-bold text-[#D9C59A]">{authoritativePayload.prc}</span>
            </div>
            <div className="p-2.5 rounded-lg bg-black/25 border border-white/10 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-200">SSCC Logistics Unit:</span>
              <span className="font-mono text-[11px] font-bold text-[#D9C59A]">{authoritativePayload.sscc}</span>
            </div>
          </div>
        </div>

        {result.masterData && (
          <div className="card-3d p-4 bg-white grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] block">
                Product
              </span>
              <span className="font-semibold text-[#001840]">
                {result.masterData.productName || 'Not linked'}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] block">
                Batch
              </span>
              <span className="font-mono font-semibold text-[#001840]">
                {result.masterData.batchNumber || 'Not linked'}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] block">
                Manufacturing Unit
              </span>
              <span className="font-semibold text-[#001840]">
                {result.masterData.unitName || 'Standard'}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] block">
                Registered At
              </span>
              <span className="font-mono text-[#001840]">
                {result.createdAt ? new Date(result.createdAt).toLocaleDateString() : '—'}
              </span>
            </div>
          </div>
        )}

        <div className="card-3d p-3.5 sm:p-4 bg-white">
          <div className="flex items-center gap-2 text-[11px] font-bold text-[#001840] uppercase tracking-wider pb-3 mb-3 border-b border-[var(--color-border-subtle)]">
            <QrCode className="h-3.5 w-3.5 text-[var(--color-accent-accessible)]" />
            <span>Physical Label Snapshot</span>
          </div>

          <LabelPreviewFrame
            prc={authoritativePayload.prc}
            qrSvg={result.qrSvg || ''}
            payloadData={authoritativePayload.data as Record<string, string | number>}
          />
        </div>

        {renderLookupForm()}
      </main>
    </div>
  );
}

export default function VerifyPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center p-4 bg-[var(--color-bg-secondary)]">
          <div className="text-center space-y-2">
            <div className="h-8 w-8 rounded-full border-3 border-[#B8975A] border-t-transparent animate-spin mx-auto" />
            <p className="text-sm font-semibold text-[#001840]">Initializing Verification Engine...</p>
          </div>
        </div>
      }
    >
      <VerifyContent />
    </Suspense>
  );
}
