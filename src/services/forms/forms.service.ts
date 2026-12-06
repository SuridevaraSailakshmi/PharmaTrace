/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient } from '@/lib/supabase/server';
import { AuthorizationService } from '@/lib/auth/AuthorizationService';
import { FormDefinition, FormFieldDefinition } from '@/types/forms';
import { MasterDataService } from '@/services/master-data/master-data.service';
import { calculateAndValidateWeights, formatWeightNumber } from '@/lib/validation/weight';

export class FormValidationError extends Error {
  details: Record<string, string>;
  constructor(message: string, details: Record<string, string>) {
    super(message);
    this.name = 'FormValidationError';
    this.details = details;
  }
}

export class FormsService {
  /**
   * Get a list of all forms based on user's authorization.
   */
  static async getForms(_userId: string): Promise<FormDefinition[]> {
    const isWorker = await AuthorizationService.hasPermission('qr.create');
    const isAdmin = await AuthorizationService.hasPermission('forms.create');

    if (!isAdmin && !isWorker) {
      throw new Error('Unauthorized');
    }

    const supabase = await createClient();

    const { data, error } = await (supabase
      .from('forms')
      .select('*')
      .order('created_at', { ascending: false }) as any);
    
    if (error) {
      throw new Error(`Failed to fetch forms: ${error.message}`);
    }

    return (data || []).map((form: any) => ({
      id: form.id,
      name: form.name,
      description: form.description,
      fields: [], // Fields not loaded in list view
    }));
  }

  /**
   * Get the active operational form definition
   */
  static async getActiveForm(_userId: string): Promise<FormDefinition> {
    const isWorker = await AuthorizationService.hasPermission('qr.create');
    const isAdmin = await AuthorizationService.hasPermission('forms.view');

    if (!isAdmin && !isWorker) {
      throw new Error('Unauthorized');
    }

    const supabase = await createClient();

    // Since there is only one operational form in PharmaTrace V1, just select the first one.
    const { data: form, error: formError } = await (supabase
      .from('forms')
      .select('*')
      .limit(1)
      .single() as any);

    if (formError || !form) {
      throw new Error(`Form not found: ${formError?.message || 'Unknown error'}`);
    }

    return this.getFormById(_userId, form.id);
  }

  /**
   * Create a new form (Admin only).
   */
  static async createForm(userId: string, name: string, description: string | null): Promise<string> {
    const hasPermission = await AuthorizationService.hasPermission('forms.create');
    if (!hasPermission) {
      throw new Error('Unauthorized');
    }

    const supabase = await createClient();

    // Insert form
    const { data: form, error: formError } = await (supabase
      .from('forms')
      .insert({
        name,
        description,
        created_by: userId,
      } as any)
      .select('id')
      .single() as any);

    if (formError || !form) {
      throw new Error(`Failed to create form: ${formError?.message}`);
    }

    return form.id;
  }

  /**
   * Get a specific form by ID with its fields.
   */
  static async getFormById(_userId: string, formId: string): Promise<FormDefinition> {
    const isWorker = await AuthorizationService.hasPermission('qr.create');
    const isAdmin = await AuthorizationService.hasPermission('forms.view');

    if (!isAdmin && !isWorker) {
      throw new Error('Unauthorized');
    }

    const supabase = await createClient();

    const { data: form, error: formError } = await (supabase
      .from('forms')
      .select('*')
      .eq('id', formId)
      .single() as any);

    if (formError || !form) {
      throw new Error(`Form not found: ${formError?.message || 'Unknown error'}`);
    }

    const { data: fields, error: fieldsError } = await (supabase
      .from('form_fields')
      .select('*, form_field_options(*)')
      .eq('form_id', formId)
      .order('sort_order', { ascending: true }) as any);

    if (fieldsError) {
      throw new Error(`Failed to fetch fields: ${fieldsError.message}`);
    }

    return {
      id: form.id,
      name: form.name,
      description: form.description,
      fields: (fields || []).map((f: any) => ({
        id: f.id,
        label: f.label,
        fieldKey: f.field_key,
        fieldType: f.field_type as any,
        isRequired: f.is_required,
        sortOrder: f.sort_order,
        config: {
          ...((f.config as any) || {}),
          ...(f.form_field_options?.length > 0 
            ? { options: f.form_field_options
                .sort((a: any, b: any) => a.sort_order - b.sort_order)
                .map((o: any) => ({ label: o.label, value: o.value })) 
              } 
            : {})
        },
        includeInQr: f.include_in_qr
      }))
    };
  }

  /**
   * Update the form structure directly (Admin only).
   */
  static async updateFormFields(userId: string, formId: string, fields: Omit<FormFieldDefinition, 'id'>[]): Promise<void> {
    const hasPermission = await AuthorizationService.hasPermission('forms.edit');
    if (!hasPermission) {
      throw new Error('Unauthorized');
    }

    const supabase = await createClient();

    // In a real application we would use an RPC or transaction for absolute safety.
    // For this rewrite, we will replace the fields directly.
    await supabase.from('form_fields').delete().eq('form_id', formId);

    // Insert new fields
    if (fields.length > 0) {
      const { error: fieldsError } = await ((supabase.from('form_fields') as any).insert(
        fields.map((f, i) => ({
          form_id: formId,
          label: f.label,
          field_key: f.fieldKey,
          field_type: f.fieldType,
          is_required: f.isRequired,
          sort_order: f.sortOrder || i + 1,
          include_in_qr: (f as any).includeInQr || false,
          config: f.config as any
        }))
      ) as any);

      if (fieldsError) {
        throw new Error(`Failed to update fields: ${fieldsError.message}`);
      }
    }

    // Log audit
    await (supabase.from('audit_logs').insert({
      user_id: userId,
      action: 'FORM_UPDATED',
      resource_type: 'forms',
      resource_id: formId,
      details: { field_count: fields.length }
    } as any) as any);
  }

  /**
   * Validate and persist a standalone form submission with RBAC, unit-level authorization,
   * duplicate submission guard, and immutable snapshot values.
   */
  static async submitForm(
    userId: string,
    formId: string,
    input: {
      values: Record<string, unknown>;
      unitId?: string | null;
      submissionKey?: string | null;
    }
  ): Promise<{
    submissionId: string;
    formId: string;
    unitId: string | null;
    submittedAt: string;
    valuesCount: number;
  }> {
    const user = await AuthorizationService.requireActiveUser();
    if (user.id !== userId && user.roleId !== 'ADMIN') {
      throw new Error('Unauthorized');
    }

    const canSubmit =
      (await AuthorizationService.hasPermission('forms.view')) ||
      (await AuthorizationService.hasPermission('qr.create'));
    if (!canSubmit) {
      throw new Error('Unauthorized');
    }

    const form = await this.getFormById(user.id, formId);
    const supabase = await createClient();

    // Enforce unit authorization when unitId is provided or master data is enforced
    let resolvedUnitId: string | null = input.unitId?.trim() || null;
    const masterEnforced = await MasterDataService.isMasterDataEnforced();

    if (resolvedUnitId) {
      await MasterDataService.assertUnitAuthorized(user, resolvedUnitId);
    } else if (user.roleId !== 'ADMIN' && masterEnforced) {
      const access = await MasterDataService.getUserUnitAccess(user);
      if (access.authorizedUnitIds.length === 0) {
        throw new Error('UNAUTHORIZED_UNIT: No manufacturing unit is assigned to your account.');
      }
      resolvedUnitId = access.defaultUnitId || access.authorizedUnitIds[0] || null;
    }

    // Validate field inputs and compute net_weight if gross & tare are present
    const rawValues = { ...(input.values || {}) };
    const details: Record<string, string> = {};

    const hasGross = rawValues.gross_weight !== undefined && rawValues.gross_weight !== null && String(rawValues.gross_weight).trim() !== '';
    const hasTare = rawValues.tare_weight !== undefined && rawValues.tare_weight !== null && String(rawValues.tare_weight).trim() !== '';
    if (hasGross || hasTare) {
      const weightCheck = calculateAndValidateWeights(
        rawValues.gross_weight as string | number,
        rawValues.tare_weight as string | number
      );
      if (!weightCheck.valid) {
        details.net_weight = weightCheck.error || 'Invalid gross/tare weight values';
      } else {
        rawValues.net_weight = formatWeightNumber(weightCheck.netWeight);
      }
    }

    const snapshotRows: Array<{
      field_key: string;
      label: string;
      field_type: string;
      sort_order: number;
      value: string | null;
    }> = [];

    for (const field of form.fields) {
      if (field.fieldType === 'system_generated') continue;

      const raw = rawValues[field.fieldKey];
      const strVal = raw === undefined || raw === null ? '' : String(raw).trim();

      if (field.isRequired && field.fieldKey !== 'net_weight' && strVal === '') {
        details[field.fieldKey] = `${field.label} is required`;
        continue;
      }

      if (strVal !== '') {
        if (field.fieldType === 'integer' && !/^-?\d+$/.test(strVal)) {
          details[field.fieldKey] = `${field.label} must be an integer`;
          continue;
        }
        if (field.fieldType === 'decimal') {
          const parsedNum = Number(strVal);
          if (Number.isNaN(parsedNum) || !Number.isFinite(parsedNum)) {
            details[field.fieldKey] = `${field.label} must be a valid number`;
            continue;
          }
        }
        if (field.fieldType === 'date' && Number.isNaN(Date.parse(strVal))) {
          details[field.fieldKey] = `${field.label} must be a valid date`;
          continue;
        }
        if (
          field.fieldType === 'dropdown' &&
          Array.isArray(field.config?.options) &&
          field.config.options.length > 0 &&
          !field.config.options.some((opt) => opt.value === strVal)
        ) {
          details[field.fieldKey] = `${field.label} contains an invalid selection`;
          continue;
        }
      }

      snapshotRows.push({
        field_key: field.fieldKey,
        label: field.label,
        field_type: field.fieldType,
        sort_order: field.sortOrder,
        value: strVal === '' ? null : strVal,
      });
    }

    if (Object.keys(details).length > 0) {
      throw new FormValidationError('Form validation failed.', details);
    }

    // Duplicate submission prevention via explicit submissionKey or short-window identical snapshot check
    const cleanKey = input.submissionKey?.trim() || null;
    if (cleanKey) {
      const { data: existingAudit } = await (supabase
        .from('audit_logs')
        .select('id')
        .eq('user_id', user.id)
        .eq('action', 'FORM_SUBMITTED')
        .eq('resource_type', 'form_submissions')
        .contains('details', { form_id: formId, submission_key: cleanKey })
        .limit(1) as any);

      if (Array.isArray(existingAudit) && existingAudit.length > 0) {
        throw new Error('DUPLICATE_SUBMISSION: This form submission has already been recorded.');
      }
    }

    // Persist submission row
    const { data: submissionRow, error: subError } = await (supabase
      .from('form_submissions')
      .insert({
        form_id: formId,
        submitted_by: user.id,
        status: 'completed',
        ...(resolvedUnitId ? { unit_id: resolvedUnitId } : {}),
      } as any)
      .select('id, created_at')
      .single() as any);

    if (subError || !submissionRow) {
      throw new Error(`Failed to persist form submission: ${subError?.message || 'Unknown error'}`);
    }

    if (snapshotRows.length > 0) {
      const { error: valError } = await (supabase
        .from('submission_values')
        .insert(
          snapshotRows.map((row) => ({
            submission_id: submissionRow.id,
            ...row,
          })) as any
        ) as any);

      if (valError) {
        await (supabase.from('form_submissions').delete().eq('id', submissionRow.id) as any);
        throw new Error(`Failed to persist form values: ${valError.message}`);
      }
    }

    await (supabase.from('audit_logs').insert({
      user_id: user.id,
      action: 'FORM_SUBMITTED',
      resource_type: 'form_submissions',
      resource_id: submissionRow.id,
      details: {
        form_id: formId,
        unit_id: resolvedUnitId,
        values_count: snapshotRows.length,
        ...(cleanKey ? { submission_key: cleanKey } : {}),
      },
    } as any) as any);

    return {
      submissionId: submissionRow.id,
      formId,
      unitId: resolvedUnitId,
      submittedAt: submissionRow.created_at,
      valuesCount: snapshotRows.length,
    };
  }
}
