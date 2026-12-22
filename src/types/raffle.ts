import type { PaymentStatus, RegistrationChannel } from "@/types/picnic";

export type RaffleDrawMode = "SINGLE_STAGE" | "BATCH_CATEGORY" | "TIER_ALL";

export interface RafflePoolConfig {
  include_under_3: boolean;
  include_committee: boolean;
  include_unpaid: boolean;
}

export interface RaffleEligibleParticipant {
  participant_id: string;
  ticket_inventory_id: string | null;
  ticket_code: string;
  ticket_serial: number;
  name: string;
  tracking_code: string;
  age_category_code: string;
  age_category_label_bn: string;
  channel: RegistrationChannel;
  payment_status: PaymentStatus;
  inventory_status: "AVAILABLE" | "RESERVED" | "SOLD" | "CANCELLED";
}

export interface RaffleDrawRecord {
  id: string;
  event_id: string;
  draw_mode: RaffleDrawMode;
  config: RafflePoolConfig;
  pool_hash_sha256: string;
  eligible_count: number;
  status: "LOCKED" | "COMPLETED" | "CANCELLED";
  created_by_name: string;
  created_at: string;
}

export interface RaffleWinnerRecord {
  id: string;
  draw_id: string;
  prize_rank: number;
  prize_title_bn: string;
  participant_id: string;
  ticket_inventory_id: string | null;
  ticket_code: string;
  ticket_serial: number;
  winner_name_bn: string;
  tracking_code: string;
  ticket_type_bn: string;
  status: "ACTIVE" | "REDRAWN_VOID";
  redraw_reason: string;
  drawn_by_name: string;
  drawn_at: string;
}

export interface RaffleOverviewData {
  prize_categories: string[];
  active_draw: RaffleDrawRecord | null;
  eligible_preview: {
    total_eligible: number;
    pool_hash_sha256: string;
    sample: RaffleEligibleParticipant[];
  };
  winners: RaffleWinnerRecord[];
  voided_winners: RaffleWinnerRecord[];
  whatsapp_announcement_text: string;
}
