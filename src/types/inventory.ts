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
  ticket_code: string; // SSDUP-0001 .. SSDUP-0500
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
