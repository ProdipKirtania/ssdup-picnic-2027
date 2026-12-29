import type {
  FoodPreference,
  ParticipantPhotoStatus,
  PaymentStatus,
  RegistrationChannel,
  RegistrationStatus,
  TShirtSize,
} from "@/types/picnic";

export interface PrintableTicketData {
  participant_id: string;
  registration_id: string;
  tracking_code: string;
  ticket_serial: number;
  ticket_code?: string;
  ticket_inventory_status?: "AVAILABLE" | "RESERVED" | "SOLD" | "CANCELLED";
  channel: RegistrationChannel;
  is_paper_book: boolean;
  is_blank_template: boolean;
  registration_status: RegistrationStatus;
  payment_status: PaymentStatus;
  due_amount: number;
  name: string;
  phone: string;
  address: string;
  age_category_label_bn: string;
  fee_snapshot: number;
  food_preference: FoodPreference;
  tshirt_size: TShirtSize;
  special_needs: string;
  remarks: string;
  qr_token: string | null; // Strictly null for OFFLINE_BOOK (501-1000) & blank paper book prints
  ticket_status: "ACTIVE" | "REVOKED";
}

export interface PrintBatchRecord {
  id: string;
  batch_type: "DIGITAL_BULK" | "PAPER_BOOK_BLANK" | "QR_STICKER_SHEET";
  serial_start: number | null;
  serial_end: number | null;
  filter_channel: string | null;
  filter_payment_status: string | null;
  ticket_count: number;
  printed_by_name: string;
  notes: string;
  created_at: string;
}

export interface QrStickerItem {
  ticket_seq: number;
  ticket_code: string;
  inventory_status: "AVAILABLE" | "RESERVED" | "SOLD" | "CANCELLED";
  sales_channel: RegistrationChannel | null;
  participant_name: string | null;
  tracking_code: string | null;
  qr_token: string;
  qr_key_version: number;
  print_count: number;
  last_printed_at: string | null;
}

export interface TicketReprintRecord {
  id: string;
  participant_id: string;
  participant_name: string;
  ticket_serial: number;
  reason: string;
  reprinted_by_name: string;
  created_at: string;
}

export type CanonicalTicketQrState =
  | "AVAILABLE"
  | "BOOKED"
  | "PAYMENT_PENDING"
  | "SOLD"
  | "CANCELLED"
  | "EXPIRED"
  | "INVALID";

export interface QrVerificationResult {
  valid: boolean;
  status:
    | "ACTIVE"
    | "AVAILABLE"
    | "BOOKED"
    | "PAYMENT_PENDING"
    | "CANCELLED"
    | "EXPIRED"
    | "REVOKED"
    | "INVALID";
  canonical_state?: CanonicalTicketQrState;
  ticket_code?: string;
  ticket_serial?: number;
  booking_status?: string | null;
  payment_deadline_at?: string | null;
  can_book?: boolean;
  message_bn: string;
  participant?: {
    participant_id: string;
    name: string;
    ticket_serial: number;
    ticket_code?: string;
    ticket_inventory_status?: "AVAILABLE" | "RESERVED" | "SOLD" | "CANCELLED";
    tracking_code: string;
    channel: RegistrationChannel;
    age_category_label_bn: string;
    food_preference: FoodPreference;
    tshirt_size: TShirtSize;
    registration_status: RegistrationStatus;
    payment_status?: PaymentStatus;
  };
}

export interface PublicDigitalTicketData {
  status:
    | "ACTIVE"
    | "AVAILABLE"
    | "BOOKED"
    | "PAYMENT_PENDING"
    | "CANCELLED"
    | "EXPIRED"
    | "REVOKED"
    | "INVALID";
  canonical_state?: CanonicalTicketQrState;
  can_book?: boolean;
  requires_owner_verification?: boolean;
  message_bn?: string;
  participant_id?: string;
  public_ticket_id?: string;
  ticket_serial?: number;
  tracking_code?: string;
  name?: string;
  age_category_label_bn?: string;
  fee_snapshot?: number;
  food_preference?: FoodPreference;
  tshirt_size?: TShirtSize;
  channel?: RegistrationChannel;
  canonical_channel?: string;
  booking_status?: string;
  payment_deadline_at?: string | null;
  expired_at?: string | null;
  expiry_reason?: string;
  registration_status?: RegistrationStatus;
  payment_status?: PaymentStatus;
  due_amount?: number;
  ticket_code?: string;
  ticket_inventory_status?: "AVAILABLE" | "RESERVED" | "SOLD" | "CANCELLED";
  reserved_until?: string | null;
  ticket_status?: "ACTIVE" | "REVOKED";
  already_checked_in?: boolean;
  checked_in_at?: string | null;
  qr_token?: string | null;
  photo_url?: string | null;
  photo_status?: ParticipantPhotoStatus;
  photo_rejection_reason?: string;
}

export type PublicTicketDisplayState =
  | "AVAILABLE"
  | "BOOKED"
  | "ASSIGNED"
  | "CHECKED_IN"
  | "PAYMENT_PENDING"
  | "ASSIGNMENT_PENDING"
  | "CANCELLED"
  | "EXPIRED"
  | "INVALID";

export interface PublicTicketSearchResult {
  found: boolean;
  display_state: PublicTicketDisplayState;
  canonical_state?: CanonicalTicketQrState;
  status_label_bn: string;
  message_bn: string;
  ticket_id: string;
  ticket_serial: number;
  participant_name: string;
  age_category_label_bn: string;
  food_preference: FoodPreference;
  tshirt_size: TShirtSize;
  registration_status: RegistrationStatus;
  payment_status: PaymentStatus;
  booking_status?: string | null;
  payment_deadline_at?: string | null;
  can_book?: boolean;
  requires_owner_verification?: boolean;
  ticket_inventory_status?: "AVAILABLE" | "RESERVED" | "SOLD" | "CANCELLED";
  ticket_status: "ACTIVE" | "REVOKED";
  already_checked_in: boolean;
  checked_in_at: string | null;
  due_amount: number;
  fee_snapshot: number;
  qr_token: string | null;
  photo_url?: string | null;
  photo_status?: ParticipantPhotoStatus;
}
