export type CanonicalRegistrationChannel =
  | "ONLINE"
  | "COMMITTEE_BOOTH"
  | "PAPERBOOK";

export type RegistrationChannel =
  | CanonicalRegistrationChannel
  | "ONLINE_SELF"
  | "BOOTH_DIGITAL"
  | "WALK_IN"
  | "OFFLINE_BOOK"
  | "OFFLINE_PREPRINTED";

export type BookingStatus =
  | "BOOKED"
  | "PENDING_VERIFICATION"
  | "CONFIRMED"
  | "EXPIRED"
  | "CANCELLED";

export type RegistrationStatus =
  | "DRAFT"
  | "PENDING"
  | "CONFIRMED"
  | "REJECTED"
  | "VOID";

export type PaymentStatus =
  | "UNPAID"
  | "PARTIAL"
  | "PAID"
  | "PENDING_VERIFICATION"
  | "REJECTED"
  | "FREE"
  | "REFUND_PENDING"
  | "REFUNDED"
  | "VOID";

export type PaymentMethod =
  | "CASH"
  | "BKASH"
  | "BKASH_PRA"
  | "NAGAD"
  | "ROCKET"
  | "BANK"
  | "OTHER"
  | "SPONSORED";

export interface PaymentMethodMasterRecord {
  id: string;
  event_id: string;
  code: string;
  name_bn: string;
  payment_type: "CASH" | "MFS" | "BANK" | "OTHER";
  provider_name: string;
  receiving_account_number: string;
  account_holder_name: string;
  account_type: string;
  instructions_bn: string;
  is_active: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export type FoodPreference = "আমিষ" | "নিরামিষ";

export type TShirtSize = "S" | "M" | "L" | "XL" | "XXL" | "NONE";

export type ParticipantPhotoStatus = "NONE" | "PENDING" | "APPROVED" | "REJECTED";

export interface FeeTier {
  code: string;
  label_bn: string;
  age_range_note_bn: string;
  min_age: number | null;
  max_age: number | null;
  fee_amount: number;
  is_free: boolean;
  sort_order: number;
}

export interface HelplineContact {
  name_bn: string;
  role_bn: string;
  phone: string;
}

export interface ScheduleItem {
  time_bn: string;
  title_bn: string;
  desc_bn: string;
}

export interface FoodActivitiesInfo {
  breakfast_bn: string[];
  lunch_nonveg_bn: string[];
  lunch_veg_bn: string[];
  snacks_bn: string[];
  activities_bn: string[];
}

export interface NoticeItem {
  id: string;
  date_bn: string;
  title_bn: string;
  body_bn: string;
}

export interface FaqItem {
  q_bn: string;
  a_bn: string;
}

export interface SponsorItem {
  tier_bn: string;
  name_bn: string;
}

export interface GalleryItem {
  id: string;
  title_bn: string;
  caption_bn: string;
  image_url: string;
}

export interface PublicEventInfo {
  id: string;
  slug: string;
  title_bn: string;
  organizer_bn: string;
  event_date: string;
  event_date_bn: string;
  venue_bn: string;
  venue_facebook_url: string | null;
  venue_map_url: string | null;
  expected_min: number;
  expected_max: number;
  registration_open: boolean;
}

export interface PublicEventSettings {
  hero_subtitle_bn: string;
  hero_cover_url: string;
  bkash_pra_number: string;
  nagad_number: string | null;
  rocket_number: string | null;
  age_boundaries_approved: boolean;
  reservation_ttl_minutes?: number;
  helpline_contacts: HelplineContact[];
  schedule_items: ScheduleItem[];
  food_activities: FoodActivitiesInfo;
  notices: NoticeItem[];
  faqs: FaqItem[];
  sponsors: SponsorItem[];
  gallery_items: GalleryItem[];
}

export interface PublicEventStats {
  total_families: number;
  total_participants: number;
  remaining_online_serials: number;
}

export interface PublicEventSummary {
  event: PublicEventInfo;
  settings: PublicEventSettings;
  fee_structures: FeeTier[];
  stats: PublicEventStats;
  source: "supabase" | "mock";
}

export interface RegistrationMemberInput {
  name: string;
  age?: number | null;
  age_category_code: string;
  food_preference: FoodPreference;
  phone: string;
  address: string;
  tshirt_size: TShirtSize;
  special_needs?: string;
  remarks?: string;
  photo_url?: string | null;
}

export interface RegistrationPaymentInput {
  method: PaymentMethod;
  amount: number;
  sender_phone?: string;
  trx_id?: string;
  payment_date?: string;
  payment_reference?: string;
  screenshot_url?: string | null;
  payment_method_id?: string | null;
}

export interface BuildingOption {
  id: string;
  event_id: string;
  name_bn: string;
  is_other: boolean;
  is_active: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface RegistrationSubmitPayload {
  event_slug?: string;
  client_request_id: string;
  building_id?: string | null;
  custom_building_name?: string;
  members: RegistrationMemberInput[];
  payment: RegistrationPaymentInput;
  allow_duplicate_phone?: boolean;
}

export interface RegisteredParticipantSummary {
  id: string;
  name: string;
  age: number | null;
  age_category_code: string;
  age_category_label_bn: string;
  fee_snapshot: number;
  food_preference: FoodPreference;
  tshirt_size: TShirtSize;
  ticket_serial: number;
  ticket_code?: string;
  ticket_inventory_status?: "AVAILABLE" | "RESERVED" | "SOLD" | "CANCELLED";
  reserved_until?: string | null;
  qr_token?: string | null;
  is_paper_book?: boolean;
  photo_url?: string | null;
  photo_status?: ParticipantPhotoStatus;
}

export interface RegistrationResponse {
  idempotent_replay: boolean;
  tracking_code: string;
  family_id: string;
  registration_id: string;
  building_id?: string | null;
  building_name_bn?: string;
  custom_building_name?: string;
  channel?: RegistrationChannel;
  booking_status?: BookingStatus;
  payment_deadline_at?: string | null;
  created_at?: string;
  registration_status: RegistrationStatus;
  payment_status: PaymentStatus;
  total_amount: number;
  participants: RegisteredParticipantSummary[];
  source: "supabase" | "mock";
}

export interface LookupRegistrationResult {
  tracking_code: string;
  channel: RegistrationChannel;
  booking_status?: BookingStatus;
  payment_deadline_at?: string | null;
  expired_at?: string | null;
  expiry_reason?: string;
  total_members: number;
  total_amount: number;
  paid_amount: number;
  due_amount: number;
  registration_status: RegistrationStatus;
  payment_status: PaymentStatus;
  created_at: string;
  participants: Array<{
    id: string;
    name: string;
    age_category_label_bn: string;
    fee_snapshot: number;
    food_preference: FoodPreference;
    tshirt_size: TShirtSize;
    ticket_serial: number;
    ticket_code?: string;
    ticket_inventory_status?: "AVAILABLE" | "RESERVED" | "SOLD" | "CANCELLED";
    reserved_until?: string | null;
    is_paper_book: boolean;
    qr_token: string | null;
    ticket_status: "ACTIVE" | "REVOKED";
    photo_url?: string | null;
    photo_status?: ParticipantPhotoStatus;
    photo_rejection_reason?: string;
  }>;
}
