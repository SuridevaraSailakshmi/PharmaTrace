/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import React, { useState } from 'react';
import { FormFieldDefinition } from '@/types/forms';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { calculateAndValidateWeights, formatWeightNumber } from '@/lib/validation/weight';

interface DynamicFormRendererProps {
  fields: FormFieldDefinition[];
  onSubmit?: (values: Record<string, any>) => void;
  isReadOnly?: boolean;
  initialValues?: Record<string, any>;
  title?: string;
  description?: string;
}

export function DynamicFormRenderer({
  fields,
  onSubmit,
  isReadOnly = false,
  initialValues = {},
  title,
  description,
}: DynamicFormRendererProps) {
  const [values, setValues] = useState<Record<string, any>>(initialValues);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleChange = (key: string, value: any) => {
    if (isReadOnly) return;
    setValues((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'gross_weight' || key === 'tare_weight') {
        const calc = calculateAndValidateWeights(
          key === 'gross_weight' ? value : next.gross_weight,
          key === 'tare_weight' ? value : next.tare_weight
        );
        next.net_weight = calc.valid ? formatWeightNumber(calc.netWeight) : '';
      }
      return next;
    });
    if (errors[key]) {
      setErrors((prev) => {
        const newErrs = { ...prev };
        delete newErrs[key];
        return newErrs;
      });
    }
  };

  const validate = () => {
    const newErrors: Record<string, string> = {};
    for (const field of fields) {
      if (field.fieldType === 'system_generated') continue;
      if (field.fieldKey === 'net_weight') continue;

      const val = values[field.fieldKey];
      if (field.isRequired && (val === undefined || val === null || val === '')) {
        newErrors[field.fieldKey] = `${field.label} is required`;
      }
    }
    if (values.gross_weight !== undefined && values.tare_weight !== undefined) {
      const w = calculateAndValidateWeights(values.gross_weight, values.tare_weight);
      if (!w.valid && w.error) {
        newErrors.net_weight = w.error;
      }
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validate() && onSubmit) {
      onSubmit(values);
    }
  };

  return (
    <Card className="w-full overflow-hidden">
      {(title || description) && (
        <CardHeader className="bg-[var(--color-bg-secondary)] border-b border-[var(--color-border-subtle)] py-3.5 px-4">
          {title && <CardTitle className="text-base font-bold text-[#001840]">{title}</CardTitle>}
          {description && <p className="text-xs text-[var(--color-text-muted)] mt-0.5">{description}</p>}
        </CardHeader>
      )}
      <CardContent className="p-4 sm:p-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {fields.map((field) => (
              <div key={field.id} className="space-y-1.5">
                <Label htmlFor={field.fieldKey} className="flex items-center justify-between gap-2">
                  <span>{field.label}</span>
                  {field.isRequired ? (
                    <span className="text-[var(--color-error)] font-bold text-[11px] normal-case tracking-normal">
                      * Required
                    </span>
                  ) : (
                    <span className="text-[var(--color-text-muted)] font-normal lowercase text-[11px] tracking-normal">
                      optional
                    </span>
                  )}
                </Label>

                {field.config?.helpText && (
                  <p className="text-[11px] text-[var(--color-text-muted)]">{field.config.helpText}</p>
                )}

                {field.fieldType === 'system_generated' ? (
                  <Input
                    id={field.fieldKey}
                    value={values[field.fieldKey] || 'SYSTEM GENERATED'}
                    disabled
                    readOnly
                    className="font-mono text-xs"
                  />
                ) : field.fieldType === 'long_text' ? (
                  <Textarea
                    id={field.fieldKey}
                    value={values[field.fieldKey] || ''}
                    onChange={(e) => handleChange(field.fieldKey, e.target.value)}
                    disabled={isReadOnly}
                    placeholder={field.config?.placeholder}
                  />
                ) : field.fieldType === 'dropdown' ? (
                  <Select
                    id={field.fieldKey}
                    value={values[field.fieldKey] || ''}
                    onChange={(e) => handleChange(field.fieldKey, e.target.value)}
                    disabled={isReadOnly}
                  >
                    <option value="" disabled>
                      Select {field.label}...
                    </option>
                    {field.config?.options?.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <Input
                    id={field.fieldKey}
                    type={
                      field.fieldType === 'date'
                        ? 'date'
                        : field.fieldType === 'decimal' || field.fieldType === 'integer'
                        ? 'number'
                        : 'text'
                    }
                    step={field.fieldType === 'decimal' ? '0.001' : undefined}
                    min={field.fieldType === 'decimal' || field.fieldType === 'integer' ? '0' : undefined}
                    value={values[field.fieldKey] || ''}
                    onChange={(e) => handleChange(field.fieldKey, e.target.value)}
                    disabled={isReadOnly || field.fieldKey === 'net_weight'}
                    readOnly={field.fieldKey === 'net_weight'}
                    placeholder={
                      field.fieldKey === 'net_weight'
                        ? 'Auto-calculated (Gross - Tare)'
                        : field.config?.placeholder
                    }
                    className={errors[field.fieldKey] ? 'border-[var(--color-error)] focus-visible:ring-[var(--color-error)]' : ''}
                  />
                )}
                {errors[field.fieldKey] && (
                  <p className="text-xs text-[var(--color-error)] font-medium">{errors[field.fieldKey]}</p>
                )}
              </div>
            ))}
          </div>

          {!isReadOnly && (
            <div className="pt-4 border-t border-[var(--color-border-subtle)] flex justify-end">
              <Button type="submit" variant="gold" size="default">
                Submit Form
              </Button>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
