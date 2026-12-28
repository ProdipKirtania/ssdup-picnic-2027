import type {
  FoodPreference,
  ParticipantPhotoStatus,
  PaymentMethod,
  PaymentStatus,
  RegistrationChannel,
  RegistrationStatus,
  TShirtSize,
} from "@/types/picnic";

export type UserRole =
  | "SUPER_ADMIN"
  | "COMMITTEE"
  | "VOLUNTEER"
  | "HISHAB"
  | "TICKET_ASSISTANT";

export type PermissionMode = "ROLE_DEFAULT" | "CUSTOM";

export type AdminPermission =
  | "DASHBOARD"
  | "DASHBOARD_OPS"
  | "DASHBOARD_FINANCE"
  | "FINANCE_DASHBOARD"
  | "PAYMENT_VERIFY"
  | "PAYMENT_ENTRY"
  | "CASH_HANDOVER"
  | "FINANCE_EXPENSES"
  | "FINANCE_DONATIONS"
  | "REPORTS"
  | "REGISTRATION"
  | "ASSISTED_REGISTRATION"
  | "TICKET_SEARCH"
  | "TICKET_PRINT"
  | "PAPER_BOOK"
  | "CHECKIN"
  | "TRANSPORT"
  | "RAFFLE"
  | "COMMITTEE_MANAGE"
  | "FOOD_ACTIVITIES_MANAGE"
  | "COMMUNICATION"
  | "AUDIT_LOGS"
  | "SYSTEM_SETTINGS";

export interface AdminSessionUser {
  id: string;
  email: string;
  phone?: string | null;
  name_bn: string;
  role: UserRole;
  permission_mode?: PermissionMode;
  permissions: AdminPermission[];
}

export interface AdminUserAccountRecord {
  id: string;
  auth_user_id: string | null;
  email: string | null;
  phone: string | null;
  full_name_bn: string;
  role_code: UserRole;
  permission_mode: PermissionMode;
  permissions: AdminPermission[];
  effective_permissions: AdminPermission[];
  is_active: boolean;
  must_change_password: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
  is_env_seeded?: boolean;
}

export interface RolePermissionTemplateRecord {
  role_code: UserRole;
  label_bn: string;
  description_bn: string;
  permissions: AdminPermission[];
  updated_by_name: string;
  updated_at: string;
}

export interface AdminParticipantRecord {
  id: string;
  family_id: string;
  registration_id: string;
  member_order: number;
  name: string;
  age: number | null;
  age_category_code: string;
  age_category_label_bn: string;
  fee_snapshot: number;
  food_preference: FoodPreference;
  phone: string;
  address: string;
  tshirt_size: TShirtSize;
  special_needs: string;
  remarks: string;
  ticket_serial: number;
  ticket_code?: string | null;
  legacy_ticket_serial?: number | null;
  ticket_inventory_status?: "AVAILABLE" | "RESERVED" | "SOLD" | "CANCELLED";
  reserved_until?: string | null;
  photo_url?: string | null;
  photo_status?: ParticipantPhotoStatus;
  photo_rejection_reason?: string;
  photo_submitted_at?: string | null;
  photo_reviewed_at?: string | null;
  photo_reviewed_by?: string | null;
  created_at: string;
}

export interface AdminPaymentRecord {
  id: string;
  registration_id: string;
  family_id: string;
  tracking_code: string;
  primary_name: string;
  primary_phone: string;
  method: PaymentMethod;
  amount: number;
  sender_phone: string;
  trx_id: string;
  status: "PENDING_VERIFICATION" | "VERIFIED" | "REJECTED" | "VOID" | "REFUNDED";
  collected_by_user_id?: string | null;
  collected_by_name?: string | null;
  verified_by_name?: string | null;
  verified_at?: string | null;
  rejection_reason?: string | null;
  notes?: string | null;
  created_at: string;
}

export interface AdminRegistrationRecord {
  id: string;
  family_id: string;
  tracking_code: string;
  building_id: string | null;
  building_name_bn: string;
  custom_building_name: string;
  primary_phone: string;
  primary_address: string;
  channel: RegistrationChannel;
  registration_status: RegistrationStatus;
  payment_status: PaymentStatus;
  total_amount: number;
  paid_amount: number;
  due_amount: number;
  created_by_name?: string | null;
  void_reason?: string | null;
  created_at: string;
  participants: AdminParticipantRecord[];
  payments: AdminPaymentRecord[];
}

export interface CashLedgerEntry {
  id: string;
  collector_user_id: string;
  collector_name_bn: string;
  payment_id: string | null;
  tracking_code?: string | null;
  entry_type: "COLLECTION" | "ADJUSTMENT" | "REVERSAL";
  amount: number;
  notes: string;
  created_at: string;
}

export interface CollectorBalanceSummary {
  collector_user_id: string;
  collector_name_bn: string;
  total_collected: number;
  total_handed_over_confirmed: number;
  pending_handover: number;
  cash_in_hand: number;
}

export interface CashHandoverRecord {
  id: string;
  from_user_id: string;
  from_name_bn: string;
  to_name_bn: string;
  amount: number;
  status: "PENDING" | "CONFIRMED" | "REJECTED";
  notes: string;
  confirmed_by_name: string | null;
  confirmed_at: string | null;
  created_at: string;
}

export interface DonationRecord {
  id: string;
  donor_name: string;
  phone: string;
  category: "DONATION" | "SPONSORSHIP";
  method: Exclude<PaymentMethod, "SPONSORED">;
  amount: number;
  reference: string;
  notes: string;
  status: "ACTIVE" | "VOID";
  void_reason: string | null;
  recorded_by_name: string;
  created_at: string;
}

export type ExpenseCategory =
  | "TRANSPORT"
  | "FOOD"
  | "PRINTING"
  | "VENUE"
  | "SOUND_STAGE"
  | "RAFFLE"
  | "MISC";

export interface ExpenseRecord {
  id: string;
  category: ExpenseCategory;
  title_bn: string;
  amount: number;
  paid_by: string;
  voucher_no: string;
  notes: string;
  status: "ACTIVE" | "VOID";
  void_reason: string | null;
  recorded_by_name: string;
  created_at: string;
}

export interface TicketBookRecord {
  id: string;
  book_code: string;
  start_serial: number;
  end_serial: number;
  assigned_to_name: string;
  assigned_to_phone: string;
  status: "ISSUED" | "RETURNED" | "RECONCILED";
  notes: string;
  created_at: string;
}

export interface PaperBookSerialStatus {
  serial_number: number;
  status: "AVAILABLE" | "ALLOCATED" | "VOID";
  participant_name?: string;
  tracking_code?: string;
  void_reason?: string;
}

export interface AuditLogRecord {
  id: string;
  actor_type: string;
  actor_id: string | null;
  actor_name: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface BuildingSummaryReportRow {
  filter_key: string;
  building_id: string | null;
  building_name_bn: string;
  is_other: boolean;
  is_active: boolean;
  total_families: number;
  total_participants: number;
  paid_participants: number;
  pending_participants: number;
}

export interface AdminDashboardSummary {
  can_view_ops?: boolean;
  can_view_finance?: boolean;
  total_registrations: number;
  total_families: number;
  total_participants: number;
  age_breakdown: Array<{ code: string; label_bn: string; count: number }>;
  food_breakdown: { non_veg: number; veg: number };
  tshirt_breakdown: Record<TShirtSize, number>;
  channel_breakdown: Record<RegistrationChannel, number>;
  serial_pools: {
    online_booth: { total: number; used: number; available: number; voided: number };
    walk_in: { total: number; used: number; available: number; voided: number };
    paper_book: { total: number; used: number; available: number; voided: number };
  };
  financial_summary: {
    total_ticket_expected: number;
    total_ticket_collected: number;
    total_ticket_due: number;
    pending_verification_count: number;
    pending_verification_amount: number;
    total_donations: number;
    total_expenses: number;
    net_surplus_deficit: number;
    total_cash_collected: number;
    total_cash_confirmed_handover: number;
    total_cash_in_hand: number;
  } | null; // null when user lacks finance/report permissions (e.g. VOLUNTEER)
}
