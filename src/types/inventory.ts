import type { RegistrationChannel } from "@/types/picnic";

export type TicketInventoryStatus =
  | "AVAILABLE"
  | "RESERVED"
  | "SOLD"
  | "CANCELLED";

export type NormalizedPaymentStatus =
  | "PAID"
  | "PENDING"
  | "FAILED"
  | "REFUNDED";

export type TicketSalesChannel =
  | RegistrationChannel
  | "OFFLINE_PREPRINTED";

export interface TicketInventoryRecord {
  id: string;
  event_id: string;
  ticket_seq: number; // 1..500
  ticket_code: string; // Canonical 3-digit string: 001 .. 500
  ticket_number?: string; // 001 .. 500
  legacy_ticket_code?: string | null; // Preserved SSDUP-0001 .. SSDUP-0500 mapping
  inventory_status: TicketInventoryStatus;
  sales_channel: TicketSalesChannel | null;
  registration_id: string | null;
  participant_id: string | null;
  reserved_at: string | null;
  reserved_until: string | null;
  sold_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string;
  qr_token_hash: string;
  qr_key_version: number;
  print_count: number;
  last_printed_at: string | null;
  legacy_serial: number | null;
  created_at: string;
  updated_at: string;
}

export interface TicketLifecycleLogRecord {
  id: string;
  event_id: string;
  ticket_id: string;
  ticket_code: string;
  previous_status: TicketInventoryStatus | "NONE";
  new_status: TicketInventoryStatus;
  actor_type: string;
  actor_id: string | null;
  actor_name: string | null;
  reason: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface TicketReconciliationSummary {
  total_inventory_rows: number;
  available_count: number;
  reserved_count: number;
  sold_count: number;
  cancelled_count: number;
  preserved_participants: number;
  reconciled_above_500: Array<{
    participant_id: string;
    participant_name: string;
    legacy_serial: number;
    assigned_ticket_code: string;
  }>;
  legacy_voided_serials: number[];
  duplicate_codes: string[];
  duplicate_qr_hashes: string[];
  financial_checksum: {
    total_amount_sum: number;
    paid_amount_sum: number;
    due_amount_sum: number;
  };
}

export type AdminScanState =
  | "AVAILABLE"
  | "BOOKED"
  | "PAYMENT_PENDING"
  | "SOLD"
  | "CANCELLED"
  | "REVOKED"
  | "INVALID";

export interface InventoryScanResult {
  found: boolean;
  scan_state: AdminScanState;
  can_sell: boolean;
  message_bn: string;
  ticket_code?: string;
  ticket_seq?: number;
  inventory_status?: TicketInventoryStatus;
  qr_key_version?: number;
  sales_channel?: string | null;
  reserved_at?: string | null;
  reserved_until?: string | null;
  sold_at?: string | null;
  registration_id?: string | null;
  tracking_code?: string | null;
  booking_status?: string | null;
  payment_status?: string | null;
  total_amount?: number | null;
  paid_amount?: number | null;
  due_amount?: number | null;
  participant_name?: string | null;
  participant_phone?: string | null;
}

export interface TicketSlotDetail {
  slot: TicketInventoryRecord & {
    booking_status?: string | null;
    payment_deadline_at?: string | null;
    tracking_code?: string | null;
    participant_name?: string | null;
    participant_phone?: string | null;
    participant_age_label?: string | null;
    food_preference?: string | null;
    building_name_bn?: string | null;
    created_by_name?: string | null;
    payment_status?: string | null;
    total_amount?: number | null;
    paid_amount?: number | null;
    due_amount?: number | null;
  };
  payments: Array<{
    id: string;
    method: string;
    amount: number;
    status: string;
    trx_id: string | null;
    submitted_by_name: string | null;
    verified_by_name: string | null;
    created_at: string;
  }>;
  lifecycle_logs: TicketLifecycleLogRecord[];
}

export type AdminNotificationEventType =
  | "ONLINE_BOOKING_CREATED"
  | "PAPERBOOK_SALE_CREATED"
  | "BOOTH_BOOKING_CREATED"
  | "PAYMENT_SUBMITTED"
  | "PAYMENT_VERIFICATION_PENDING"
  | "PAYMENT_APPROVED"
  | "PAYMENT_REJECTED"
  | "BOOKING_EXPIRED"
  | "TICKET_CANCELLED"
  | "TICKET_REACTIVATED";

export interface AdminNotificationRecord {
  id: string;
  recipient_user_id: string;
  event_type: AdminNotificationEventType;
  title_bn: string;
  message_bn: string;
  related_ticket_code: string | null;
  related_registration_id: string | null;
  related_payment_id: string | null;
  target_url: string;
  event_key: string;
  read_at: string | null;
  created_at: string;
}
