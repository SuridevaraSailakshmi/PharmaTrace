-- Migration: 20261205000000_master_data_and_containers.sql
-- Purpose:   Master Data management (Units & Manufacturer Addresses, Products, Batches,
--            Licenses, Warehouse Formats, Unit Configurations), Operator Unit Assignment,
--            Individual Container Tracking, and atomic Traceability integration.
-- Safety:    Idempotent / non-destructive on existing tables and historical records.

BEGIN;

-- ═══════════════════════════════════════════════════════════════════════════
-- 1. MASTER DATA TABLES
-- ═══════════════════════════════════════════════════════════════════════════

-- 1A. UNITS (with Unit-wise Manufacturer Name & Address)
CREATE TABLE IF NOT EXISTS public.units (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    unit_code VARCHAR(50) NOT NULL UNIQUE,
    unit_name VARCHAR(255) NOT NULL UNIQUE,
    manufacturer_name VARCHAR(255) NOT NULL,
    manufacturer_address TEXT NOT NULL,
    country_of_origin VARCHAR(100) NOT NULL DEFAULT 'India',
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL
);

-- 1B. PRODUCTS (with CAS Number & Storage Conditions)
CREATE TABLE IF NOT EXISTS public.products (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_code VARCHAR(100) UNIQUE,
    product_name VARCHAR(255) NOT NULL UNIQUE,
    cas_no VARCHAR(100) NOT NULL,
    storage_conditions TEXT,
    default_country_of_origin VARCHAR(100),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL
);

-- 1C. BATCHES (belongs to a Product, optional Unit scope)
CREATE TABLE IF NOT EXISTS public.batches (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
    unit_id UUID REFERENCES public.units(id) ON DELETE RESTRICT,
    batch_no VARCHAR(150) NOT NULL,
    mfg_date DATE NOT NULL,
    retest_expiry_date DATE NOT NULL,
    total_containers INTEGER CHECK (total_containers IS NULL OR total_containers > 0),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    UNIQUE(product_id, batch_no),
    CHECK (retest_expiry_date >= mfg_date)
);

-- 1D. LICENSES (explicit Unit and optional Product association)
CREATE TABLE IF NOT EXISTS public.licenses (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    license_no VARCHAR(150) NOT NULL UNIQUE,
    unit_id UUID NOT NULL REFERENCES public.units(id) ON DELETE RESTRICT,
    product_id UUID REFERENCES public.products(id) ON DELETE RESTRICT,
    description TEXT,
    valid_from DATE,
    valid_to DATE,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    CHECK (valid_to IS NULL OR valid_from IS NULL OR valid_to >= valid_from)
);

-- 1E. WAREHOUSE FORMATS (WH Format / Document Reference Master)
CREATE TABLE IF NOT EXISTS public.warehouse_formats (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    format_code VARCHAR(150) NOT NULL UNIQUE,
    format_name VARCHAR(255) NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL
);

-- 1F. UNIT CONFIGURATIONS (Unit-wise persistent defaults)
CREATE TABLE IF NOT EXISTS public.unit_configurations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    unit_id UUID NOT NULL UNIQUE REFERENCES public.units(id) ON DELETE CASCADE,
    default_product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
    default_license_id UUID REFERENCES public.licenses(id) ON DELETE SET NULL,
    default_wh_format_id UUID REFERENCES public.warehouse_formats(id) ON DELETE SET NULL,
    default_storage TEXT,
    default_country_of_origin VARCHAR(100),
    weight_unit VARCHAR(20) NOT NULL DEFAULT 'Kgs',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL
);

-- ═══════════════════════════════════════════════════════════════════════════
-- 2. OPERATOR UNIT ASSIGNMENT
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS default_unit_id UUID REFERENCES public.units(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS can_switch_units BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.user_authorized_units (
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    unit_id UUID NOT NULL REFERENCES public.units(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    assigned_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    PRIMARY KEY (user_id, unit_id)
);

-- ═══════════════════════════════════════════════════════════════════════════
-- 3. INDIVIDUAL CONTAINER TRACKING & TRACEABILITY LINKS
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.containers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
    batch_id UUID NOT NULL REFERENCES public.batches(id) ON DELETE RESTRICT,
    unit_id UUID NOT NULL REFERENCES public.units(id) ON DELETE RESTRICT,
    container_no VARCHAR(50) NOT NULL,
    container_sequence INTEGER CHECK (container_sequence IS NULL OR container_sequence > 0),
    total_containers INTEGER CHECK (total_containers IS NULL OR total_containers > 0),
    gross_weight NUMERIC(12, 3) NOT NULL CHECK (gross_weight >= 0),
    tare_weight NUMERIC(12, 3) NOT NULL CHECK (tare_weight >= 0),
    net_weight NUMERIC(12, 3) NOT NULL CHECK (net_weight >= 0),
    weight_unit VARCHAR(20) NOT NULL DEFAULT 'Kgs',
    submission_id UUID UNIQUE REFERENCES public.form_submissions(id) ON DELETE RESTRICT,
    qr_record_id UUID UNIQUE REFERENCES public.qr_records(id) ON DELETE RESTRICT,
    created_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (batch_id, container_no),
    CHECK (gross_weight >= tare_weight),
    CHECK (net_weight = ROUND((gross_weight - tare_weight)::NUMERIC, 3))
);

ALTER TABLE public.form_submissions
    ADD COLUMN IF NOT EXISTS unit_id UUID REFERENCES public.units(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS product_id UUID REFERENCES public.products(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS batch_id UUID REFERENCES public.batches(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS license_id UUID REFERENCES public.licenses(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS wh_format_id UUID REFERENCES public.warehouse_formats(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS container_id UUID REFERENCES public.containers(id) ON DELETE RESTRICT;

ALTER TABLE public.qr_records
    ADD COLUMN IF NOT EXISTS unit_id UUID REFERENCES public.units(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS product_id UUID REFERENCES public.products(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS batch_id UUID REFERENCES public.batches(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS license_id UUID REFERENCES public.licenses(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS wh_format_id UUID REFERENCES public.warehouse_formats(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS container_id UUID REFERENCES public.containers(id) ON DELETE RESTRICT;

-- ═══════════════════════════════════════════════════════════════════════════
-- 4. INDEXES & TRIGGERS
-- ═══════════════════════════════════════════════════════════════════════════

CREATE INDEX IF NOT EXISTS idx_units_is_active ON public.units(is_active);
CREATE INDEX IF NOT EXISTS idx_products_is_active ON public.products(is_active);
CREATE INDEX IF NOT EXISTS idx_batches_product_id ON public.batches(product_id);
CREATE INDEX IF NOT EXISTS idx_batches_unit_id ON public.batches(unit_id);
CREATE INDEX IF NOT EXISTS idx_batches_is_active ON public.batches(is_active);
CREATE INDEX IF NOT EXISTS idx_licenses_unit_product ON public.licenses(unit_id, product_id);
CREATE INDEX IF NOT EXISTS idx_licenses_is_active ON public.licenses(is_active);
CREATE INDEX IF NOT EXISTS idx_warehouse_formats_is_active ON public.warehouse_formats(is_active);
CREATE INDEX IF NOT EXISTS idx_users_default_unit ON public.users(default_unit_id);
CREATE INDEX IF NOT EXISTS idx_containers_batch_id ON public.containers(batch_id);
CREATE INDEX IF NOT EXISTS idx_containers_product_id ON public.containers(product_id);
CREATE INDEX IF NOT EXISTS idx_containers_unit_id ON public.containers(unit_id);
CREATE INDEX IF NOT EXISTS idx_qr_records_container_id ON public.qr_records(container_id);
CREATE INDEX IF NOT EXISTS idx_qr_records_batch_id ON public.qr_records(batch_id);

DROP TRIGGER IF EXISTS update_units_updated_at ON public.units;
CREATE TRIGGER update_units_updated_at BEFORE UPDATE ON public.units FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

DROP TRIGGER IF EXISTS update_products_updated_at ON public.products;
CREATE TRIGGER update_products_updated_at BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

DROP TRIGGER IF EXISTS update_batches_updated_at ON public.batches;
CREATE TRIGGER update_batches_updated_at BEFORE UPDATE ON public.batches FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

DROP TRIGGER IF EXISTS update_licenses_updated_at ON public.licenses;
CREATE TRIGGER update_licenses_updated_at BEFORE UPDATE ON public.licenses FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

DROP TRIGGER IF EXISTS update_warehouse_formats_updated_at ON public.warehouse_formats;
CREATE TRIGGER update_warehouse_formats_updated_at BEFORE UPDATE ON public.warehouse_formats FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

DROP TRIGGER IF EXISTS update_unit_configurations_updated_at ON public.unit_configurations;
CREATE TRIGGER update_unit_configurations_updated_at BEFORE UPDATE ON public.unit_configurations FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

-- ═══════════════════════════════════════════════════════════════════════════
-- 5. RBAC PERMISSIONS
-- ═══════════════════════════════════════════════════════════════════════════

INSERT INTO public.permissions (id, description) VALUES
    ('master_data.view', 'View master data configurations'),
    ('master_data.manage', 'Create and manage master data records')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id) VALUES
    ('ADMIN', 'master_data.view'),
    ('ADMIN', 'master_data.manage'),
    ('WORKER', 'master_data.view')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- ═══════════════════════════════════════════════════════════════════════════
-- 6. ROW LEVEL SECURITY POLICIES
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE public.units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.licenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warehouse_formats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.unit_configurations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_authorized_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.containers ENABLE ROW LEVEL SECURITY;

-- Helper: check whether current auth.uid() is authorized for a given unit_id
CREATE OR REPLACE FUNCTION public.is_user_authorized_for_unit(p_unit_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
    IF public.user_role() = 'ADMIN' THEN
        RETURN TRUE;
    END IF;

    RETURN EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.id = auth.uid()
          AND u.is_active = true
          AND u.default_unit_id = p_unit_id
    ) OR EXISTS (
        SELECT 1 FROM public.users u
        JOIN public.user_authorized_units uau ON uau.user_id = u.id
        WHERE u.id = auth.uid()
          AND u.is_active = true
          AND u.can_switch_units = true
          AND uau.unit_id = p_unit_id
    );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp;

-- Units: Admins manage all; Workers only see units they are authorized for
DROP POLICY IF EXISTS "Allow all access to units for ADMIN" ON public.units;
CREATE POLICY "Allow all access to units for ADMIN"
    ON public.units FOR ALL TO authenticated
    USING (public.user_role() = 'ADMIN')
    WITH CHECK (public.user_role() = 'ADMIN');

DROP POLICY IF EXISTS "Allow read authorized units for authenticated users" ON public.units;
CREATE POLICY "Allow read authorized units for authenticated users"
    ON public.units FOR SELECT TO authenticated
    USING (is_active = true AND public.is_user_authorized_for_unit(id));

-- Products: Admins manage all; Authenticated active users read active products
DROP POLICY IF EXISTS "Allow all access to products for ADMIN" ON public.products;
CREATE POLICY "Allow all access to products for ADMIN"
    ON public.products FOR ALL TO authenticated
    USING (public.user_role() = 'ADMIN')
    WITH CHECK (public.user_role() = 'ADMIN');

DROP POLICY IF EXISTS "Allow read active products for authenticated users" ON public.products;
CREATE POLICY "Allow read active products for authenticated users"
    ON public.products FOR SELECT TO authenticated
    USING (is_active = true OR public.user_role() = 'ADMIN');

-- Batches: Admins manage all; Authenticated users read active batches (scoped by unit if unit_id is set)
DROP POLICY IF EXISTS "Allow all access to batches for ADMIN" ON public.batches;
CREATE POLICY "Allow all access to batches for ADMIN"
    ON public.batches FOR ALL TO authenticated
    USING (public.user_role() = 'ADMIN')
    WITH CHECK (public.user_role() = 'ADMIN');

DROP POLICY IF EXISTS "Allow read active batches for authenticated users" ON public.batches;
CREATE POLICY "Allow read active batches for authenticated users"
    ON public.batches FOR SELECT TO authenticated
    USING (
        public.user_role() = 'ADMIN'
        OR (is_active = true AND (unit_id IS NULL OR public.is_user_authorized_for_unit(unit_id)))
    );

-- Licenses: Admins manage all; Authenticated users read active licenses for their authorized units
DROP POLICY IF EXISTS "Allow all access to licenses for ADMIN" ON public.licenses;
CREATE POLICY "Allow all access to licenses for ADMIN"
    ON public.licenses FOR ALL TO authenticated
    USING (public.user_role() = 'ADMIN')
    WITH CHECK (public.user_role() = 'ADMIN');

DROP POLICY IF EXISTS "Allow read active licenses for authenticated users" ON public.licenses;
CREATE POLICY "Allow read active licenses for authenticated users"
    ON public.licenses FOR SELECT TO authenticated
    USING (
        public.user_role() = 'ADMIN'
        OR (is_active = true AND public.is_user_authorized_for_unit(unit_id))
    );

-- Warehouse Formats: Admins manage all; Authenticated users read active formats
DROP POLICY IF EXISTS "Allow all access to warehouse_formats for ADMIN" ON public.warehouse_formats;
CREATE POLICY "Allow all access to warehouse_formats for ADMIN"
    ON public.warehouse_formats FOR ALL TO authenticated
    USING (public.user_role() = 'ADMIN')
    WITH CHECK (public.user_role() = 'ADMIN');

DROP POLICY IF EXISTS "Allow read active warehouse_formats for authenticated users" ON public.warehouse_formats;
CREATE POLICY "Allow read active warehouse_formats for authenticated users"
    ON public.warehouse_formats FOR SELECT TO authenticated
    USING (is_active = true OR public.user_role() = 'ADMIN');

-- Unit Configurations: Admins manage all; Authenticated users read configs for authorized units
DROP POLICY IF EXISTS "Allow all access to unit_configurations for ADMIN" ON public.unit_configurations;
CREATE POLICY "Allow all access to unit_configurations for ADMIN"
    ON public.unit_configurations FOR ALL TO authenticated
    USING (public.user_role() = 'ADMIN')
    WITH CHECK (public.user_role() = 'ADMIN');

DROP POLICY IF EXISTS "Allow read authorized unit_configurations for authenticated users" ON public.unit_configurations;
CREATE POLICY "Allow read authorized unit_configurations for authenticated users"
    ON public.unit_configurations FOR SELECT TO authenticated
    USING (public.is_user_authorized_for_unit(unit_id));

-- User Authorized Units: Admins manage all; Users read own rows
DROP POLICY IF EXISTS "Allow all access to user_authorized_units for ADMIN" ON public.user_authorized_units;
CREATE POLICY "Allow all access to user_authorized_units for ADMIN"
    ON public.user_authorized_units FOR ALL TO authenticated
    USING (public.user_role() = 'ADMIN')
    WITH CHECK (public.user_role() = 'ADMIN');

DROP POLICY IF EXISTS "Allow read own user_authorized_units" ON public.user_authorized_units;
CREATE POLICY "Allow read own user_authorized_units"
    ON public.user_authorized_units FOR SELECT TO authenticated
    USING (user_id = auth.uid());

-- Containers: Admins see all; Workers see containers in authorized units or created by self
-- Note: Inserts happen atomically inside SECURITY DEFINER persist_traceability_record
DROP POLICY IF EXISTS "Allow all access to containers for ADMIN" ON public.containers;
CREATE POLICY "Allow all access to containers for ADMIN"
    ON public.containers FOR ALL TO authenticated
    USING (public.user_role() = 'ADMIN')
    WITH CHECK (public.user_role() = 'ADMIN');

DROP POLICY IF EXISTS "Allow read authorized containers for authenticated users" ON public.containers;
CREATE POLICY "Allow read authorized containers for authenticated users"
    ON public.containers FOR SELECT TO authenticated
    USING (public.is_user_authorized_for_unit(unit_id));

-- ═══════════════════════════════════════════════════════════════════════════
-- 7. FORM FIELDS ALIGNMENT (16 -> Decimal weights + WH Format field)
-- ═══════════════════════════════════════════════════════════════════════════

DO $$
DECLARE
    v_form_id UUID;
BEGIN
    SELECT id INTO v_form_id FROM public.forms WHERE name = 'PharmaTrace Standard Form' LIMIT 1;
    IF v_form_id IS NULL THEN
        SELECT id INTO v_form_id FROM public.forms ORDER BY created_at ASC LIMIT 1;
    END IF;
    IF v_form_id IS NOT NULL THEN
        -- Fix integer -> decimal for weight fields and mark net_weight auto-calculated
        UPDATE public.form_fields
        SET field_type = 'decimal'
        WHERE form_id = v_form_id
          AND field_key IN ('gross_weight', 'tare_weight', 'net_weight');

        UPDATE public.form_fields
        SET config = COALESCE(config, '{}'::jsonb) || '{"auto_calculated": true, "read_only": true}'::jsonb
        WHERE form_id = v_form_id
          AND field_key = 'net_weight';

        -- Add WH Format field if not present
        INSERT INTO public.form_fields (
            form_id, label, field_key, field_type, is_required, sort_order, include_in_qr, config
        )
        VALUES (
            v_form_id,
            'WH Format',
            'wh_format',
            'dropdown',
            false,
            12,
            true,
            '{"master_source": "warehouse_formats"}'::jsonb
        )
        ON CONFLICT (form_id, field_key) DO NOTHING;
    END IF;
END $$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 8. UPDATED RPCS (ATOMIC TRACEABILITY + CONTAINER + ADMIN USER UNIT)
-- ═══════════════════════════════════════════════════════════════════════════

-- Drop existing 8-arg signature cleanly before creating extended signature with defaults
DROP FUNCTION IF EXISTS public.persist_traceability_record(uuid, uuid, uuid, varchar, varchar, jsonb, varchar, jsonb);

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
    p_weight_unit VARCHAR DEFAULT 'Kgs'
) RETURNS UUID AS $$
DECLARE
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

        -- Verify active unit, product, batch, license, and warehouse format relationships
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

    RETURN v_qr_record_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- Update get_qr_detail to include linked container / master info (preserving all existing fields)
DROP FUNCTION IF EXISTS public.get_qr_detail(uuid, uuid, boolean);

CREATE FUNCTION public.get_qr_detail(
    p_qr_id UUID,
    p_user_id UUID,
    p_is_admin BOOLEAN
) RETURNS JSONB AS $$
DECLARE
    v_result JSONB;
BEGIN
    IF auth.uid() IS NOT NULL THEN
        IF public.user_role() IS NULL THEN
            RAISE EXCEPTION 'Unauthorized: inactive or unrecognized user';
        END IF;
        IF auth.uid() != p_user_id AND public.user_role() != 'ADMIN' THEN
            RAISE EXCEPTION 'Unauthorized';
        END IF;
        IF p_is_admin = TRUE AND public.user_role() != 'ADMIN' THEN
            RAISE EXCEPTION 'Unauthorized';
        END IF;
    END IF;

    SELECT jsonb_build_object(
        'id', q.id,
        'status', q.status,
        'created_at', q.created_at,
        'created_by', q.created_by,
        'payload', q.payload,
        'payload_version', q.payload_version,
        'product_reference_code', p.code,
        'sscc', s.sscc,
        'form', jsonb_build_object(
            'id', f.id,
            'name', f.name
        ),
        'container', CASE WHEN c.id IS NOT NULL THEN jsonb_build_object(
            'id', c.id,
            'container_no', c.container_no,
            'gross_weight', c.gross_weight,
            'tare_weight', c.tare_weight,
            'net_weight', c.net_weight,
            'weight_unit', c.weight_unit
        ) ELSE NULL END,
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
    LEFT JOIN public.containers c ON q.container_id = c.id
    WHERE q.id = p_qr_id
      AND (p_is_admin = TRUE OR q.created_by = p_user_id);

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- Update get_admin_users to include unit assignment metadata
DROP FUNCTION IF EXISTS public.get_admin_users(text, varchar, boolean, int, int);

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
    default_unit_id UUID,
    default_unit_name VARCHAR,
    can_switch_units BOOLEAN,
    total_count BIGINT
) AS $$
BEGIN
    IF auth.uid() IS NOT NULL AND public.user_role() != 'ADMIN' THEN
        RAISE EXCEPTION 'Unauthorized: Admin access required';
    END IF;

    RETURN QUERY
    WITH filtered_users AS (
        SELECT
            u.id,
            u.email,
            u.full_name,
            u.role_id,
            u.is_active,
            u.created_at,
            u.default_unit_id,
            un.unit_name AS default_unit_name,
            u.can_switch_units
        FROM public.users u
        LEFT JOIN public.units un ON un.id = u.default_unit_id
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
        fu.id,
        fu.email,
        fu.full_name,
        fu.role_id,
        fu.is_active,
        fu.created_at,
        fu.default_unit_id,
        fu.default_unit_name,
        fu.can_switch_units,
        c.exact_count
    FROM filtered_users fu
    CROSS JOIN counted c
    ORDER BY fu.created_at DESC
    LIMIT p_limit
    OFFSET p_offset;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- RPC to assign operator unit & unit switching permissions with audit log
CREATE OR REPLACE FUNCTION public.admin_update_user_unit(
    p_target_user_id UUID,
    p_default_unit_id UUID,
    p_can_switch_units BOOLEAN,
    p_authorized_unit_ids UUID[],
    p_admin_id UUID
) RETURNS VOID AS $$
DECLARE
    v_uid UUID;
BEGIN
    IF auth.uid() IS NOT NULL AND public.user_role() != 'ADMIN' THEN
        RAISE EXCEPTION 'Unauthorized: Admin access required';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_target_user_id) THEN
        RAISE EXCEPTION 'User not found';
    END IF;

    IF p_default_unit_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.units WHERE id = p_default_unit_id) THEN
        RAISE EXCEPTION 'Unit not found';
    END IF;

    UPDATE public.users
    SET default_unit_id = p_default_unit_id,
        can_switch_units = COALESCE(p_can_switch_units, false),
        updated_at = now()
    WHERE id = p_target_user_id;

    DELETE FROM public.user_authorized_units WHERE user_id = p_target_user_id;

    IF p_default_unit_id IS NOT NULL THEN
        INSERT INTO public.user_authorized_units (user_id, unit_id, assigned_by)
        VALUES (p_target_user_id, p_default_unit_id, p_admin_id)
        ON CONFLICT (user_id, unit_id) DO NOTHING;
    END IF;

    IF COALESCE(p_can_switch_units, false) = true AND p_authorized_unit_ids IS NOT NULL THEN
        FOREACH v_uid IN ARRAY p_authorized_unit_ids
        LOOP
            INSERT INTO public.user_authorized_units (user_id, unit_id, assigned_by)
            VALUES (p_target_user_id, v_uid, p_admin_id)
            ON CONFLICT (user_id, unit_id) DO NOTHING;
        END LOOP;
    END IF;

    INSERT INTO public.audit_logs (user_id, action, resource_type, resource_id, details)
    VALUES (
        p_admin_id,
        'USER_UNIT_UPDATED',
        'users',
        p_target_user_id::VARCHAR,
        jsonb_build_object(
            'default_unit_id', p_default_unit_id,
            'can_switch_units', COALESCE(p_can_switch_units, false),
            'authorized_unit_ids', COALESCE(to_jsonb(p_authorized_unit_ids), '[]'::jsonb)
        )
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- Restrict RPC execute privileges (disallow anon / public execution)
REVOKE ALL ON FUNCTION public.is_user_authorized_for_unit(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_user_authorized_for_unit(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.persist_traceability_record(UUID, UUID, UUID, VARCHAR, VARCHAR, JSONB, VARCHAR, JSONB, UUID, UUID, UUID, UUID, UUID, VARCHAR, INTEGER, INTEGER, NUMERIC, NUMERIC, NUMERIC, VARCHAR) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.persist_traceability_record(UUID, UUID, UUID, VARCHAR, VARCHAR, JSONB, VARCHAR, JSONB, UUID, UUID, UUID, UUID, UUID, VARCHAR, INTEGER, INTEGER, NUMERIC, NUMERIC, NUMERIC, VARCHAR) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_qr_detail(UUID, UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_qr_detail(UUID, UUID, BOOLEAN) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_admin_users(TEXT, VARCHAR, BOOLEAN, INT, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_users(TEXT, VARCHAR, BOOLEAN, INT, INT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_update_user_unit(UUID, UUID, BOOLEAN, UUID[], UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_user_unit(UUID, UUID, BOOLEAN, UUID[], UUID) TO authenticated, service_role;

COMMIT;
