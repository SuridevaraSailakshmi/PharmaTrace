-- Rollback Script for: supabase/migrations/20261205000000_master_data_and_containers.sql
-- Purpose:   Safely revert Master Data, Container Tracking, Operator Unit Assignment,
--            and restore original RPC definitions from 20260929000008 and 20260929000012.
-- Warning:   Executing this script drops all Master Data and Container Tracking tables
--            (units, products, batches, licenses, warehouse_formats, unit_configurations,
--             user_authorized_units, containers). Historical qr_records, form_submissions,
--            submission_values, product_references, and sscc_records are preserved.

BEGIN;

-- 1. Restore original RPCs (from 20260929000012_remove_form_versions.sql & 20260929000008)
DROP FUNCTION IF EXISTS public.admin_update_user_unit(UUID, UUID, BOOLEAN, UUID[], UUID);
DROP FUNCTION IF EXISTS public.get_admin_users(TEXT, VARCHAR, BOOLEAN, INT, INT);
DROP FUNCTION IF EXISTS public.get_qr_detail(UUID, UUID, BOOLEAN);
DROP FUNCTION IF EXISTS public.persist_traceability_record(
    UUID, UUID, UUID, VARCHAR, VARCHAR, JSONB, VARCHAR, JSONB,
    UUID, UUID, UUID, UUID, UUID, VARCHAR, INTEGER, INTEGER, NUMERIC, NUMERIC, NUMERIC, VARCHAR
);

-- Restore 8-argument persist_traceability_record
CREATE OR REPLACE FUNCTION public.persist_traceability_record(
    p_form_id UUID,
    p_user_id UUID,
    p_sscc_config_id UUID,
    p_extension_digit VARCHAR,
    p_company_prefix VARCHAR,
    p_qr_payload JSONB,
    p_qr_payload_version VARCHAR,
    p_submission_values JSONB
) RETURNS UUID AS $$
DECLARE
    v_year INTEGER;
    v_prc_val INTEGER;
    v_generated_prc VARCHAR;
    v_sscc_seq BIGINT;
    v_sscc_body VARCHAR;
    v_sscc_check_sum INTEGER := 0;
    v_sscc_check_digit INTEGER;
    v_sscc_digit INTEGER;
    v_sscc_weight INTEGER;
    v_sscc_serial_len INTEGER;
    v_sscc_serial_str VARCHAR;
    v_generated_sscc VARCHAR;
    v_submission_id UUID;
    v_prc_id UUID;
    v_sscc_id UUID;
    v_qr_record_id UUID;
    v_value_obj JSONB;
    i INTEGER;
BEGIN
    v_year := extract(year from now());

    INSERT INTO public.prc_sequences (year, last_value)
    VALUES (v_year, 1)
    ON CONFLICT (year) DO UPDATE
    SET last_value = public.prc_sequences.last_value + 1
    RETURNING last_value INTO v_prc_val;

    IF v_prc_val > 999999 THEN
        RAISE EXCEPTION 'PRC_SEQUENCE_EXHAUSTED: Annual PRC sequence exhausted for year %', v_year;
    END IF;

    v_generated_prc := 'PRC-' || v_year || '-' || LPAD(v_prc_val::TEXT, 6, '0');

    UPDATE public.sscc_sequences
    SET current_value = current_value + 1
    WHERE configuration_id = p_sscc_config_id
    RETURNING current_value INTO v_sscc_seq;

    IF v_sscc_seq IS NULL THEN
        RAISE EXCEPTION 'SSCC_SEQUENCE_NOT_FOUND: Sequence not initialized for configuration %', p_sscc_config_id;
    END IF;

    v_sscc_serial_len := 16 - length(p_company_prefix);
    v_sscc_serial_str := LPAD(v_sscc_seq::TEXT, v_sscc_serial_len, '0');
    v_sscc_body := p_extension_digit || p_company_prefix || v_sscc_serial_str;

    IF length(v_sscc_body) != 17 THEN
        RAISE EXCEPTION 'SSCC_BUILD_ERROR: SSCC body must be exactly 17 digits';
    END IF;

    FOR i IN 1..17 LOOP
        v_sscc_digit := substring(v_sscc_body from i for 1)::INTEGER;
        IF (17 - i) % 2 = 0 THEN
            v_sscc_weight := 3;
        ELSE
            v_sscc_weight := 1;
        END IF;
        v_sscc_check_sum := v_sscc_check_sum + (v_sscc_digit * v_sscc_weight);
    END LOOP;

    v_sscc_check_digit := (10 - (v_sscc_check_sum % 10)) % 10;
    v_generated_sscc := v_sscc_body || v_sscc_check_digit::TEXT;

    p_qr_payload := jsonb_set(p_qr_payload, '{prc}', to_jsonb(v_generated_prc));
    p_qr_payload := jsonb_set(p_qr_payload, '{sscc}', to_jsonb(v_generated_sscc));

    INSERT INTO public.form_submissions (form_id, submitted_by, status)
    VALUES (p_form_id, p_user_id, 'completed')
    RETURNING id INTO v_submission_id;

    FOR v_value_obj IN SELECT * FROM jsonb_array_elements(p_submission_values)
    LOOP
        INSERT INTO public.submission_values (
            submission_id, field_key, label, field_type, sort_order, value
        ) VALUES (
            v_submission_id,
            v_value_obj->>'field_key',
            v_value_obj->>'label',
            v_value_obj->>'field_type',
            (v_value_obj->>'sort_order')::INTEGER,
            v_value_obj->>'value'
        );
    END LOOP;

    INSERT INTO public.product_references (code, submission_id)
    VALUES (v_generated_prc, v_submission_id)
    RETURNING id INTO v_prc_id;

    INSERT INTO public.sscc_records (sscc, submission_id, configuration_id)
    VALUES (v_generated_sscc, v_submission_id, p_sscc_config_id)
    RETURNING id INTO v_sscc_id;

    INSERT INTO public.qr_records (
        submission_id, product_reference_id, sscc_record_id, form_id,
        payload, payload_version, status, created_by
    ) VALUES (
        v_submission_id, v_prc_id, v_sscc_id, p_form_id,
        p_qr_payload, p_qr_payload_version, 'GENERATED', p_user_id
    ) RETURNING id INTO v_qr_record_id;

    UPDATE public.form_submissions
    SET product_reference_id = v_prc_id,
        sscc_record_id = v_sscc_id,
        qr_record_id = v_qr_record_id
    WHERE id = v_submission_id;

    INSERT INTO public.audit_logs (user_id, action, resource_type, resource_id, details)
    VALUES (
        p_user_id, 'QR_GENERATED', 'qr_records', v_qr_record_id::VARCHAR,
        jsonb_build_object('submission_id', v_submission_id, 'prc', v_generated_prc, 'sscc', v_generated_sscc)
    );

    RETURN v_qr_record_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- Restore original get_qr_detail
CREATE FUNCTION public.get_qr_detail(
    p_qr_id UUID,
    p_user_id UUID,
    p_is_admin BOOLEAN
) RETURNS JSONB AS $$
DECLARE
    v_result JSONB;
BEGIN
    SELECT jsonb_build_object(
        'id', q.id,
        'status', q.status,
        'created_at', q.created_at,
        'created_by', q.created_by,
        'payload', q.payload,
        'payload_version', q.payload_version,
        'product_reference_code', p.code,
        'sscc', s.sscc,
        'form', jsonb_build_object('id', f.id, 'name', f.name),
        'fields', (
            SELECT jsonb_agg(jsonb_build_object(
                'field_key', sv.field_key,
                'label', sv.label,
                'field_type', sv.field_type,
                'sort_order', sv.sort_order,
                'value', sv.value
            ) ORDER BY sv.sort_order ASC)
            FROM public.submission_values sv
            WHERE sv.submission_id = q.submission_id
        )
    ) INTO v_result
    FROM public.qr_records q
    JOIN public.product_references p ON q.product_reference_id = p.id
    JOIN public.sscc_records s ON q.sscc_record_id = s.id
    JOIN public.forms f ON q.form_id = f.id
    WHERE q.id = p_qr_id
      AND (p_is_admin = TRUE OR q.created_by = p_user_id);

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- Restore original get_admin_users
CREATE FUNCTION public.get_admin_users(
    p_search TEXT,
    p_role VARCHAR,
    p_is_active BOOLEAN,
    p_limit INT,
    p_offset INT
) RETURNS TABLE (
    id UUID,
    email VARCHAR,
    full_name VARCHAR,
    role_id VARCHAR,
    is_active BOOLEAN,
    created_at TIMESTAMPTZ,
    total_count BIGINT
) AS $$
BEGIN
    RETURN QUERY
    WITH filtered_users AS (
        SELECT u.id, u.email, u.full_name, u.role_id, u.is_active, u.created_at
        FROM public.users u
        WHERE
            (p_role IS NULL OR u.role_id = p_role)
            AND (p_is_active IS NULL OR u.is_active = p_is_active)
            AND (
                p_search IS NULL OR p_search = '' OR
                u.email ILIKE '%' || p_search || '%' OR
                u.full_name ILIKE '%' || p_search || '%'
            )
    ),
    counted AS (
        SELECT COUNT(*) AS exact_count FROM filtered_users
    )
    SELECT
        fu.id, fu.email, fu.full_name, fu.role_id, fu.is_active, fu.created_at, c.exact_count
    FROM filtered_users fu
    CROSS JOIN counted c
    ORDER BY fu.created_at DESC
    LIMIT p_limit
    OFFSET p_offset;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- 2. Revert form_fields changes (optional / safe)
DELETE FROM public.form_fields WHERE field_key = 'wh_format';
UPDATE public.form_fields
SET config = COALESCE(config, '{}'::jsonb) - 'auto_calculated' - 'read_only'
WHERE field_key = 'net_weight';

-- 3. Remove new columns from existing tables
ALTER TABLE public.qr_records
    DROP COLUMN IF EXISTS container_id,
    DROP COLUMN IF EXISTS wh_format_id,
    DROP COLUMN IF EXISTS license_id,
    DROP COLUMN IF EXISTS batch_id,
    DROP COLUMN IF EXISTS product_id,
    DROP COLUMN IF EXISTS unit_id;

ALTER TABLE public.form_submissions
    DROP COLUMN IF EXISTS container_id,
    DROP COLUMN IF EXISTS wh_format_id,
    DROP COLUMN IF EXISTS license_id,
    DROP COLUMN IF EXISTS batch_id,
    DROP COLUMN IF EXISTS product_id,
    DROP COLUMN IF EXISTS unit_id;

ALTER TABLE public.users
    DROP COLUMN IF EXISTS can_switch_units,
    DROP COLUMN IF EXISTS default_unit_id;

-- 4. Drop new tables in dependency order
DROP TABLE IF EXISTS public.containers;
DROP TABLE IF EXISTS public.user_authorized_units;
DROP TABLE IF EXISTS public.unit_configurations;
DROP TABLE IF EXISTS public.licenses;
DROP TABLE IF EXISTS public.batches;
DROP TABLE IF EXISTS public.warehouse_formats;
DROP TABLE IF EXISTS public.products;
DROP TABLE IF EXISTS public.units;

-- Drop helper function AFTER tables/RLS policies that depend on it
DROP FUNCTION IF EXISTS public.is_user_authorized_for_unit(UUID);

-- 5. Remove newly added permissions
DELETE FROM public.role_permissions WHERE permission_id IN ('master_data.view', 'master_data.manage');
DELETE FROM public.permissions WHERE id IN ('master_data.view', 'master_data.manage');

COMMIT;
