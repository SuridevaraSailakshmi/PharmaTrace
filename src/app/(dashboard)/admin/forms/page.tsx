/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { AlertBanner } from '@/components/ui/alert';
import { FormDefinition } from '@/types/forms';
import { PageHeader } from '@/components/ui/page-header';
import { FormSkeleton } from '@/components/ui/skeleton-loader';
import { EmptyState } from '@/components/ui/empty-state';
import { DimensionalIcon } from '@/components/ui/dimensional-icon';
import { Plus, ArrowRight, Layers } from 'lucide-react';

export default function FormsPage() {
  const router = useRouter();
  const [forms, setForms] = useState<FormDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchForms = async () => {
    try {
      const res = await fetch('/api/protected/forms');
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to fetch forms');
      }
      const data = await res.json();
      setForms(data || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchForms();
  }, []);

  const handleCreateForm = async () => {
    try {
      const name = prompt('Enter form name:');
      if (!name) return;
      const res = await fetch('/api/protected/forms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, description: '' }),
      });
      if (!res.ok) throw new Error('Failed to create form');
      const data = await res.json();
      router.push(`/admin/forms/builder/${data.formId}`);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const navigateToBuilder = (formId: string) => {
    router.push(`/admin/forms/builder/${formId}`);
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="SCHEMA REPOSITORY"
          title="Loading Regulatory Schemas..."
          description="Fetching registered serialization templates..."
          icon="document"
        />
        <FormSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-4 lg:space-y-5 animate-in fade-in duration-300">
      <PageHeader
        eyebrow="REGULATORY ATTRIBUTE DEFINITIONS"
        title="Traceability Form Schemas"
        description="Create and manage pharmaceutical traceability form schemas."
        icon="document"
        iconVariant="navy"
      >
        <Button onClick={handleCreateForm} variant="gold" size="sm">
          <Plus className="h-3.5 w-3.5" />
          <span>New Schema Definition</span>
        </Button>
      </PageHeader>

      {error && (
        <AlertBanner variant="error" title="Schema Repository Error">
          {error}
        </AlertBanner>
      )}

      {forms.length === 0 ? (
        <EmptyState
          icon="document"
          title="No Schemas Created"
          description="Create your first pharmaceutical traceability schema to begin capturing batch and product attributes."
          action={
            <Button onClick={handleCreateForm} variant="gold">
              <Plus className="h-4 w-4" />
              <span>Create First Schema</span>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {forms.map((form) => (
            <Card key={form.id} className="card-3d-interactive flex flex-col justify-between overflow-hidden group">
              <CardHeader className="bg-[var(--color-bg-secondary)] pb-3 flex-1">
                <div className="flex justify-between items-start gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <DimensionalIcon name="document" variant="navy" size="sm" />
                    <div className="min-w-0 flex-1">
                      <CardTitle className="text-sm text-[#001840] group-hover:text-[var(--color-accent-accessible)] transition-colors break-words">
                        {form.name}
                      </CardTitle>
                    </div>
                  </div>
                  <Badge variant="gold" className="shrink-0">
                    Active
                  </Badge>
                </div>
                {form.description && (
                  <CardDescription className="line-clamp-2 mt-1.5 text-[11px]">
                    {form.description}
                  </CardDescription>
                )}
              </CardHeader>

              <CardFooter className="p-3 border-t border-[var(--color-border-subtle)] bg-white">
                <Button
                  size="sm"
                  variant="gold"
                  onClick={() => navigateToBuilder(form.id)}
                  className="w-full"
                >
                  <Layers className="h-3 w-3" />
                  <span>Manage Form Builder</span>
                  <ArrowRight className="h-3 w-3 ml-auto opacity-80" />
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
