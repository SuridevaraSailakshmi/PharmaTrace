/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { FormDefinition } from '@/types/forms';
import { DynamicFormRenderer } from '@/components/forms/DynamicFormRenderer';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { AlertBanner } from '@/components/ui/alert';
import { FormSkeleton } from '@/components/ui/skeleton-loader';
import { ArrowLeft } from 'lucide-react';
import type { UnitRecord } from '@/types/master-data';

export default function FormViewPage() {
  const { id } = useParams() as { id: string };
  const router = useRouter();
  const [form, setForm] = useState<FormDefinition | null>(null);
  const [authorizedUnits, setAuthorizedUnits] = useState<UnitRecord[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string> | null>(null);
  const [submissionResult, setSubmissionResult] = useState<{
    submissionId: string;
    submittedAt: string;
    valuesCount: number;
  } | null>(null);

  const submissionKeyRef = useRef<string>('');
  const ensureKey = () => {
    if (!submissionKeyRef.current) {
      submissionKeyRef.current =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }
    return submissionKeyRef.current;
  };

  useEffect(() => {
    const fetchFormAndContext = async () => {
      try {
        const [formRes, ctxRes] = await Promise.all([
          fetch(`/api/protected/forms/${id}`),
          fetch('/api/protected/master-data/context'),
        ]);
        if (!formRes.ok) {
          const errData = await formRes.json().catch(() => ({}));
          throw new Error(errData.error || 'Failed to load form');
        }
        const data = await formRes.json();
        setForm(data);

        if (ctxRes.ok) {
          const ctx = await ctxRes.json();
          if (ctx.migrationApplied && Array.isArray(ctx.authorizedUnits)) {
            setAuthorizedUnits(ctx.authorizedUnits);
            setSelectedUnitId(ctx.activeUnitId || ctx.defaultUnitId || ctx.authorizedUnits[0]?.id || '');
          }
        }
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchFormAndContext();
  }, [id]);

  const handleSubmit = async (values: Record<string, any>) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setSubmitError(null);
    setFieldErrors(null);
    setSubmissionResult(null);

    try {
      const res = await fetch(`/api/protected/forms/${id}/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': ensureKey(),
        },
        body: JSON.stringify({
          values,
          unitId: selectedUnitId || null,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.details && typeof data.details === 'object') {
          setFieldErrors(data.details as Record<string, string>);
        }
        throw new Error(data.error || 'Form submission failed');
      }

      setSubmissionResult({
        submissionId: data.submissionId,
        submittedAt: data.submittedAt,
        valuesCount: data.valuesCount,
      });
      // Rotate key after successful persistence so intentional subsequent submissions succeed
      submissionKeyRef.current = '';
    } catch (err: any) {
      setSubmitError(err?.message || 'Unable to submit form.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <PageHeader
          eyebrow="SCHEMA INSPECTION"
          title="Loading Schema..."
          description="Loading schema definition..."
          icon="document"
        />
        <FormSkeleton />
      </div>
    );
  }

  if (error || !form) {
    return (
      <div className="space-y-4">
        <PageHeader
          eyebrow="SCHEMA INSPECTION"
          title="Schema Unavailable"
          description="Could not retrieve the requested form definition."
          icon="document"
        />
        <AlertBanner variant="error" title="Schema Load Failed">
          {error || 'Form not found'}
        </AlertBanner>
      </div>
    );
  }

  return (
    <div className="space-y-4 lg:space-y-5 animate-in fade-in duration-300">
      <PageHeader
        eyebrow="SCHEMA VALIDATION & SUBMISSION"
        title={form.name}
        description={form.description || 'Validate and submit records against this traceability form schema.'}
        icon="document"
        iconVariant="navy"
      >
        <Button variant="outline" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back</span>
        </Button>
      </PageHeader>

      <div className="max-w-3xl space-y-3">
        {authorizedUnits.length > 0 && (
          <div className="card-3d p-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <Label htmlFor="form_unit_select" className="shrink-0">
              Manufacturing Unit Context
            </Label>
            <div className="w-full sm:w-72">
              <Select
                id="form_unit_select"
                value={selectedUnitId}
                onChange={(e) => setSelectedUnitId(e.target.value)}
              >
                {authorizedUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.unitName} ({u.unitCode})
                  </option>
                ))}
              </Select>
            </div>
          </div>
        )}

        {submitError && (
          <AlertBanner variant="error" title="Submission Failed">
            <div>{submitError}</div>
            {fieldErrors && (
              <ul className="mt-1.5 list-disc list-inside space-y-0.5 text-[11px]">
                {Object.entries(fieldErrors).map(([k, v]) => (
                  <li key={k}>{v}</li>
                ))}
              </ul>
            )}
          </AlertBanner>
        )}

        {submissionResult && (
          <AlertBanner variant="success" title="Form Submission Recorded">
            Submission ID <span className="font-mono font-bold">{submissionResult.submissionId}</span> ({submissionResult.valuesCount} fields) saved at{' '}
            {new Date(submissionResult.submittedAt).toLocaleString()}.
          </AlertBanner>
        )}

        <DynamicFormRenderer
          fields={form.fields}
          onSubmit={handleSubmit}
          isReadOnly={isSubmitting}
        />
      </div>
    </div>
  );
}
