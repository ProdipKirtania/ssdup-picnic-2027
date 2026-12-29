import type {
  FoodPreference,
  RegistrationChannel,
  RegistrationStatus,
  TShirtSize,
} from "@/types/picnic";

export type CheckInType =
  | "GATE_ARRIVAL"
  | "BUS_GOING"
  | "BUS_RETURN"
  | "FOOD_BREAKFAST"
  | "FOOD_LUNCH"
  | "FOOD_SNACKS";

export interface TransportBus {
  id: string;
  event_id: string;
  bus_number: string;
  bus_name_bn: string;
  capacity: number;
  driver_name: string;
  driver_phone: string;
  captain_name: string;
  captain_phone: string;
  pickup_point_bn: string;
  reporting_time_bn: string;
  notes: string;
  is_active: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface BusSeatAllocation {
  id: string;
  event_id: string;
  bus_id: string;
  family_id: string;
  participant_id: string;
  seat_label: string;
  needs_special_assistance: boolean;
  assistance_note: string;
  allocated_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface EventCheckinRecord {
  id: string;
  event_id: string;
  participant_id: string;
  check_type: CheckInType;
  client_op_id: string;
  bus_id: string | null;
  food_preference_snapshot: string;
  operator_user_id: string | null;
  operator_name: string;
  device_timestamp: string;
  synced_at: string;
}

export interface HydratedBusManifestRow {
  allocation_id: string;
  participant_id: string;
  family_id: string;
  tracking_code: string;
  building_name_bn: string;
  ticket_serial: number;
  ticket_code?: string;
  name: string;
  age_category_label_bn: string;
  phone: string;
  seat_label: string;
  needs_special_assistance: boolean;
  assistance_note: string;
  special_needs: string;
  going_checked: boolean;
  return_checked: boolean;
}

export interface HydratedBusSummary extends TransportBus {
  assigned_count: number;
  remaining_seats: number;
  special_assistance_count: number;
  going_count: number;
  return_count: number;
  passengers: HydratedBusManifestRow[];
}

export interface FamilyAllocationSummary {
  family_id: string;
  tracking_code: string;
  building_name_bn: string;
  primary_phone: string;
  registration_status: RegistrationStatus;
  member_count: number;
  assigned_bus_ids: string[];
  assigned_bus_labels: string[];
  has_special_needs: boolean;
  members: Array<{
    participant_id: string;
    name: string;
    ticket_serial: number;
    age_category_label_bn: string;
    special_needs: string;
    bus_id: string | null;
    bus_number: string | null;
    needs_special_assistance: boolean;
    assistance_note: string;
  }>;
}

export interface TransportOverviewData {
  buses: HydratedBusSummary[];
  families: FamilyAllocationSummary[];
}

/**
 * Operational non-financial participant record safe for Volunteer / Offline PWA IndexedDB cache.
 * Zero financial amounts, TrxIDs, or full addresses are included here.
 */
export interface OperationalCheckinParticipant {
  participant_id: string;
  family_id: string;
  tracking_code: string;
  building_name_bn: string;
  ticket_serial: number;
  ticket_code?: string;
  name: string;
  age_category_label_bn: string;
  food_preference: FoodPreference;
  tshirt_size: TShirtSize;
  phone_last4: string;
  special_needs: string;
  channel: RegistrationChannel;
  is_paper_book: boolean;
  qr_token_hash: string | null;
  ticket_status: "ACTIVE" | "REVOKED";
  registration_status: RegistrationStatus;
  bus_id: string | null;
  bus_number: string | null;
  bus_name_bn: string | null;
  needs_special_assistance: boolean;
  checks: Partial<
    Record<
      CheckInType,
      {
        operator_name: string;
        device_timestamp: string;
        synced_at: string;
      }
    >
  >;
}

export interface CheckinBootstrapData {
  participants: OperationalCheckinParticipant[];
  buses: Array<{
    id: string;
    bus_number: string;
    bus_name_bn: string;
    pickup_point_bn: string;
    reporting_time_bn: string;
    capacity: number;
  }>;
  food_summary: {
    breakfast: { total_eligible: number; redeemed: number; remaining: number };
    lunch_amish: { total_eligible: number; redeemed: number; remaining: number };
    lunch_veg: { total_eligible: number; redeemed: number; remaining: number };
    snacks: { total_eligible: number; redeemed: number; remaining: number };
  };
  attendance_summary: {
    total_active_participants: number;
    gate_arrivals: number;
    bus_going: number;
    bus_return: number;
  };
  recent_redemptions: Array<{
    id: string;
    participant_name: string;
    ticket_serial: number;
    check_type: CheckInType;
    operator_name: string;
    device_timestamp: string;
  }>;
  synced_at: string;
}

export interface OfflineSyncOperationInput {
  client_op_id: string;
  participant_id: string;
  check_type: CheckInType;
  bus_id?: string | null;
  device_timestamp: string;
}

export interface OfflineSyncOperationResult {
  client_op_id: string;
  participant_id: string;
  check_type: CheckInType;
  outcome:
    | "SYNCED_NEW"
    | "IDEMPOTENT_REPLAY"
    | "DUPLICATE_CONFLICT"
    | "INVALID_PARTICIPANT";
  message_bn: string;
  existing_operator?: string;
  existing_timestamp?: string;
}

export type AdminReportKey =
  | "families"
  | "participants"
  | "age_breakdown"
  | "food_breakdown"
  | "tshirt_breakdown"
  | "payments"
  | "dues"
  | "collector_ledger"
  | "cash_handovers"
  | "donations"
  | "expenses"
  | "ticket_financials"
  | "online_vs_paperbook"
  | "sponsorships"
  | "consolidated_income"
  | "financial_statement"
  | "bus_manifest"
  | "attendance"
  | "food_distribution"
  | "raffle_winners"
  | "paper_book";

export interface GeneratedReportResult {
  key: AdminReportKey;
  title_bn: string;
  columns: string[];
  rows: Array<Array<string | number>>;
  summary_note_bn?: string;
}
