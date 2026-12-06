/**
 * PharmaTrace — Database entity types
 *
 * Generated/Updated from the authoritative Supabase migrations.
 * These types represent the source of truth for the database schema.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string;
          created_at: string;
          details: Json | null;
          id: string;
          ip_address: string | null;
          resource_id: string;
          resource_type: string;
          user_id: string | null;
        };
        Insert: {
          action: string;
          created_at?: string;
          details?: Json | null;
          id?: string;
          ip_address?: string | null;
          resource_id: string;
          resource_type: string;
          user_id?: string | null;
        };
        Update: {
          action?: string;
          created_at?: string;
          details?: Json | null;
          id?: string;
          ip_address?: string | null;
          resource_id?: string;
          resource_type?: string;
          user_id?: string | null;
        };
      };
      form_field_options: {
        Row: {
          field_id: string;
          id: string;
          label: string;
          sort_order: number;
          value: string;
        };
        Insert: {
          field_id: string;
          id?: string;
          label: string;
          sort_order: number;
          value: string;
        };
        Update: {
          field_id?: string;
          id?: string;
          label?: string;
          sort_order?: number;
          value?: string;
        };
      };
      form_fields: {
        Row: {
          config: Json | null;
          field_key: string;
          field_type: string;
          form_id: string;
          id: string;
          include_in_qr: boolean;
          is_required: boolean;
          label: string;
          sort_order: number;
        };
        Insert: {
          config?: Json | null;
          field_key: string;
          field_type: string;
          form_id: string;
          id?: string;
          include_in_qr?: boolean;
          is_required?: boolean;
          label: string;
          sort_order: number;
        };
        Update: {
          config?: Json | null;
          field_key?: string;
          field_type?: string;
          form_id?: string;
          id?: string;
          include_in_qr?: boolean;
          is_required?: boolean;
          label?: string;
          sort_order?: number;
        };
      };
      form_submissions: {
        Row: {
          created_at: string;
          form_id: string;
          id: string;
          product_reference_id: string | null;
          qr_record_id: string | null;
          sscc_record_id: string | null;
          status: string;
          submitted_by: string;
        };
        Insert: {
          created_at?: string;
          form_id: string;
          id?: string;
          product_reference_id?: string | null;
          qr_record_id?: string | null;
          sscc_record_id?: string | null;
          status?: string;
          submitted_by: string;
        };
        Update: {
          created_at?: string;
          form_id?: string;
          id?: string;
          product_reference_id?: string | null;
          qr_record_id?: string | null;
          sscc_record_id?: string | null;
          status?: string;
          submitted_by?: string;
        };
      };

      forms: {
        Row: {
          created_at: string;
          created_by: string | null;
          description: string | null;
          id: string;
          name: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          name?: string;
          updated_at?: string;
        };
      };
      permissions: {
        Row: {
          description: string | null;
          id: string;
        };
        Insert: {
          description?: string | null;
          id: string;
        };
        Update: {
          description?: string | null;
          id?: string;
        };
      };
      product_references: {
        Row: {
          code: string;
          created_at: string;
          id: string;
          submission_id: string;
        };
        Insert: {
          code: string;
          created_at?: string;
          id?: string;
          submission_id: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          id?: string;
          submission_id?: string;
        };
      };
      qr_records: {
        Row: {
          created_at: string;
          created_by: string;
          form_id: string;
          id: string;
          payload: Json;
          payload_version: string;
          product_reference_id: string;
          sscc_record_id: string;
          status: string;
          submission_id: string;
        };
        Insert: {
          created_at?: string;
          created_by: string;
          form_id: string;
          id?: string;
          payload: Json;
          payload_version: string;
          product_reference_id: string;
          sscc_record_id: string;
          status?: string;
          submission_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          form_id?: string;
          id?: string;
          payload?: Json;
          payload_version?: string;
          product_reference_id?: string;
          sscc_record_id?: string;
          status?: string;
          submission_id?: string;
        };
      };
      role_permissions: {
        Row: {
          permission_id: string;
          role_id: string;
        };
        Insert: {
          permission_id: string;
          role_id: string;
        };
        Update: {
          permission_id?: string;
          role_id?: string;
        };
      };
      roles: {
        Row: {
          description: string | null;
          id: string;
        };
        Insert: {
          description?: string | null;
          id: string;
        };
        Update: {
          description?: string | null;
          id?: string;
        };
      };
      sscc_configurations: {
        Row: {
          created_at: string;
          created_by: string | null;
          extension_digit: string;
          gs1_company_prefix: string;
          id: string;
          is_active: boolean;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          extension_digit?: string;
          gs1_company_prefix: string;
          id?: string;
          is_active?: boolean;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          extension_digit?: string;
          gs1_company_prefix?: string;
          id?: string;
          is_active?: boolean;
        };
      };
      sscc_records: {
        Row: {
          configuration_id: string | null;
          created_at: string;
          id: string;
          sscc: string;
          submission_id: string;
        };
        Insert: {
          configuration_id?: string | null;
          created_at?: string;
          id?: string;
          sscc: string;
          submission_id: string;
        };
        Update: {
          configuration_id?: string | null;
          created_at?: string;
          id?: string;
          sscc?: string;
          submission_id?: string;
        };
      };
      sscc_sequences: {
        Row: {
          configuration_id: string;
          current_value: number;
          max_value: number;
          updated_at: string;
        };
        Insert: {
          configuration_id: string;
          current_value?: number;
          max_value: number;
          updated_at?: string;
        };
        Update: {
          configuration_id?: string;
          current_value?: number;
          max_value?: number;
          updated_at?: string;
        };
      };
      submission_values: {
        Row: {
          field_id: string | null;
          field_key: string;
          field_type: string;
          id: string;
          label: string;
          sort_order: number;
          submission_id: string;
          value: string | null;
        };
        Insert: {
          field_id?: string | null;
          field_key: string;
          field_type: string;
          id?: string;
          label: string;
          sort_order: number;
          submission_id: string;
          value?: string | null;
        };
        Update: {
          field_id?: string | null;
          field_key?: string;
          field_type?: string;
          id?: string;
          label?: string;
          sort_order?: number;
          submission_id?: string;
          value?: string | null;
        };
      };
      system_settings: {
        Row: {
          description: string | null;
          key: string;
          updated_at: string;
          updated_by: string | null;
          value: Json;
        };
        Insert: {
          description?: string | null;
          key: string;
          updated_at?: string;
          updated_by?: string | null;
          value: Json;
        };
        Update: {
          description?: string | null;
          key?: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: Json;
        };
      };
      users: {
        Row: {
          can_switch_units: boolean;
          created_at: string;
          default_unit_id: string | null;
          email: string;
          full_name: string | null;
          id: string;
          is_active: boolean;
          role_id: string | null;
          updated_at: string;
        };
        Insert: {
          can_switch_units?: boolean;
          created_at?: string;
          default_unit_id?: string | null;
          email: string;
          full_name?: string | null;
          id: string;
          is_active?: boolean;
          role_id?: string | null;
          updated_at?: string;
        };
        Update: {
          can_switch_units?: boolean;
          created_at?: string;
          default_unit_id?: string | null;
          email?: string;
          full_name?: string | null;
          id?: string;
          is_active?: boolean;
          role_id?: string | null;
          updated_at?: string;
        };
      };
      units: {
        Row: {
          id: string;
          unit_code: string;
          unit_name: string;
          manufacturer_name: string;
          manufacturer_address: string;
          country_of_origin: string;
          is_active: boolean;
          created_at: string;
          updated_at: string;
          created_by: string | null;
        };
        Insert: {
          id?: string;
          unit_code: string;
          unit_name: string;
          manufacturer_name: string;
          manufacturer_address: string;
          country_of_origin?: string;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
          created_by?: string | null;
        };
        Update: {
          id?: string;
          unit_code?: string;
          unit_name?: string;
          manufacturer_name?: string;
          manufacturer_address?: string;
          country_of_origin?: string;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
          created_by?: string | null;
        };
      };
      products: {
        Row: {
          id: string;
          product_code: string | null;
          product_name: string;
          cas_no: string;
          storage_conditions: string | null;
          default_country_of_origin: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
          created_by: string | null;
        };
        Insert: {
          id?: string;
          product_code?: string | null;
          product_name: string;
          cas_no: string;
          storage_conditions?: string | null;
          default_country_of_origin?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
          created_by?: string | null;
        };
        Update: {
          id?: string;
          product_code?: string | null;
          product_name?: string;
          cas_no?: string;
          storage_conditions?: string | null;
          default_country_of_origin?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
          created_by?: string | null;
        };
      };
      batches: {
        Row: {
          id: string;
          product_id: string;
          unit_id: string | null;
          batch_no: string;
          mfg_date: string;
          retest_expiry_date: string;
          total_containers: number | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
          created_by: string | null;
        };
        Insert: {
          id?: string;
          product_id: string;
          unit_id?: string | null;
          batch_no: string;
          mfg_date: string;
          retest_expiry_date: string;
          total_containers?: number | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
          created_by?: string | null;
        };
        Update: {
          id?: string;
          product_id?: string;
          unit_id?: string | null;
          batch_no?: string;
          mfg_date?: string;
          retest_expiry_date?: string;
          total_containers?: number | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
          created_by?: string | null;
        };
      };
      licenses: {
        Row: {
          id: string;
          license_no: string;
          unit_id: string;
          product_id: string | null;
          description: string | null;
          valid_from: string | null;
          valid_to: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
          created_by: string | null;
        };
        Insert: {
          id?: string;
          license_no: string;
          unit_id: string;
          product_id?: string | null;
          description?: string | null;
          valid_from?: string | null;
          valid_to?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
          created_by?: string | null;
        };
        Update: {
          id?: string;
          license_no?: string;
          unit_id?: string;
          product_id?: string | null;
          description?: string | null;
          valid_from?: string | null;
          valid_to?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
          created_by?: string | null;
        };
      };
      warehouse_formats: {
        Row: {
          id: string;
          format_code: string;
          format_name: string;
          description: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
          created_by: string | null;
        };
        Insert: {
          id?: string;
          format_code: string;
          format_name: string;
          description?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
          created_by?: string | null;
        };
        Update: {
          id?: string;
          format_code?: string;
          format_name?: string;
          description?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
          created_by?: string | null;
        };
      };
      unit_configurations: {
        Row: {
          id: string;
          unit_id: string;
          default_product_id: string | null;
          default_license_id: string | null;
          default_wh_format_id: string | null;
          default_storage: string | null;
          default_country_of_origin: string | null;
          weight_unit: string;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          id?: string;
          unit_id: string;
          default_product_id?: string | null;
          default_license_id?: string | null;
          default_wh_format_id?: string | null;
          default_storage?: string | null;
          default_country_of_origin?: string | null;
          weight_unit?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          id?: string;
          unit_id?: string;
          default_product_id?: string | null;
          default_license_id?: string | null;
          default_wh_format_id?: string | null;
          default_storage?: string | null;
          default_country_of_origin?: string | null;
          weight_unit?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
      };
      user_authorized_units: {
        Row: {
          user_id: string;
          unit_id: string;
          created_at: string;
          assigned_by: string | null;
        };
        Insert: {
          user_id: string;
          unit_id: string;
          created_at?: string;
          assigned_by?: string | null;
        };
        Update: {
          user_id?: string;
          unit_id?: string;
          created_at?: string;
          assigned_by?: string | null;
        };
      };
      containers: {
        Row: {
          id: string;
          product_id: string;
          batch_id: string;
          unit_id: string;
          container_no: string;
          container_sequence: number | null;
          total_containers: number | null;
          gross_weight: number;
          tare_weight: number;
          net_weight: number;
          weight_unit: string;
          submission_id: string | null;
          qr_record_id: string | null;
          created_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          product_id: string;
          batch_id: string;
          unit_id: string;
          container_no: string;
          container_sequence?: number | null;
          total_containers?: number | null;
          gross_weight: number;
          tare_weight: number;
          net_weight: number;
          weight_unit?: string;
          submission_id?: string | null;
          qr_record_id?: string | null;
          created_by: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          product_id?: string;
          batch_id?: string;
          unit_id?: string;
          container_no?: string;
          container_sequence?: number | null;
          total_containers?: number | null;
          gross_weight?: number;
          tare_weight?: number;
          net_weight?: number;
          weight_unit?: string;
          submission_id?: string | null;
          qr_record_id?: string | null;
          created_by?: string;
          created_at?: string;
        };
      };
      traceability_idempotency: {
        Row: {
          idempotency_key: string;
          user_id: string;
          request_hash: string;
          resulting_qr_record_id: string;
          resulting_submission_id: string;
          response_payload: Json;
          created_at: string;
        };
        Insert: {
          idempotency_key: string;
          user_id: string;
          request_hash: string;
          resulting_qr_record_id: string;
          resulting_submission_id: string;
          response_payload: Json;
          created_at?: string;
        };
        Update: {
          idempotency_key?: string;
          user_id?: string;
          request_hash?: string;
          resulting_qr_record_id?: string;
          resulting_submission_id?: string;
          response_payload?: Json;
          created_at?: string;
        };
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      persist_traceability_record: {
        Args: {
          p_form_id: string;
          p_user_id: string;
          p_sscc_config_id: string;
          p_extension_digit: string;
          p_company_prefix: string;
          p_qr_payload: Json;
          p_qr_payload_version: string;
          p_submission_values: Json;
          p_unit_id?: string | null;
          p_product_id?: string | null;
          p_batch_id?: string | null;
          p_license_id?: string | null;
          p_wh_format_id?: string | null;
          p_container_no?: string | null;
          p_container_sequence?: number | null;
          p_total_containers?: number | null;
          p_gross_weight?: number | null;
          p_tare_weight?: number | null;
          p_net_weight?: number | null;
          p_weight_unit?: string;
          p_idempotency_key?: string | null;
          p_request_hash?: string | null;
          p_legacy_request_hash?: string | null;
        };
        Returns: string;
      };
    };
    Enums: {
      [_ in never]: never;
    };
  };
}

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
export type Enums<T extends keyof Database["public"]["Enums"]> = Database["public"]["Enums"][T];
