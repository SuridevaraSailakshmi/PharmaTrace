/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { FormDefinition, FormFieldDefinition, FormFieldType } from '@/types/forms';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { AlertBanner } from '@/components/ui/alert';
import { PageHeader } from '@/components/ui/page-header';
import { FormSkeleton } from '@/components/ui/skeleton-loader';
import { ArrowLeft, Save, Trash2, ArrowUp, ArrowDown, Plus, Settings2 } from 'lucide-react';
import Link from 'next/link';

function generateId() {
  return Math.random().toString(36).substring(2, 9);
}

const FIELD_TYPES: { value: FormFieldType; label: string }[] = [
  { value: 'short_text', label: 'Short Text' },
  { value: 'long_text', label: 'Long Text' },
  { value: 'integer', label: 'Integer' },
  { value: 'decimal', label: 'Decimal' },
  { value: 'date', label: 'Date' },
  { value: 'dropdown', label: 'Dropdown' },
  { value: 'system_generated', label: 'System Generated (Read-only)' },
];

export default function FormBuilderPage() {
  const { id } = useParams() as { id: string };
  const router = useRouter();
  const [form, setForm] = useState<FormDefinition | null>(null);
  const [fields, setFields] = useState<FormFieldDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);

  const fetchForm = async () => {
    setFetchError(null);
    try {
      const res = await fetch(`/api/protected/forms/${id}`);
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to fetch form');
      }
      const data = await res.json();
      setForm(data);
      setFields(data.fields || []);
    } catch (err: any) {
      setFetchError(err?.message || 'Could not retrieve schema definition.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchForm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const handleAddField = (type: FormFieldType) => {
    const newField: FormFieldDefinition = {
      id: generateId(),
      fieldKey: `field_${generateId()}`,
      label: 'New Field',
      fieldType: type,
      isRequired: false,
      sortOrder: fields.length + 1,
      config: {},
      ...(type === 'system_generated' ? { includeInQr: true } : {}),
    } as any;

    setFields([...fields, newField]);
    setSelectedFieldId(newField.id);
  };

  const updateSelectedField = (updates: Partial<FormFieldDefinition>) => {
    setFields(fields.map((f) => (f.id === selectedFieldId ? { ...f, ...updates } : f)));
  };

  const updateSelectedFieldConfig = (key: string, value: any) => {
    setFields(
      fields.map((f) => {
        if (f.id === selectedFieldId) {
          return { ...f, config: { ...(f.config || {}), [key]: value } };
        }
        return f;
      })
    );
  };

  const removeField = (fieldId: string) => {
    setFields(fields.filter((f) => f.id !== fieldId));
    if (selectedFieldId === fieldId) setSelectedFieldId(null);
  };

  const moveField = (index: number, direction: -1 | 1) => {
    if (index + direction < 0 || index + direction >= fields.length) return;
    const newFields = [...fields];
    const temp = newFields[index];
    newFields[index] = newFields[index + direction] as FormFieldDefinition;
    newFields[index + direction] = temp as FormFieldDefinition;

    const reordered = newFields.map((f, i) => ({ ...f, sortOrder: i + 1 }));
    setFields(reordered);
  };

  const handleSaveForm = async () => {
    if (!form) return;
    setSaving(true);
    setSaveError(null);
    try {
      const res = await fetch(`/api/protected/forms/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to save form');
      }
      alert('Form saved successfully. It is now active for workers.');
      router.push('/admin/forms');
    } catch (err: any) {
      setSaveError(err?.message || 'Failed to save form schema.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="SCHEMA BUILDER"
          title="Loading Schema Builder..."
          description="Loading field definitions..."
          icon="document"
        />
        <FormSkeleton />
      </div>
    );
  }

  if (!form) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="SCHEMA BUILDER"
          title="Form Not Found"
          description="Could not locate the requested schema."
          icon="document"
        />
        <AlertBanner variant="error" title="Missing Schema Definition">
          {fetchError || 'Form definition not found.'}
        </AlertBanner>
      </div>
    );
  }

  const selectedField = fields.find((f) => f.id === selectedFieldId);

  return (
    <div className="space-y-4 lg:space-y-5 animate-in fade-in duration-300">
      <PageHeader
        eyebrow="SCHEMA ARCHITECTURE STUDIO"
        title={`${form.name} Builder`}
        description="Configure form attributes, field order, validation rules, and QR payload mapping."
        icon="document"
        iconVariant="gold"
      >
        <Button asChild variant="outline" size="sm">
          <Link href="/admin/forms">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Forms Gallery</span>
          </Link>
        </Button>

        <Button onClick={handleSaveForm} disabled={saving} variant="gold" size="sm">
          <Save className="h-3.5 w-3.5" />
          <span>{saving ? 'Saving...' : 'Deploy Form Schema'}</span>
        </Button>
      </PageHeader>

      {saveError && (
        <AlertBanner variant="error" title="Schema Save Failed">
          {saveError}
        </AlertBanner>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        <div className="lg:col-span-2 space-y-3">
          <Card className="p-3.5 bg-white">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#001840] mb-2 flex items-center gap-1.5">
              <Plus className="h-3 w-3 text-[var(--color-accent-accessible)]" />
              <span>Add Attribute Field</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FIELD_TYPES.map((type) => (
                <Button
                  key={type.value}
                  variant="outline"
                  size="sm"
                  onClick={() => handleAddField(type.value)}
                  className="text-xs"
                >
                  + {type.label}
                </Button>
              ))}
            </div>
          </Card>

          {fields.length === 0 ? (
            <Card className="p-7 text-center border-dashed bg-white">
              <p className="text-xs text-[var(--color-text-muted)]">
                No attributes added to this schema yet. Click one of the field types above to initialize.
              </p>
            </Card>
          ) : (
            <div className="space-y-2">
              {fields.map((field, index) => {
                const isSelected = selectedFieldId === field.id;
                return (
                  <Card
                    key={field.id}
                    className={`cursor-pointer transition-all duration-150 ${
                      isSelected
                        ? 'border-[#B8975A] ring-2 ring-[#B8975A]/30 bg-[var(--color-bg-secondary)]'
                        : 'hover:border-[var(--color-border-hover)] bg-white'
                    }`}
                    onClick={() => setSelectedFieldId(field.id)}
                  >
                    <div className="py-2.5 px-3.5 flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span className="w-6 h-6 rounded-md bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[11px] font-mono font-bold flex items-center justify-center text-[#001840] shrink-0">
                          {index + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <h4 className="text-xs font-bold text-[#001840] truncate">{field.label}</h4>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-[var(--color-text-muted)] font-mono">
                            <span>{field.fieldKey}</span>
                            <span>•</span>
                            <span className="capitalize">{field.fieldType}</span>
                            {field.isRequired && (
                              <Badge variant="destructive" className="text-[9px] py-0">
                                Required
                              </Badge>
                            )}
                            {(field as any).includeInQr && (
                              <Badge variant="gold" className="text-[9px] py-0">
                                In QR
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0"
                          aria-label="Move field up"
                          disabled={index === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            moveField(index, -1);
                          }}
                        >
                          <ArrowUp className="h-3 w-3 text-[var(--color-text-muted)]" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0"
                          aria-label="Move field down"
                          disabled={index === fields.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            moveField(index, 1);
                          }}
                        >
                          <ArrowDown className="h-3 w-3 text-[var(--color-text-muted)]" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0 text-[var(--color-error)] hover:bg-[var(--color-error-bg)]"
                          aria-label="Remove field"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeField(field.id);
                          }}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-1">
          <Card className="sticky top-16 overflow-hidden">
            <CardHeader className="bg-[var(--color-bg-secondary)] border-b border-[var(--color-border-subtle)] py-3 px-4 flex flex-row items-center gap-2 space-y-0">
              <Settings2 className="h-3.5 w-3.5 text-[var(--color-accent-accessible)]" />
              <CardTitle className="text-[11px] uppercase tracking-wider font-bold text-[#001840]">
                Field Configuration
              </CardTitle>
            </CardHeader>

            <CardContent className="p-4">
              {selectedField ? (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label>Attribute Label</Label>
                    <Input
                      value={selectedField.label}
                      onChange={(e) => updateSelectedField({ label: e.target.value })}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label>Field Key (Database column)</Label>
                    <Input
                      value={selectedField.fieldKey}
                      onChange={(e) =>
                        updateSelectedField({ fieldKey: e.target.value.replace(/[^a-z0-9_]/g, '') })
                      }
                      className="font-mono text-xs"
                    />
                  </div>

                  <div className="space-y-2.5 pt-3 border-t border-[var(--color-border-subtle)]">
                    <label className="flex items-center gap-2.5 text-xs font-semibold text-[#001840] cursor-pointer">
                      <input
                        type="checkbox"
                        id="required"
                        checked={selectedField.isRequired}
                        onChange={(e) => updateSelectedField({ isRequired: e.target.checked })}
                        disabled={selectedField.fieldType === 'system_generated'}
                        className="rounded border-[var(--color-border-control)]"
                      />
                      <span>Mandatory Field for Operator</span>
                    </label>

                    <label className="flex items-center gap-2.5 text-xs font-semibold text-[#001840] cursor-pointer">
                      <input
                        type="checkbox"
                        id="includeQr"
                        checked={(selectedField as any).includeInQr || false}
                        onChange={(e) => updateSelectedField({ includeInQr: e.target.checked } as any)}
                        className="rounded border-[var(--color-border-control)]"
                      />
                      <span>Encode in Physical QR Payload</span>
                    </label>
                  </div>

                  <div className="space-y-1.5 pt-3 border-t border-[var(--color-border-subtle)]">
                    <Label>Help / Guidance Text</Label>
                    <Input
                      value={selectedField.config?.helpText || ''}
                      onChange={(e) => updateSelectedFieldConfig('helpText', e.target.value)}
                      placeholder="Operator tooltip"
                    />
                  </div>

                  {['short_text', 'long_text'].includes(selectedField.fieldType) && (
                    <div className="space-y-1.5">
                      <Label>Input Placeholder</Label>
                      <Input
                        value={selectedField.config?.placeholder || ''}
                        onChange={(e) => updateSelectedFieldConfig('placeholder', e.target.value)}
                        placeholder="e.g. Enter lot code"
                      />
                    </div>
                  )}

                  {selectedField.fieldType === 'system_generated' && (
                    <AlertBanner variant="info" title="System Generated">
                      Automatic read-only parameter populated during QR generation. Ensure key is &quot;prc&quot; or &quot;sscc&quot;.
                    </AlertBanner>
                  )}
                </div>
              ) : (
                <div className="text-center text-[var(--color-text-muted)] text-xs py-10 leading-relaxed">
                  Select an attribute field on the canvas to configure validation rules and schema parameters.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
