-- Migration: 20261206000000_atomic_idempotency_concurrency.sql
-- Purpose:   Enforce database-level atomic idempotency inside persist_traceability_record
--            using transaction-scoped advisory locks (pg_advisory_xact_lock) so concurrent
--            identical requests converge on one traceability submission, conflicting
--            payloads raise IDEMPOTENCY_CONFLICT, failed transactions leave no pending
--            claims, and losing duplicate requests never consume PRC/SSCC sequences.
-- Safety:    Preserves 8-arg and 20-arg callers via DEFAULT NULL trailing parameters,
--            preserves existing traceability_idempotency rows (both SHA-256 and legacy
--            canonical JSON hashes), and preserves all existing RLS/RBAC constraints.

BEGIN;

-- Drop the prior 20-arg signature cleanly inside this transaction so replacement
-- with 23-arg (all params 9..23 defaulted) avoids PostgREST/PG overload ambiguity.
DROP FUNCTION IF EXISTS public.persist_traceability_record(
    uuid, uuid, uuid, varchar, varchar, jsonb, varchar, jsonb,
    uuid, uuid, uuid, uuid, uuid, varchar, integer, integer,
    numeric, numeric, numeric, varchar
);

CREATE OR REPLACE FUNCTION public.persist_traceability_record(
    p_form_id UUID,
    p_user_id UUID,
    p_sscc_config_id UUID,
    p_extension_digit VARCHAR,
    p_company_prefix VARCHAR,
    p_qr_payload JSONB,
    p_qr_payload_version VARCHAR,
    p_submission_values JSONB,
    p_unit_id UUID DEFAULT NULL,
    p_product_id UUID DEFAULT NULL,
    p_batch_id UUID DEFAULT NULL,
    p_license_id UUID DEFAULT NULL,
    p_wh_format_id UUID DEFAULT NULL,
    p_container_no VARCHAR DEFAULT NULL,
    p_container_sequence INTEGER DEFAULT NULL,
    p_total_containers INTEGER DEFAULT NULL,
    p_gross_weight NUMERIC DEFAULT NULL,
    p_tare_weight NUMERIC DEFAULT NULL,
    p_net_weight NUMERIC DEFAULT NULL,
    p_weight_unit VARCHAR DEFAULT 'Kgs',
    p_idempotency_key VARCHAR DEFAULT NULL,
    p_request_hash VARCHAR DEFAULT NULL,
    p_legacy_request_hash TEXT DEFAULT NULL
) RETURNS UUID AS $$
DECLARE
    v_clean_idem_key VARCHAR;
    v_existing_idem RECORD;
    v_existing_qr_id UUID;

    v_year INTEGER;
    v_prc_val INTEGER;
    v_generated_prc VARCHAR;
    v_sscc_seq BIGINT;
    v_sscc_max BIGINT;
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
    v_container_id UUID;
    v_gross NUMERIC(12, 3);
    v_tare NUMERIC(12, 3);
    v_computed_net NUMERIC(12, 3);
    v_clean_container_no VARCHAR;
    v_value_obj JSONB;
    i INTEGER;
BEGIN
    -- 0. CALLER & UNIT AUTHORIZATION CHECK
    IF auth.uid() IS NOT NULL THEN
        IF public.user_role() IS NULL THEN
            RAISE EXCEPTION 'Unauthorized: inactive or unrecognized user';
        END IF;
        IF auth.uid() != p_user_id AND public.user_role() != 'ADMIN' THEN
            RAISE EXCEPTION 'Unauthorized: caller mismatch';
        END IF;
        IF p_unit_id IS NOT NULL AND NOT public.is_user_authorized_for_unit(p_unit_id) THEN
            RAISE EXCEPTION 'UNAUTHORIZED_UNIT: User is not authorized for selected unit';
        END IF;
    END IF;

    -- 0B. ATOMIC TRANSACTION-SCOPED IDEMPOTENCY CLAIM & HASH VERIFICATION
    -- Runs BEFORE master duplicate-container checks and BEFORE PRC/SSCC sequence allocation
    -- so concurrent duplicate/replay requests wait cleanly for the active transaction,
    -- never consume sequence numbers, and either converge on the committed record or fail
    -- with IDEMPOTENCY_CONFLICT. Rolled-back transactions release the advisory lock
    -- automatically and leave no pending claim row.
    v_clean_idem_key := NULLIF(TRIM(COALESCE(p_idempotency_key, '')), '');

    IF v_clean_idem_key IS NOT NULL THEN
        IF NULLIF(TRIM(COALESCE(p_request_hash, '')), '') IS NULL THEN
            RAISE EXCEPTION 'IDEMPOTENCY_HASH_REQUIRED: Request hash is required when idempotency key is provided';
        END IF;

        IF length(p_request_hash) > 64 THEN
            RAISE EXCEPTION 'IDEMPOTENCY_HASH_INVALID: Request hash exceeds 64 characters';
        END IF;

        -- Single lock per RPC acquired up-front in deterministic step -> deadlock-free.
        PERFORM pg_advisory_xact_lock(
            hashtextextended(p_user_id::TEXT || ':' || v_clean_idem_key, 0)
        );

        SELECT id, request_hash, resulting_qr_record_id, response_payload
        INTO v_existing_idem
        FROM public.traceability_idempotency
        WHERE user_id = p_user_id
          AND idempotency_key = v_clean_idem_key;

        IF FOUND THEN
            IF v_existing_idem.request_hash IS DISTINCT FROM p_request_hash
               AND (
                   p_legacy_request_hash IS NULL
                   OR v_existing_idem.request_hash IS DISTINCT FROM p_legacy_request_hash
               )
            THEN
                RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT: Same key provided with different request payload';
            END IF;

            v_existing_qr_id := COALESCE(
                v_existing_idem.resulting_qr_record_id,
                NULLIF(v_existing_idem.response_payload->>'qrRecordId', '')::UUID
            );

            IF v_existing_qr_id IS NULL THEN
                RAISE EXCEPTION 'IDEMPOTENCY_INVALID_STATE: Existing idempotency record is missing resulting_qr_record_id';
            END IF;

            RETURN v_existing_qr_id;
        END IF;
    END IF;

    -- A. VALIDATE CONTAINER WEIGHTS & MASTER RELATIONSHIPS WHEN SUPPLIED
    IF p_batch_id IS NOT NULL OR p_container_no IS NOT NULL THEN
        v_clean_container_no := NULLIF(TRIM(COALESCE(p_container_no, '')), '');
        IF p_batch_id IS NULL OR v_clean_container_no IS NULL THEN
            RAISE EXCEPTION 'CONTAINER_INVALID_MASTER: batch_id and non-empty container_no are required';
        END IF;

        IF p_product_id IS NULL OR p_unit_id IS NULL OR p_license_id IS NULL OR p_wh_format_id IS NULL THEN
            RAISE EXCEPTION 'CONTAINER_INVALID_MASTER: unit_id, product_id, license_id, and wh_format_id are required';
        END IF;

        IF p_gross_weight IS NULL OR p_tare_weight IS NULL THEN
            RAISE EXCEPTION 'CONTAINER_WEIGHT_REQUIRED: Gross Weight and Tare Weight are required';
        END IF;

        IF p_gross_weight < 0 OR p_tare_weight < 0 THEN
            RAISE EXCEPTION 'CONTAINER_NEGATIVE_WEIGHT: Weights cannot be negative';
        END IF;

        v_gross := ROUND(p_gross_weight::NUMERIC, 3);
        v_tare := ROUND(p_tare_weight::NUMERIC, 3);

        IF v_gross < v_tare THEN
            RAISE EXCEPTION 'CONTAINER_NET_NEGATIVE: Gross Weight cannot be less than Tare Weight';
        END IF;

        v_computed_net := ROUND((v_gross - v_tare)::NUMERIC, 3);
        IF p_net_weight IS NOT NULL AND ROUND(p_net_weight::NUMERIC, 3) != v_computed_net THEN
            RAISE EXCEPTION 'CONTAINER_NET_MISMATCH: Net Weight must equal Gross Weight minus Tare Weight';
        END IF;

        IF NOT EXISTS (SELECT 1 FROM public.units u WHERE u.id = p_unit_id AND u.is_active = true) THEN
            RAISE EXCEPTION 'MASTER_INVALID_UNIT: Selected unit does not exist or is inactive';
        END IF;

        IF NOT EXISTS (SELECT 1 FROM public.products pr WHERE pr.id = p_product_id AND pr.is_active = true) THEN
            RAISE EXCEPTION 'MASTER_INVALID_PRODUCT: Selected product does not exist or is inactive';
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM public.batches b
            WHERE b.id = p_batch_id
              AND b.product_id = p_product_id
              AND b.is_active = true
              AND (b.unit_id IS NULL OR b.unit_id = p_unit_id)
        ) THEN
            RAISE EXCEPTION 'CONTAINER_BATCH_MISMATCH: Selected batch is inactive or does not match product/unit';
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM public.licenses l
            WHERE l.id = p_license_id
              AND l.unit_id = p_unit_id
              AND l.is_active = true
              AND (l.product_id IS NULL OR l.product_id = p_product_id)
        ) THEN
            RAISE EXCEPTION 'MASTER_INVALID_LICENSE: Selected license is inactive or not valid for unit/product';
        END IF;

        IF NOT EXISTS (SELECT 1 FROM public.warehouse_formats wf WHERE wf.id = p_wh_format_id AND wf.is_active = true) THEN
            RAISE EXCEPTION 'MASTER_INVALID_WH_FORMAT: Selected warehouse format does not exist or is inactive';
        END IF;

        -- Fast-fail duplicate container BEFORE allocating PRC/SSCC sequences;
        -- UNIQUE(batch_id, container_no) remains enforced at INSERT time as final concurrent guard.
        IF EXISTS (
            SELECT 1 FROM public.containers c
            WHERE c.batch_id = p_batch_id
              AND c.container_no = v_clean_container_no
        ) THEN
            RAISE EXCEPTION 'Duplicate container: Container "%" already exists for this batch.', v_clean_container_no;
        END IF;
    END IF;

    -- B. ATOMICALLY ALLOCATE PRC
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

    -- C. ATOMICALLY ALLOCATE SSCC
    UPDATE public.sscc_sequences
    SET current_value = current_value + 1
    WHERE configuration_id = p_sscc_config_id
    RETURNING current_value, max_value INTO v_sscc_seq, v_sscc_max;

    IF v_sscc_seq IS NULL THEN
        RAISE EXCEPTION 'SSCC_SEQUENCE_NOT_FOUND: Sequence not initialized for configuration %', p_sscc_config_id;
    END IF;

    IF v_sscc_seq > v_sscc_max THEN
        RAISE EXCEPTION 'SSCC_SEQUENCE_EXHAUSTED: SSCC sequence exhausted for configuration %', p_sscc_config_id;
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

    -- D. INJECT PRC + SSCC INTO QR PAYLOAD
    p_qr_payload := jsonb_set(p_qr_payload, '{prc}', to_jsonb(v_generated_prc));
    p_qr_payload := jsonb_set(p_qr_payload, '{sscc}', to_jsonb(v_generated_sscc));

    -- E. PERSIST FORM SUBMISSION
    INSERT INTO public.form_submissions (
        form_id, submitted_by, status,
        unit_id, product_id, batch_id, license_id, wh_format_id
    ) VALUES (
        p_form_id, p_user_id, 'completed',
        p_unit_id, p_product_id, p_batch_id, p_license_id, p_wh_format_id
    ) RETURNING id INTO v_submission_id;

    -- F. PERSIST IMMUTABLE SUBMISSION VALUES SNAPSHOT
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

    -- G. PERSIST PRODUCT REFERENCE
    INSERT INTO public.product_references (
        code, submission_id
    ) VALUES (
        v_generated_prc, v_submission_id
    ) RETURNING id INTO v_prc_id;

    -- H. PERSIST SSCC RECORD
    INSERT INTO public.sscc_records (
        sscc, submission_id, configuration_id
    ) VALUES (
        v_generated_sscc, v_submission_id, p_sscc_config_id
    ) RETURNING id INTO v_sscc_id;

    -- I. PERSIST QR RECORD
    INSERT INTO public.qr_records (
        submission_id,
        product_reference_id,
        sscc_record_id,
        form_id,
        payload,
        payload_version,
        status,
        created_by,
        unit_id,
        product_id,
        batch_id,
        license_id,
        wh_format_id
    ) VALUES (
        v_submission_id,
        v_prc_id,
        v_sscc_id,
        p_form_id,
        p_qr_payload,
        p_qr_payload_version,
        'GENERATED',
        p_user_id,
        p_unit_id,
        p_product_id,
        p_batch_id,
        p_license_id,
        p_wh_format_id
    ) RETURNING id INTO v_qr_record_id;

    -- J. PERSIST INDIVIDUAL CONTAINER RECORD (ATOMIC WITH UNIQUE CONSTRAINT)
    IF p_batch_id IS NOT NULL AND v_clean_container_no IS NOT NULL THEN
        INSERT INTO public.containers (
            product_id,
            batch_id,
            unit_id,
            container_no,
            container_sequence,
            total_containers,
            gross_weight,
            tare_weight,
            net_weight,
            weight_unit,
            submission_id,
            qr_record_id,
            created_by
        ) VALUES (
            p_product_id,
            p_batch_id,
            p_unit_id,
            v_clean_container_no,
            p_container_sequence,
            p_total_containers,
            v_gross,
            v_tare,
            v_computed_net,
            COALESCE(NULLIF(p_weight_unit, ''), 'Kgs'),
            v_submission_id,
            v_qr_record_id,
            p_user_id
        ) RETURNING id INTO v_container_id;
    END IF;

    -- K. UPDATE SUBMISSION & QR LINKS
    UPDATE public.form_submissions
    SET product_reference_id = v_prc_id,
        sscc_record_id = v_sscc_id,
        qr_record_id = v_qr_record_id,
        container_id = v_container_id
    WHERE id = v_submission_id;

    IF v_container_id IS NOT NULL THEN
        UPDATE public.qr_records
        SET container_id = v_container_id
        WHERE id = v_qr_record_id;
    END IF;

    -- L. AUDIT TRAIL
    INSERT INTO public.audit_logs (
        user_id, action, resource_type, resource_id, details
    ) VALUES (
        p_user_id,
        'QR_GENERATED',
        'qr_records',
        v_qr_record_id::VARCHAR,
        jsonb_build_object(
            'submission_id', v_submission_id,
            'prc', v_generated_prc,
            'sscc', v_generated_sscc,
            'unit_id', p_unit_id,
            'product_id', p_product_id,
            'batch_id', p_batch_id,
            'container_id', v_container_id,
            'container_no', v_clean_container_no
        )
    );

    -- M. ATOMICALLY RECORD COMPLETED IDEMPOTENCY RESULT INSIDE THE SAME TRANSACTION
    IF v_clean_idem_key IS NOT NULL THEN
        INSERT INTO public.traceability_idempotency (
            idempotency_key,
            user_id,
            request_hash,
            resulting_qr_record_id,
            resulting_submission_id,
            response_payload
        ) VALUES (
            v_clean_idem_key,
            p_user_id,
            p_request_hash,
            v_qr_record_id,
            v_submission_id,
            jsonb_build_object(
                'qrRecordId', v_qr_record_id,
                'submissionId', v_submission_id,
                'productReferenceCode', v_generated_prc,
                'sscc', v_generated_sscc,
                'qrPayload', p_qr_payload::TEXT,
                'createdAt', now()
            )
        );
    END IF;

    RETURN v_qr_record_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION public.persist_traceability_record(
    UUID, UUID, UUID, VARCHAR, VARCHAR, JSONB, VARCHAR, JSONB,
    UUID, UUID, UUID, UUID, UUID, VARCHAR, INTEGER, INTEGER,
    NUMERIC, NUMERIC, NUMERIC, VARCHAR,
    VARCHAR, VARCHAR, TEXT
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.persist_traceability_record(
    UUID, UUID, UUID, VARCHAR, VARCHAR, JSONB, VARCHAR, JSONB,
    UUID, UUID, UUID, UUID, UUID, VARCHAR, INTEGER, INTEGER,
    NUMERIC, NUMERIC, NUMERIC, VARCHAR,
    VARCHAR, VARCHAR, TEXT
) TO authenticated, service_role;

COMMIT;
