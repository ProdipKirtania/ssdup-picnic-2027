import type {
  BookingStatus,
  CanonicalRegistrationChannel,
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
  | "FINANCE_EXPENSE_APPROVE"
  | "FINANCE_DONATIONS"
  | "FINANCE_SETTINGS"
  | "REPORTS"
  | "REGISTRATION"
  | "ASSISTED_REGISTRATION"
  | "TICKET_SEARCH"
  | "TICKET_INVENTORY_VIEW"
  | "TICKET_INVENTORY_MANAGE"
  | "TICKET_CANCEL"
  | "TICKET_REACTIVATE"
  | "PAPERBOOK_SCAN_SELL"
  | "TICKET_PRINT"
  | "PAPER_BOOK"
  | "CHECKIN"
  | "TRANSPORT"
  | "RAFFLE"
  | "COMMITTEE_MANAGE"
  | "FOOD_ACTIVITIES_MANAGE"
  | "COMMUNICATION"
  | "NOTIFICATIONS_FINANCE"
  | "NOTIFICATIONS_OPS"
  | "AUDIT_LOGS"
  | "USER_MANAGE"
  | "ROLE_PERMISSION_MANAGE"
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

export interface PaymentVerificationChecklist {
  trx_matched: boolean;
  sender_checked: boolean;
  receiver_verified: boolean;
  amount_matched: boolean;
  not_previously_used: boolean;
  successfully_received: boolean;
}

export interface PaymentLinkedTicketInfo {
  participant_id: string;
  participant_name: string;
  ticket_serial: number;
  ticket_code: string | null;
  ticket_inventory_status?: "AVAILABLE" | "RESERVED" | "SOLD" | "CANCELLED";
}

export interface PaymentVerificationLogItem {
  id: string;
  decision: "VERIFIED" | "REJECTED";
  reason: string | null;
  checklist_json?: PaymentVerificationChecklist | null;
  verified_by_name: string;
  created_at: string;
}

export interface AdminPaymentRecord {
  id: string;
  registration_id: string;
  family_id: string;
  tracking_code: string;
  primary_name: string;
  primary_phone: string;
  building_name_bn?: string;
  channel?: RegistrationChannel;
  order_total_amount?: number;
  order_paid_amount?: number;
  order_due_amount?: number;
  order_payment_status?: PaymentStatus;
  ticket_count?: number;
  linked_tickets?: PaymentLinkedTicketInfo[];
  method: PaymentMethod;
  amount: number;
  sender_phone: string;
  trx_id: string;
  payment_date?: string;
  receipt_no?: string | null;
  payment_reference?: string;
  screenshot_url?: string | null;
  submitted_by_name?: string | null;
  status: "PENDING_VERIFICATION" | "VERIFIED" | "REJECTED" | "VOID" | "REFUNDED";
  collected_by_user_id?: string | null;
  collected_by_name?: string | null;
  verified_by_name?: string | null;
  verified_at?: string | null;
  rejection_reason?: string | null;
  verification_checklist?: PaymentVerificationChecklist | null;
  verification_history?: PaymentVerificationLogItem[];
  payment_method_id?: string | null;
  receiving_account_snapshot?: string;
  receiving_holder_snapshot?: string;
  overdue_flagged?: boolean;
  needs_reconciliation?: boolean;
  reconciliation_note?: string;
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
  canonical_channel?: CanonicalRegistrationChannel;
  booking_status?: BookingStatus;
  payment_deadline_at?: string | null;
  expired_at?: string | null;
  expiry_reason?: string;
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
  receipt_no?: string | null;
  collection_date?: string;
  handover_id?: string | null;
  order_id?: string | null;
  building_name_bn?: string;
  primary_name?: string;
  ticket_count?: number;
  linked_tickets?: PaymentLinkedTicketInfo[];
  created_by_name?: string | null;
  entry_type: "COLLECTION" | "ADJUSTMENT" | "REVERSAL";
  amount: number;
  notes: string;
  created_at: string;
}

export interface CollectorBalanceSummary {
  collector_user_id: string;
  collector_name_bn: string;
  opening_balance?: number;
  total_collected: number;
  approved_adjustments?: number;
  total_handed_over_confirmed: number;
  pending_handover: number;
  unreconciled_collected?: number;
  unreconciled_count?: number;
  cash_in_hand: number;
  closing_balance?: number;
}

export interface CashHandoverRecord {
  id: string;
  handover_code?: string | null;
  from_user_id: string;
  from_name_bn: string;
  to_name_bn: string;
  expected_amount?: number;
  amount: number;
  variance_amount?: number;
  variance_reason?: string;
  period_start?: string | null;
  period_end?: string | null;
  supporting_doc_url?: string | null;
  linked_collection_ids?: string[];
  linked_tickets_summary?: string[];
  status: "PENDING" | "CONFIRMED" | "REJECTED";
  notes: string;
  confirmed_by_user_id?: string | null;
  confirmed_by_name: string | null;
  confirmed_at: string | null;
  created_at: string;
}

export interface DonationRecord {
  id: string;
  donor_name: string;
  phone: string;
  address?: string;
  donation_date?: string;
  receipt_no?: string | null;
  supporting_doc_url?: string | null;
  verification_status?: "PENDING" | "VERIFIED" | "REJECTED";
  verified_by_name?: string | null;
  verified_at?: string | null;
  rejection_reason?: string | null;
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

export interface SponsorshipPaymentRecord {
  id: string;
  sponsorship_id: string;
  receipt_no: string;
  amount: number;
  method: Exclude<PaymentMethod, "SPONSORED">;
  trx_reference: string;
  payment_date: string;
  supporting_doc_url?: string | null;
  verification_status: "PENDING" | "VERIFIED" | "REJECTED";
  received_by_name: string;
  verified_by_name?: string | null;
  verified_at?: string | null;
  rejection_reason?: string | null;
  notes: string;
  created_at: string;
}

export interface SponsorshipRecord {
  id: string;
  sponsorship_code: string;
  sponsor_name: string;
  contact_person: string;
  mobile: string;
  sponsorship_category: string;
  committed_amount: number;
  received_amount: number;
  outstanding_amount: number;
  pending_amount: number;
  sponsorship_date: string;
  agreement_doc_url?: string | null;
  remarks: string;
  status: "ACTIVE" | "VOID";
  void_reason: string | null;
  recorded_by_name: string;
  payments: SponsorshipPaymentRecord[];
  created_at: string;
}

export interface ExpenseCategoryRecord {
  id: string;
  code: string;
  parent_id: string | null;
  name_bn: string;
  is_active: boolean;
  sort_order: number;
}

export type ExpenseCategory = string;

export interface ExpenseRecord {
  id: string;
  expense_code?: string | null;
  expense_date?: string;
  category: ExpenseCategory;
  category_id?: string | null;
  category_name_bn?: string;
  subcategory_name?: string;
  payment_method?: string;
  paid_to_vendor?: string;
  reference_no?: string;
  bill_attachment_url?: string | null;
  approval_status?: "PENDING" | "APPROVED" | "REJECTED" | "PAID";
  created_by_user_id?: string | null;
  approved_by_user_id?: string | null;
  approved_by_name?: string | null;
  approved_at?: string | null;
  paid_at?: string | null;
  rejection_reason?: string | null;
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

export interface OtherIncomeRecord {
  id: string;
  income_code: string;
  title_bn: string;
  source_reference: string;
  amount: number;
  method: Exclude<PaymentMethod, "SPONSORED">;
  trx_reference: string;
  received_date: string;
  verification_status: "PENDING" | "VERIFIED" | "REJECTED";
  notes: string;
  status: "ACTIVE" | "VOID";
  void_reason: string | null;
  created_by_name: string;
  verified_by_name?: string | null;
  verified_at?: string | null;
  created_at: string;
}

export interface ConsolidatedIncomeRecord {
  id: string;
  income_source: "TICKET_SALE" | "DONATION" | "SPONSORSHIP" | "OTHER";
  source_label_bn: string;
  source_reference_id: string;
  receipt_or_code: string;
  title_or_party_bn: string;
  amount: number;
  method: string;
  trx_reference: string;
  received_date: string;
  verification_status: string;
  created_by: string;
  verified_by: string;
}

export interface FinancialSettingsRecord {
  enabled_methods: string[];
  bkash_accounts: Array<{ label: string; number: string }>;
  nagad_accounts: Array<{ label: string; number: string }>;
  bank_accounts: Array<{ bank_name: string; account_name: string; account_no: string; branch: string }>;
  receipt_prefix: string;
  voucher_prefix: string;
  allow_self_expense_approval: boolean;
  allow_self_handover_confirm: boolean;
  reporting_start_date: string;
  reporting_end_date: string;
  updated_by_name?: string | null;
  updated_at?: string;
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
  booking_breakdown?: Record<BookingStatus, number>;
  serial_pools: {
    online_booth: { total: number; used: number; available: number; voided: number };
    walk_in: { total: number; used: number; available: number; voided: number };
    paper_book: { total: number; used: number; available: number; voided: number };
  };
  financial_summary: {
    total_booked_amount?: number;
    total_ticket_expected: number;
    total_ticket_collected: number;
    total_ticket_due: number;
    total_expired_amount?: number;
    pending_verification_count: number;
    pending_verification_amount: number;
    overdue_verification_count?: number;
    total_donations: number;
    total_donations_only?: number;
    total_sponsorship_committed?: number;
    total_sponsorship_received?: number;
    total_sponsorship_outstanding?: number;
    total_other_income?: number;
    total_gross_income?: number;
    total_expenses: number;
    total_pending_expenses_count?: number;
    total_pending_expenses_amount?: number;
    net_surplus_deficit: number;
    total_cash_collected: number;
    total_cash_confirmed_handover: number;
    total_cash_in_hand: number;
  } | null; // null when user lacks finance/report permissions (e.g. VOLUNTEER)
}

export interface FinanceAnalyticsData {
  filters: {
    from: string;
    to: string;
    method: string;
    category: string;
  };
  kpis: {
    total_booked_amount?: number;
    total_ticket_expected: number;
    total_ticket_collected: number;
    total_ticket_due: number;
    expired_booking_amount?: number;
    refunded_amount?: number;
    bkash_collected: number;
    nagad_collected: number;
    cash_collected: number;
    bank_other_collected: number;
    total_donations: number;
    total_sponsorship_committed: number;
    total_sponsorship_received: number;
    total_sponsorship_outstanding: number;
    total_other_income: number;
    total_gross_income: number;
    total_approved_expenses: number;
    total_pending_expenses_amount: number;
    total_pending_expenses_count: number;
    pending_payments_amount: number;
    pending_payments_count: number;
    overdue_verification_count?: number;
    cash_in_hand: number;
    cash_awaiting_handover: number;
    mfs_bank_balance: number;
    net_surplus: number;
  };
  daily_trend: Array<{
    date: string;
    income: number;
    expense: number;
  }>;
  method_distribution: Array<{
    method: string;
    label_bn: string;
    amount: number;
    count: number;
    percent: number;
  }>;
  expense_by_category: Array<{
    category: string;
    label_bn: string;
    amount: number;
    count: number;
    percent: number;
  }>;
  channel_revenue: Array<{
    channel: string;
    label_bn: string;
    ticket_count: number;
    family_count: number;
    expected_amount: number;
    collected_amount: number;
    due_amount: number;
  }>;
  collector_summary: Array<{
    collector_user_id: string;
    collector_name_bn: string;
    total_collected: number;
    handed_over: number;
    pending_handover: number;
    cash_in_hand: number;
  }>;
}
