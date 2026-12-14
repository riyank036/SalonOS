export type Role = "organization_owner" | "organization_admin" | "branch_manager" | "receptionist" | "stylist_therapist" | "inventory_manager" | "customer";
export type TenantStatus = "onboarding" | "active" | "suspended";
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      organizations: Table<
        { id: string; legal_name: string | null; display_name: string; status: TenantStatus; default_currency: string; created_by: string; created_at: string; updated_at: string },
        { id?: string; legal_name?: string | null; display_name: string; status?: TenantStatus; default_currency?: string; created_by: string; created_at?: string; updated_at?: string }
      >;
      branches: Table<
        { id: string; organization_id: string; name: string; code: string; time_zone: string; address_line_1: string | null; address_line_2: string | null; city: string | null; state: string | null; postal_code: string | null; phone: string | null; status: string; created_at: string; updated_at: string },
        { id?: string; organization_id: string; name: string; code: string; time_zone: string; address_line_1?: string | null; address_line_2?: string | null; city?: string | null; state?: string | null; postal_code?: string | null; phone?: string | null; status?: string; created_at?: string; updated_at?: string }
      >;
      user_profiles: Table<
        { id: string; auth_user_id: string; display_name: string; status: string; created_at: string; updated_at: string },
        { id?: string; auth_user_id: string; display_name: string; status?: string; created_at?: string; updated_at?: string }
      >;
      organization_memberships: Table<
        { id: string; organization_id: string; user_profile_id: string; role: Role; status: string; created_at: string; updated_at: string },
        { id?: string; organization_id: string; user_profile_id: string; role: Role; status?: string; created_at?: string; updated_at?: string }
      >;
      membership_branches: Table<
        { organization_id: string; membership_id: string; branch_id: string; created_at: string },
        { organization_id: string; membership_id: string; branch_id: string; created_at?: string }
      >;
      role_capabilities: Table<{ role: Role; capability: string }, { role: Role; capability: string }>;
      organization_onboarding: Table<
        { organization_id: string; created_by: string; branch_id: string | null; current_step: number; status: string; created_at: string; updated_at: string },
        { organization_id: string; created_by: string; branch_id?: string | null; current_step?: number; status?: string; created_at?: string; updated_at?: string },
        { current_step?: number; updated_at?: string }
      >;
      branch_business_hours: Table<
        { id: string; organization_id: string; branch_id: string; day_of_week: number; opens_at: string | null; closes_at: string | null; is_closed: boolean; created_at: string; updated_at: string },
        { id?: string; organization_id: string; branch_id: string; day_of_week: number; opens_at: string | null; closes_at: string | null; is_closed?: boolean; created_at?: string; updated_at?: string }
      >;
      service_categories: Table<
        { id: string; organization_id: string; name: string; status: string; created_at: string; updated_at: string },
        { id?: string; organization_id: string; name: string; status?: string; created_at?: string; updated_at?: string }
      >;
      staff_profiles: Table<
        { id: string; organization_id: string; user_profile_id: string | null; display_name: string; job_title: string | null; email: string | null; phone: string | null; status: string; created_by: string; updated_by: string; created_at: string; updated_at: string },
        { id?: string; organization_id: string; user_profile_id?: string | null; display_name: string; job_title?: string | null; email?: string | null; phone?: string | null; status?: string; created_by?: string; updated_by?: string; created_at?: string; updated_at?: string },
        { display_name?: string; status?: string; job_title?: string | null; email?: string | null; phone?: string | null }
      >;
      staff_branch_assignments: Table<
        { organization_id: string; branch_id: string; staff_id: string; active_from: string; active_until: string | null; created_by: string; created_at: string },
        { organization_id: string; branch_id: string; staff_id: string; active_from?: string; active_until?: string | null; created_by?: string; created_at?: string }
      >;
      services: Table<
        { id: string; organization_id: string; category_id: string; name: string; description: string; default_duration_minutes: number; default_price_amount: string; currency: string; buffer_minutes: number; status: string; created_by: string; updated_by: string; created_at: string; updated_at: string },
        { id?: string; organization_id: string; category_id: string; name: string; description?: string; default_duration_minutes: number; default_price_amount: string; currency: string; buffer_minutes?: number; status?: string; created_by?: string; updated_by?: string; created_at?: string; updated_at?: string },
        { category_id?: string; name?: string; description?: string; default_duration_minutes?: number; default_price_amount?: string; buffer_minutes?: number; status?: string }
      >;
      branch_services: Table<
        { organization_id: string; branch_id: string; service_id: string; is_enabled: boolean; price_override_amount: string | null; duration_override_minutes: number | null; created_by: string; updated_by: string; created_at: string; updated_at: string },
        { organization_id: string; branch_id: string; service_id: string; is_enabled?: boolean; price_override_amount?: string | null; duration_override_minutes?: number | null; created_by?: string; updated_by?: string; created_at?: string; updated_at?: string },
        { is_enabled?: boolean; price_override_amount?: string | null; duration_override_minutes?: number | null }
      >;
      staff_service_eligibility: Table<
        { organization_id: string; branch_id: string; staff_id: string; service_id: string; status: string; created_by: string; updated_by: string; created_at: string; updated_at: string },
        { organization_id: string; branch_id: string; staff_id: string; service_id: string; status?: string; created_by?: string; updated_by?: string; created_at?: string; updated_at?: string },
        { status?: string }
      >;
      staff_schedule_rules: Table<
        { id: string; organization_id: string; branch_id: string; staff_id: string; day_of_week: number; is_day_off: boolean; opens_at: string | null; closes_at: string | null; breaks: Json; created_by: string; updated_by: string; created_at: string; updated_at: string },
        { id?: string; organization_id: string; branch_id: string; staff_id: string; day_of_week: number; is_day_off?: boolean; opens_at?: string | null; closes_at?: string | null; breaks?: Json; created_by?: string; updated_by?: string; created_at?: string; updated_at?: string },
        { is_day_off?: boolean; opens_at?: string | null; closes_at?: string | null; breaks?: Json }
      >;
      staff_schedule_exceptions: Table<
        { id: string; organization_id: string; branch_id: string; staff_id: string; exception_type: string; is_all_day: boolean; starts_at: string; ends_at: string; status: string; reason: string; created_by: string; updated_by: string; created_at: string; updated_at: string },
        { id?: string; organization_id: string; branch_id: string; staff_id: string; exception_type: string; is_all_day?: boolean; starts_at: string; ends_at: string; status?: string; reason?: string; created_by?: string; updated_by?: string; created_at?: string; updated_at?: string },
        { status?: string }
      >;
      customers: Table<
        { id: string; organization_id: string; display_name: string; normalized_name: string; phone: string | null; normalized_phone: string | null; email: string | null; normalized_email: string | null; status: string; created_branch_id: string | null; created_by: string; updated_by: string; created_at: string; updated_at: string },
        { id?: string; organization_id: string; display_name: string; phone?: string | null; email?: string | null; status?: string; created_branch_id?: string | null; created_by?: string; updated_by?: string; created_at?: string; updated_at?: string },
        {}
      >;
      customer_branch_profiles: Table<
        { organization_id: string; branch_id: string; customer_id: string; preferred_staff_id: string | null; preferred_contact_channel: string; created_by: string; updated_by: string; created_at: string; updated_at: string },
        { organization_id: string; branch_id: string; customer_id: string; preferred_staff_id?: string | null; preferred_contact_channel?: string; created_by?: string; updated_by?: string; created_at?: string; updated_at?: string },
        { preferred_staff_id?: string | null; preferred_contact_channel?: string }
      >;
      customer_notes: Table<
        { id: string; organization_id: string; branch_id: string | null; customer_id: string; note_type: string; content: string; visibility: string; created_by: string; created_at: string },
        { id?: string; organization_id: string; branch_id?: string | null; customer_id: string; note_type: string; content: string; visibility: string; created_by?: string; created_at?: string },
        {}
      >;
      customer_consents: Table<
        { id: string; organization_id: string; customer_id: string; channel: string; purpose: string; status: string; evidence_reference: string; recorded_at: string; revoked_at: string | null; created_by: string },
        { id?: string; organization_id: string; customer_id: string; channel: string; purpose: string; status: string; evidence_reference?: string; recorded_at?: string; revoked_at?: string | null; created_by?: string },
        {}
      >;
      appointments: Table<
        { id: string; organization_id: string; branch_id: string; customer_id: string; source: string; status: string; scheduled_start_at: string; scheduled_end_at: string; business_date: string; cancellation_reason: string; created_by_membership_id: string; created_by: string; updated_by: string; created_at: string; updated_at: string },
        { id?: string; organization_id: string; branch_id: string; customer_id: string; source?: string; status?: string; scheduled_start_at: string; scheduled_end_at: string; business_date: string; cancellation_reason?: string; created_by_membership_id: string; created_by?: string; updated_by?: string; created_at?: string; updated_at?: string },
        { status?: string; scheduled_start_at?: string; scheduled_end_at?: string; business_date?: string; cancellation_reason?: string; updated_by?: string }
      >;
      appointment_services: Table<
        { id: string; organization_id: string; branch_id: string; appointment_id: string; line_order: number; service_id: string; staff_id: string | null; scheduled_start_at: string; scheduled_end_at: string; duration_minutes_snapshot: number; buffer_minutes_snapshot: number; price_amount_snapshot: string; currency: string; status: string; created_at: string; updated_at: string },
        { id?: string; organization_id: string; branch_id: string; appointment_id: string; line_order: number; service_id: string; staff_id?: string | null; scheduled_start_at: string; scheduled_end_at: string; duration_minutes_snapshot: number; buffer_minutes_snapshot: number; price_amount_snapshot: number | string; currency: string; status?: string; created_at?: string; updated_at?: string },
        { staff_id?: string | null; status?: string; scheduled_start_at?: string; scheduled_end_at?: string }
      >;
      walk_in_queue_entries: Table<
        { id: string; organization_id: string; branch_id: string; appointment_id: string; priority: number; status: string; queued_at: string; idempotency_key: string; request_payload: Json; created_by_membership_id: string; created_at: string; updated_at: string },
        { id?: string; organization_id: string; branch_id: string; appointment_id: string; priority?: number; status: string; queued_at?: string; idempotency_key: string; request_payload: Json; created_by_membership_id: string; created_at?: string; updated_at?: string },
        { priority?: number; status?: string; updated_at?: string }
      >;
      staff_booking_slots: Table<
        { id: string; organization_id: string; branch_id: string; appointment_id: string; appointment_service_id: string; staff_id: string; starts_at: string; ends_at: string; status: string; created_at: string },
        { id?: string; organization_id: string; branch_id: string; appointment_id: string; appointment_service_id: string; staff_id: string; starts_at: string; ends_at: string; status?: string; created_at?: string }
      >;
      appointment_status_events: Table<
        { id: string; organization_id: string; branch_id: string; appointment_id: string; appointment_service_id: string | null; event_type: string; from_status: string | null; to_status: string; reason: string; details: Json; actor_auth_user_id: string; occurred_at: string },
        { id?: string; organization_id: string; branch_id: string; appointment_id: string; appointment_service_id?: string | null; event_type: string; from_status?: string | null; to_status: string; reason?: string; details?: Json; actor_auth_user_id: string; occurred_at?: string }
      >;
      audit_logs: Table<
        { id: string; organization_id: string; branch_id: string | null; actor_auth_user_id: string; event_name: string; entity_type: string; entity_id: string; correlation_id: string; details: Record<string, unknown>; created_at: string },
        { id?: string; organization_id: string; branch_id?: string | null; actor_auth_user_id: string; event_name: string; entity_type: string; entity_id: string; correlation_id?: string; details?: Record<string, unknown>; created_at?: string }
      >;
    };
    Views: Record<string, never>;
    Functions: {
      start_organization_onboarding: { Args: { owner_name: string; organization_name: string }; Returns: { organization_id: string; current_step: number }[] };
      save_initial_branch: { Args: { target_organization: string; branch_name: string; branch_code: string; branch_time_zone: string; address1: string | null; address2: string | null; city_name: string | null; state_name: string | null; postal: string | null; phone_number: string | null }; Returns: string };
      save_onboarding_business_hours: { Args: { target_organization: string; target_branch: string; hours: Record<string, unknown>[] }; Returns: undefined };
      save_onboarding_categories: { Args: { target_organization: string; category_names: string[] }; Returns: number };
      complete_organization_onboarding: { Args: { target_organization: string }; Returns: undefined };
        create_service_with_branch: { Args: { p_organization_id: string; p_branch_id: string; p_category_id: string; p_name: string; p_description: string; p_duration_minutes: number; p_price_amount: number | string; p_currency: string; p_buffer_minutes: number; p_status: string }; Returns: string };
      create_staff_provider_for_branch: { Args: { p_organization_id: string; p_branch_id: string; p_display_name: string }; Returns: string };
      update_branch_service: { Args: { p_organization_id: string; p_branch_id: string; p_service_id: string; p_is_enabled: boolean; p_price_override_amount: number | string | null; p_duration_override_minutes: number | null }; Returns: undefined };
      set_service_staff_eligibility: { Args: { p_organization_id: string; p_branch_id: string; p_service_id: string; p_staff_ids: string[] }; Returns: number };
      create_staff_member_for_branch: { Args: { p_organization_id: string; p_branch_id: string; p_display_name: string; p_job_title: string | null; p_email: string | null; p_phone: string | null }; Returns: string };
      save_staff_branch_assignments: { Args: { p_organization_id: string; p_staff_id: string; p_branch_ids: string[] }; Returns: number };
      save_staff_weekly_schedule: { Args: { p_organization_id: string; p_branch_id: string; p_staff_id: string; p_days: Json }; Returns: number };
      create_staff_schedule_exception: { Args: { p_organization_id: string; p_branch_id: string; p_staff_id: string; p_exception_type: string; p_start_date: string; p_end_date: string; p_is_all_day: boolean; p_start_time: string | null; p_end_time: string | null; p_reason: string }; Returns: string };
      create_customer_for_branch: { Args: { p_organization_id: string; p_branch_id: string; p_display_name: string; p_email: string | null; p_phone: string | null }; Returns: string };
      link_customer_to_branch: { Args: { p_organization_id: string; p_branch_id: string; p_customer_id: string }; Returns: number };
      update_customer_for_branch: { Args: { p_organization_id: string; p_branch_id: string; p_customer_id: string; p_display_name: string; p_email: string | null; p_phone: string | null; p_status: string; p_preferred_contact_channel: string; p_preferred_staff_id: string | null }; Returns: undefined };
      search_customers: { Args: { p_organization_id: string; p_branch_id: string; p_query: string; p_status: string }; Returns: { customer_id: string; display_name: string; phone: string | null; email: string | null; status: string; created_at: string; preferred_staff_id: string | null; preferred_contact_channel: string }[] };
      record_customer_access: { Args: { p_organization_id: string; p_branch_id: string; p_customer_ids: string[]; p_access_type: string }; Returns: undefined };
      create_appointment: { Args: { p_organization_id: string; p_branch_id: string; p_customer_id: string; p_business_date: string; p_start_time: string; p_services: Json }; Returns: string };
      create_walk_in_appointment: { Args: { p_organization_id: string; p_branch_id: string; p_customer_id: string; p_services: Json; p_idempotency_key: string }; Returns: string };
      assign_walk_in_queue_staff: { Args: { p_organization_id: string; p_branch_id: string; p_appointment_id: string; p_services: Json }; Returns: undefined };
      list_eligible_appointment_staff: { Args: { p_organization_id: string; p_branch_id: string; p_business_date: string; p_service_ids: string[] }; Returns: { service_id: string; staff_id: string; staff_name: string }[] };
      get_appointment_customer_names: { Args: { p_organization_id: string; p_branch_id: string; p_business_date: string }; Returns: { appointment_id: string; customer_name: string }[] };
      get_branch_staff_availability: { Args: { p_organization_id: string; p_branch_id: string; p_at: string }; Returns: { on_shift_count: number; available_count: number }[] };
      reschedule_appointment: { Args: { p_organization_id: string; p_branch_id: string; p_appointment_id: string; p_business_date: string; p_start_time: string; p_reason?: string }; Returns: undefined };
      check_in_appointment: { Args: { p_organization_id: string; p_branch_id: string; p_appointment_id: string }; Returns: undefined };
      cancel_appointment: { Args: { p_organization_id: string; p_branch_id: string; p_appointment_id: string; p_reason: string }; Returns: undefined };
      mark_appointment_no_show: { Args: { p_organization_id: string; p_branch_id: string; p_appointment_id: string }; Returns: undefined };
      start_appointment_service: { Args: { p_organization_id: string; p_branch_id: string; p_appointment_id: string; p_appointment_service_id: string }; Returns: undefined };
      complete_appointment_service: { Args: { p_organization_id: string; p_branch_id: string; p_appointment_id: string; p_appointment_service_id: string }; Returns: undefined };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
