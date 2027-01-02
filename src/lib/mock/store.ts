import crypto from "crypto";
import fs from "fs";
import path from "path";
import { hydratePublicCommitteeShowcase } from "@/lib/committee-hydrate";
import {
  type CommitteeSeedState,
  createDefaultCommitteeSeed,
} from "@/lib/mock/committee-default";
import {
  hydratePublicFoodActivities,
  type FoodActivitiesSeedState,
  createDefaultFoodActivitiesSeed,
} from "@/lib/mock/food-activities-default";
import { createDefaultBuildingsSeed } from "@/lib/mock/buildings-default";
import {
  DEFAULT_EVENT,
  DEFAULT_FEE_TIERS,
  DEFAULT_SETTINGS,
} from "@/lib/mock/default-data";
import type {
  ActivityConfigJson,
  ActivityIconKey,
  ActivityType,
  AdminFoodActivitiesData,
  EntertainmentActivity,
  EventScheduleItem,
  FoodMenuItem,
  FoodMenuSection,
  FoodSectionKey,
  GameCategory,
  LuckyDrawWinnerEntry,
  PicnicGame,
  PublicFoodActivitiesData,
  PublicationStatus,
} from "@/types/food-activities";
import type {
  AdminCommitteeData,
  CommitteeDepartment,
  CommitteeGroup,
  CommitteeLayoutType,
  CommitteeMember,
  DepartmentIconKey,
  DepartmentMemberRole,
  PublicCommitteeShowcaseData,
} from "@/types/committee";
import type {
  AdminDashboardSummary,
  AdminPaymentRecord,
  AdminPermission,
  AdminRegistrationRecord,
  AdminSessionUser,
  AdminUserAccountRecord,
  AuditLogRecord,
  BuildingSummaryReportRow,
  CashHandoverRecord,
  CashLedgerEntry,
  CollectorBalanceSummary,
  DonationRecord,
  ExpenseCategory,
  ExpenseCategoryRecord,
  ExpenseRecord,
  FinancialSettingsRecord,
  OtherIncomeRecord,
  PaperBookSerialStatus,
  PaymentLinkedTicketInfo,
  PaymentVerificationChecklist,
  PaymentVerificationLogItem,
  PermissionMode,
  RolePermissionTemplateRecord,
  SponsorshipPaymentRecord,
  SponsorshipRecord,
  TicketBookRecord,
  UserRole,
} from "@/types/admin";
import {
  ALL_PERMISSIONS,
  DEFAULT_ROLE_PERMISSIONS,
  findForbiddenHishabPermissions,
  ROLE_META,
  sanitizePermissionList,
} from "@/lib/auth/permission-catalog";
import {
  formatCanonicalTicketNumber,
  getPaymentMethodLabelBn,
  getPaymentStatusLabelBn,
  getRegistrationStatusLabelBn,
  isValidBdPhone,
  isValidTicketNumber,
  normalizeBdPhone,
  normalizeCanonicalChannel,
  normalizeDigits,
  normalizeTicketNumber,
} from "@/lib/bengali";
import {
  canCancelTicket,
  canReactivateTicket,
  hasFinancialAccess,
} from "@/lib/auth/rbac";
import {
  buildRaffleWhatsappAnnouncement,
  computeRafflePoolHash,
  cryptographicShuffle,
} from "@/lib/raffle-engine";
import { emitAdminRealtimePulse } from "@/lib/realtime-bus";
import {
  deriveLegacyUnifiedSlotQrToken,
  deriveUnifiedSlotQrToken,
  hashQrToken as sharedHashQrToken,
} from "@/lib/qr-identity";
import { extractQrTokenFromInput } from "@/lib/ticket-url";
import type {
  AdminNotificationEventType,
  AdminNotificationRecord,
  AdminScanState,
  InventoryScanResult,
  TicketInventoryRecord,
  TicketInventoryStatus,
  TicketLifecycleLogRecord,
  TicketReconciliationSummary,
  TicketSlotDetail,
} from "@/types/inventory";
import type {
  AdminReportKey,
  BusSeatAllocation,
  CheckinBootstrapData,
  CheckInType,
  EventCheckinRecord,
  FamilyAllocationSummary,
  GeneratedReportResult,
  HydratedBusSummary,
  OfflineSyncOperationInput,
  OfflineSyncOperationResult,
  OperationalCheckinParticipant,
  TransportBus,
  TransportOverviewData,
} from "@/types/phase4";
import type {
  PrintBatchRecord,
  PrintableTicketData,
  PublicDigitalTicketData,
  QrStickerItem,
  QrVerificationResult,
  TicketReprintRecord,
} from "@/types/ticket";
import type {
  RaffleDrawMode,
  RaffleDrawRecord,
  RaffleEligibleParticipant,
  RaffleOverviewData,
  RafflePoolConfig,
  RaffleWinnerRecord,
} from "@/types/raffle";
import type {
  BookingStatus,
  BuildingOption,
  GalleryItem,
  LookupRegistrationResult,
  ParticipantPhotoStatus,
  PaymentMethod,
  PaymentMethodMasterRecord,
  PaymentStatus,
  PublicEventSummary,
  RegisteredParticipantSummary,
  RegistrationChannel,
  RegistrationMemberInput,
  RegistrationResponse,
  RegistrationStatus,
  RegistrationSubmitPayload,
} from "@/types/picnic";

interface MockFamily {
  id: string;
  event_id: string;
  tracking_code: string;
  building_id?: string | null;
  custom_building_name?: string;
  primary_phone: string;
  primary_address: string;
  total_members: number;
  total_fee: number;
  created_at: string;
}

interface MockRegistration {
  id: string;
  event_id: string;
  family_id: string;
  channel: RegistrationChannel;
  booking_status?: BookingStatus;
  payment_deadline_at?: string | null;
  expired_at?: string | null;
  expiry_reason?: string;
  registration_status: RegistrationStatus;
  payment_status: PaymentStatus;
  total_amount: number;
  paid_amount: number;
  due_amount: number;
  client_request_id: string;
  created_by_user_id?: string | null;
  created_by_name?: string | null;
  void_reason?: string | null;
  created_at: string;
}

interface MockParticipant {
  id: string;
  event_id: string;
  family_id: string;
  registration_id: string;
  member_order: number;
  name: string;
  age: number | null;
  age_category_code: string;
  age_category_label_bn: string;
  fee_snapshot: number;
  food_preference: "আমিষ" | "নিরামিষ";
  phone: string;
  address: string;
  tshirt_size: "S" | "M" | "L" | "XL" | "XXL" | "NONE";
  special_needs: string;
  remarks: string;
  ticket_serial: number;
  ticket_code?: string | null;
  legacy_ticket_serial?: number | null;
  photo_url?: string | null;
  photo_status?: ParticipantPhotoStatus;
  photo_rejection_reason?: string;
  photo_submitted_at?: string | null;
  photo_reviewed_at?: string | null;
  photo_reviewed_by?: string | null;
  created_at: string;
}

interface MockPayment {
  id: string;
  event_id: string;
  registration_id: string;
  family_id: string;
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
  needs_reconciliation?: boolean;
  reconciliation_note?: string;
  notes?: string | null;
  created_at: string;
}

interface MockPaperSerialMeta {
  status: "ALLOCATED" | "VOID";
  participant_id?: string;
  void_reason?: string;
}

interface MockTicketRecord {
  id: string;
  participant_id: string;
  ticket_serial: number;
  channel: RegistrationChannel;
  status: "ACTIVE" | "REVOKED";
  revoked_reason: string | null;
  revoked_at: string | null;
  created_at: string;
}

interface MockQrTokenRecord {
  id: string;
  ticket_id: string;
  participant_id: string;
  token: string;
  token_hash: string;
  status: "ACTIVE" | "REVOKED";
  revoked_at: string | null;
  created_at: string;
}

interface MockUserRecord {
  id: string;
  auth_user_id: string | null;
  email: string | null;
  phone: string | null;
  full_name_bn: string;
  password_hash: string;
  role_code: UserRole;
  permission_mode: PermissionMode;
  permissions: AdminPermission[];
  is_active: boolean;
  must_change_password: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
  is_env_seeded?: boolean;
}

interface MockRolePermissionRecord {
  role_code: UserRole;
  permissions: AdminPermission[];
  updated_by_name: string;
  updated_at: string;
}

interface MockDbState {
  families: MockFamily[];
  registrations: MockRegistration[];
  participants: MockParticipant[];
  payments: MockPayment[];
  nextOnlineSerial: number; // 1..400
  nextWalkInSerial: number; // 401..500
  voidedSerials: number[]; // All voided serials (never reused)
  paperSerials: Record<number, MockPaperSerialMeta>; // 501..1000
  ticketBooks: TicketBookRecord[];
  cashLedger: CashLedgerEntry[];
  cashHandovers: CashHandoverRecord[];
  donations: DonationRecord[];
  sponsorships?: SponsorshipRecord[];
  expenseCategories?: ExpenseCategoryRecord[];
  expenses: ExpenseRecord[];
  otherIncomes?: OtherIncomeRecord[];
  financialSettings?: FinancialSettingsRecord;
  auditLogs: AuditLogRecord[];
  tickets: MockTicketRecord[];
  qrTokens: MockQrTokenRecord[];
  printBatches: PrintBatchRecord[];
  ticketReprints: TicketReprintRecord[];
  landingMedia: {
    heroCoverUrl: string | null;
    galleryItems: GalleryItem[] | null;
  };
  committee: CommitteeSeedState;
  foodActivities: FoodActivitiesSeedState;
  buildings: BuildingOption[];
  buses: TransportBus[];
  busAllocations: BusSeatAllocation[];
  eventCheckins: EventCheckinRecord[];
  ticketInventory: TicketInventoryRecord[];
  ticketLifecycleLogs: TicketLifecycleLogRecord[];
  reservationTtlMinutes?: number;
  paymentMethods?: PaymentMethodMasterRecord[];
  raffleDraws?: RaffleDrawRecord[];
  raffleWinners?: RaffleWinnerRecord[];
  rolePermissions?: Record<UserRole, MockRolePermissionRecord>;
  users?: MockUserRecord[];
  notifications?: AdminNotificationRecord[];
}

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "mock-db.json");

const globalForMock = globalThis as unknown as {
  __ssdupMockState?: MockDbState;
};

function hashMockPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyMockPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const storedBuf = Buffer.from(hashHex, "hex");
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

const DEFAULT_EXPENSE_CATEGORY_SEED: Array<{
  code: string;
  name_bn: string;
  sort_order: number;
}> = [
  { code: "FOOD", name_bn: "খাবার ও ক্যাটারিং", sort_order: 1 },
  { code: "TRANSPORT", name_bn: "বাস ও পরিবহন", sort_order: 2 },
  { code: "VENUE", name_bn: "ভেন্যু ও ব্যবস্থাপনা", sort_order: 3 },
  { code: "DECORATION", name_bn: "সাজসজ্জা (Decoration)", sort_order: 4 },
  { code: "CULTURAL", name_bn: "সাংস্কৃতিক অনুষ্ঠান", sort_order: 5 },
  { code: "SOUND_STAGE", name_bn: "সাউন্ড ও মঞ্চ", sort_order: 6 },
  { code: "RAFFLE", name_bn: "খেলাধুলা ও পুরস্কার", sort_order: 7 },
  { code: "PRINTING", name_bn: "প্রিন্টিং ও স্টেশনারি", sort_order: 8 },
  { code: "MARKETING", name_bn: "প্রচার ও যোগাযোগ", sort_order: 9 },
  { code: "VOLUNTEER", name_bn: "স্বেচ্ছাসেবক ব্যবস্থাপনা", sort_order: 10 },
  { code: "PHOTOGRAPHY", name_bn: "ফটোগ্রাফি ও ভিডিও", sort_order: 11 },
  { code: "MEDICAL", name_bn: "চিকিৎসা ও জরুরি", sort_order: 12 },
  { code: "MISC", name_bn: "অন্যান্য খরচ", sort_order: 13 },
];

function ensurePhase3FinanceState(state: MockDbState): void {
  if (!state.sponsorships) state.sponsorships = [];
  if (!state.otherIncomes) state.otherIncomes = [];
  if (!state.expenseCategories || state.expenseCategories.length === 0) {
    state.expenseCategories = DEFAULT_EXPENSE_CATEGORY_SEED.map((c) => ({
      id: `ec-${c.code.toLowerCase()}`,
      code: c.code,
      parent_id: null,
      name_bn: c.name_bn,
      is_active: true,
      sort_order: c.sort_order,
    }));
  }
  if (!state.reservationTtlMinutes || state.reservationTtlMinutes === 15) {
    state.reservationTtlMinutes = 2880;
  }
  const nowPm = new Date().toISOString();
  if (!state.paymentMethods || state.paymentMethods.length === 0) {
    state.paymentMethods = [
      {
        id: "pm-cash",
        event_id: DEFAULT_EVENT.id,
        code: "CASH",
        name_bn: "ক্যাশ",
        payment_type: "CASH",
        provider_name: "Cash Collection",
        receiving_account_number: "",
        account_holder_name: "",
        account_type: "",
        instructions_bn:
          "অনুমোদিত কমিটি বুথ অথবা কোষাধ্যক্ষের কাছে নগদ পরিশোধ করুন।",
        is_active: true,
        display_order: 1,
        created_at: nowPm,
        updated_at: nowPm,
      },
      {
        id: "pm-bkash",
        event_id: DEFAULT_EVENT.id,
        code: "BKASH",
        name_bn: "বিকাশ",
        payment_type: "MFS",
        provider_name: "bKash",
        receiving_account_number: "01728837907",
        account_holder_name: "জনি পাল, কোষাধ্যক্ষ",
        account_type: "Personal",
        instructions_bn:
          "উপরের নম্বরে বিকাশের মাধ্যমে টাকা পাঠানোর পর Transaction ID (TrxID) অবশ্যই প্রদান করুন। TrxID ছাড়া বিকাশ পেমেন্ট জমা দেওয়া যাবে না।",
        is_active: true,
        display_order: 2,
        created_at: nowPm,
        updated_at: nowPm,
      },
      {
        id: "pm-nagad",
        event_id: DEFAULT_EVENT.id,
        code: "NAGAD",
        name_bn: "নগদ",
        payment_type: "MFS",
        provider_name: "Nagad",
        receiving_account_number: "",
        account_holder_name: "",
        account_type: "",
        instructions_bn:
          "সুপার অ্যাডমিন কর্তৃক প্রাপক নম্বর যুক্ত হলে সক্রিয় হবে।",
        is_active: false,
        display_order: 3,
        created_at: nowPm,
        updated_at: nowPm,
      },
    ];
  }
  if (!state.financialSettings) {
    state.financialSettings = {
      enabled_methods: ["CASH", "BKASH"],
      bkash_accounts: [
        { label: "জনি পাল, কোষাধ্যক্ষ", number: "01728837907" },
      ],
      nagad_accounts: [],
      bank_accounts: [],
      receipt_prefix: "RCP",
      voucher_prefix: "VCH",
      allow_self_expense_approval: false,
      allow_self_handover_confirm: false,
      reporting_start_date: "",
      reporting_end_date: "",
      updated_by_name: "System Default",
      updated_at: nowPm,
    };
  }
}

function ensureRbacState(state: MockDbState): void {
  const now = new Date().toISOString();
  const roles: UserRole[] = [
    "SUPER_ADMIN",
    "COMMITTEE",
    "HISHAB",
    "TICKET_ASSISTANT",
    "VOLUNTEER",
  ];
  if (!state.rolePermissions) {
    state.rolePermissions = {} as Record<UserRole, MockRolePermissionRecord>;
  }
  for (const r of roles) {
    if (!state.rolePermissions[r]) {
      state.rolePermissions[r] = {
        role_code: r,
        permissions: [...DEFAULT_ROLE_PERMISSIONS[r]],
        updated_by_name: "System Default",
        updated_at: now,
      };
    } else if (r === "SUPER_ADMIN") {
      state.rolePermissions[r].permissions = [...ALL_PERMISSIONS];
    } else if (state.rolePermissions[r].updated_by_name === "System Default") {
      const merged = new Set([
        ...state.rolePermissions[r].permissions,
        ...DEFAULT_ROLE_PERMISSIONS[r],
      ]);
      state.rolePermissions[r].permissions = Array.from(merged) as AdminPermission[];
    }
  }

  if (!Array.isArray(state.notifications)) {
    state.notifications = [];
  }

  if (!Array.isArray(state.users)) {
    state.users = [];
  }

  const envSeeds: Array<{
    id: string;
    email?: string;
    password?: string;
    name: string;
    role: UserRole;
  }> = [
    {
      id: "env-super-admin-1",
      email: process.env.ADMIN_LOGIN_EMAIL?.trim().toLowerCase(),
      password: process.env.ADMIN_LOGIN_PASSWORD,
      name: process.env.ADMIN_LOGIN_NAME_BN || "সুপার অ্যাডমিন",
      role: "SUPER_ADMIN",
    },
    {
      id: "env-committee-1",
      email: process.env.COMMITTEE_LOGIN_EMAIL?.trim().toLowerCase(),
      password: process.env.COMMITTEE_LOGIN_PASSWORD,
      name: process.env.COMMITTEE_LOGIN_NAME_BN || "কমিটি সদস্য",
      role: "COMMITTEE",
    },
    {
      id: "env-volunteer-1",
      email: process.env.VOLUNTEER_LOGIN_EMAIL?.trim().toLowerCase(),
      password: process.env.VOLUNTEER_LOGIN_PASSWORD,
      name: process.env.VOLUNTEER_LOGIN_NAME_BN || "স্বেচ্ছাসেবক",
      role: "VOLUNTEER",
    },
  ];

  for (const seed of envSeeds) {
    if (!seed.email || !seed.password) continue;
    const existing = state.users.find((u) => u.id === seed.id);
    if (!existing) {
      state.users.push({
        id: seed.id,
        auth_user_id: null,
        email: seed.email,
        phone: null,
        full_name_bn: seed.name,
        password_hash: hashMockPassword(seed.password),
        role_code: seed.role,
        permission_mode: "ROLE_DEFAULT",
        permissions: [...DEFAULT_ROLE_PERMISSIONS[seed.role]],
        is_active: true,
        must_change_password: false,
        last_login_at: null,
        created_at: now,
        updated_at: now,
        is_env_seeded: true,
      });
    }
  }
}

function createEmptyState(): MockDbState {
  const empty: MockDbState = {
    families: [],
    registrations: [],
    participants: [],
    payments: [],
    nextOnlineSerial: 1,
    nextWalkInSerial: 401,
    voidedSerials: [],
    paperSerials: {},
    ticketBooks: [],
    cashLedger: [],
    cashHandovers: [],
    donations: [],
    expenses: [],
    auditLogs: [],
    tickets: [],
    qrTokens: [],
    printBatches: [],
    ticketReprints: [],
    landingMedia: {
      heroCoverUrl: null,
      galleryItems: null,
    },
    committee: createDefaultCommitteeSeed(),
    foodActivities: createDefaultFoodActivitiesSeed(),
    buildings: createDefaultBuildingsSeed(),
    buses: [],
    busAllocations: [],
    eventCheckins: [],
    ticketInventory: [],
    ticketLifecycleLogs: [],
    raffleDraws: [],
    raffleWinners: [],
  };
  ensureRbacState(empty);
  return empty;
}

function ensureAdultMusicalChair(
  fa: FoodActivitiesSeedState
): FoodActivitiesSeedState {
  const hasAdultMusicalChair = fa.games.some(
    (g) =>
      g.category === "ADULT" &&
      g.name_bn.trim().toLowerCase() === "musical chair"
  );
  if (hasAdultMusicalChair) return fa;
  const now = new Date().toISOString();
  return {
    ...fa,
    games: [
      ...fa.games,
      {
        id: "gm-a7",
        event_id: DEFAULT_EVENT.id,
        category: "ADULT",
        name_bn: "Musical Chair",
        icon_key: "music",
        image_url: null,
        description_bn: "গানের তালে বড়দের আনন্দদায়ক চেয়ার দখল প্রতিযোগিতা",
        age_category_bn: "প্রাপ্তবয়স্ক",
        rules_bn:
          "মিউজিক থামার সাথে সাথে খালি চেয়ারে বসতে হবে। প্রতি রাউন্ডে একটি করে চেয়ার কমবে।",
        participant_limit: null,
        scheduled_time_bn: "সকাল ১০:০০ – ১২:৩০",
        prize_info_bn: "বিজয়ীদের জন্য বিশেষ পুরস্কার",
        publication_status: "PUBLISHED",
        display_order: 7,
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ],
  };
}

function ensureCommitteeHierarchyV2(
  committee: MockDbState["committee"]
): MockDbState["committee"] {
  const now = new Date().toISOString();
  let groups = committee.groups.map((g) => {
    if (g.code === "LEVEL_4") {
      return {
        ...g,
        name_bn: "উপদেষ্টা মন্ডলী",
        subtitle_bn: "সার্বিক দিক নির্দেশনা",
        layout_type: "GRID_MEMBERS" as const,
      };
    }
    return g;
  });

  const hasLevel5 = groups.some((g) => g.code === "LEVEL_5");
  if (!hasLevel5) {
    groups = [
      ...groups,
      {
        id: "10000000-0000-4000-8000-000000000005",
        event_id: DEFAULT_EVENT.id,
        code: "LEVEL_5",
        name_bn: "পৃষ্ঠপোষক মণ্ডলী",
        subtitle_bn: "",
        layout_type: "GRID_MEMBERS",
        display_order: 5,
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ];
  }

  return {
    ...committee,
    groups,
  };
}

function formatCanonicalTicketCode(seq: number): string {
  return formatCanonicalTicketNumber(seq);
}

function toLegacyTicketCode(seq: number): string {
  return `SSDUP-${String(seq).padStart(4, "0")}`;
}

function findMockSlotByQrTokenHash(
  state: MockDbState,
  tokenHash: string
): TicketInventoryRecord | undefined {
  const direct = state.ticketInventory.find(
    (inv) => inv.qr_token_hash === tokenHash
  );
  if (direct) return direct;

  // Backward compatibility: pre-migration v1 QR codes derived from SSDUP-0001..0500
  return state.ticketInventory.find(
    (inv) =>
      (inv.qr_key_version ?? 1) === 1 &&
      hashQrToken(
        deriveLegacyUnifiedSlotQrToken(inv.event_id, inv.ticket_seq, 1)
      ) === tokenHash
  );
}

export function reconcileUnified500InventoryInState(
  state: MockDbState
): TicketReconciliationSummary {
  const activeRegistrations = new Map(
    state.registrations
      .filter(
        (r) =>
          r.registration_status !== "REJECTED" &&
          r.registration_status !== "VOID"
      )
      .map((r) => [r.id, r])
  );

  const activeParticipants = state.participants.filter((p) =>
    activeRegistrations.has(p.registration_id)
  );

  if (activeParticipants.length > 500) {
    throw new MockStoreError(
      "INVENTORY_CAP_EXCEEDED",
      `মোট সক্রিয় অংশগ্রহণকারীর সংখ্যা (${activeParticipants.length}) ৫০০ টিকিট সীমা অতিক্রম করেছে। মাইগ্রেশন বাতিল করা হয়েছে।`,
      409
    );
  }

  const now = new Date().toISOString();
  if (!Array.isArray(state.ticketInventory)) {
    state.ticketInventory = [];
  }
  if (!Array.isArray(state.ticketLifecycleLogs)) {
    state.ticketLifecycleLogs = [];
  }

  const bySeq = new Map<number, TicketInventoryRecord>();
  for (const row of state.ticketInventory) {
    bySeq.set(row.ticket_seq, row);
  }

  // 1. Seed all 500 canonical tickets (SSDUP-0001 .. SSDUP-0500) idempotently
  for (let seq = 1; seq <= 500; seq++) {
    if (!bySeq.has(seq)) {
      const code = formatCanonicalTicketCode(seq);
      const tokenSecret = deriveUnifiedSlotQrToken(DEFAULT_EVENT.id, code, 1);
      const row: TicketInventoryRecord = {
        id: crypto.randomUUID(),
        event_id: DEFAULT_EVENT.id,
        ticket_seq: seq,
        ticket_code: code,
        inventory_status: "AVAILABLE",
        sales_channel: null,
        registration_id: null,
        participant_id: null,
        reserved_at: null,
        reserved_until: null,
        sold_at: null,
        cancelled_at: null,
        cancel_reason: "",
        qr_token_hash: hashQrToken(tokenSecret),
        qr_key_version: 1,
        print_count: 0,
        last_printed_at: null,
        legacy_serial: null,
        created_at: now,
        updated_at: now,
      };
      state.ticketInventory.push(row);
      bySeq.set(seq, row);
    }
  }

  state.ticketInventory.sort((a, b) => a.ticket_seq - b.ticket_seq);

  const alreadyAssignedParticipantIds = new Set(
    state.ticketInventory
      .filter((t) => t.participant_id)
      .map((t) => t.participant_id!)
  );

  const qrByParticipant = new Map<string, MockQrTokenRecord>();
  for (const q of state.qrTokens) {
    if (q.status === "ACTIVE") qrByParticipant.set(q.participant_id, q);
  }

  const assignToSlot = (
    p: MockParticipant,
    reg: MockRegistration,
    slot: TicketInventoryRecord,
    reason: string
  ) => {
    const isSold =
      reg.registration_status === "CONFIRMED" ||
      reg.payment_status === "PAID" ||
      reg.payment_status === "FREE";
    const targetStatus: TicketInventoryStatus = isSold ? "SOLD" : "RESERVED";
    const existingQr = qrByParticipant.get(p.id);

    slot.inventory_status = targetStatus;
    slot.sales_channel = reg.channel;
    slot.registration_id = reg.id;
    slot.participant_id = p.id;
    slot.reserved_at = isSold ? null : p.created_at;
    slot.reserved_until = isSold
      ? null
      : new Date(Date.now() + 2880 * 60_000).toISOString();
    slot.sold_at = isSold ? p.created_at : null;
    if (existingQr?.token_hash) {
      slot.qr_token_hash = existingQr.token_hash;
    }
    slot.legacy_serial = p.ticket_serial;
    slot.updated_at = now;

    p.ticket_code = slot.ticket_code;
    p.legacy_ticket_serial = p.ticket_serial;

    alreadyAssignedParticipantIds.add(p.id);
    state.ticketLifecycleLogs.unshift({
      id: crypto.randomUUID(),
      event_id: DEFAULT_EVENT.id,
      ticket_id: slot.id,
      ticket_code: slot.ticket_code,
      previous_status: "AVAILABLE",
      new_status: targetStatus,
      actor_type: "MIGRATION",
      actor_id: null,
      actor_name: "PhaseA-Reconciler",
      reason,
      metadata: {
        participant_id: p.id,
        legacy_serial: p.ticket_serial,
        registration_id: reg.id,
      },
      created_at: now,
    });
  };

  // 2. Map participants with serial 1..500 onto their exact SSDUP-0001..0500 slot
  for (const p of activeParticipants) {
    if (alreadyAssignedParticipantIds.has(p.id)) continue;
    if (p.ticket_serial >= 1 && p.ticket_serial <= 500) {
      const slot = bySeq.get(p.ticket_serial);
      const reg = activeRegistrations.get(p.registration_id)!;
      if (slot && slot.inventory_status === "AVAILABLE") {
        assignToSlot(p, reg, slot, "Legacy 1..500 serial mapped 1:1");
      }
    }
  }

  // 3. Reconcile any participants with legacy serial > 500 (e.g. 501, 502) into lowest free slots
  const reconciledAbove500: TicketReconciliationSummary["reconciled_above_500"] =
    [];
  for (const p of activeParticipants) {
    if (alreadyAssignedParticipantIds.has(p.id)) continue;
    const slot = state.ticketInventory.find(
      (t) => t.inventory_status === "AVAILABLE"
    );
    if (!slot) {
      throw new MockStoreError(
        "INVENTORY_CAP_EXCEEDED",
        "অবশিষ্ট কোনো টিকিট স্লট খালি নেই।",
        409
      );
    }
    const reg = activeRegistrations.get(p.registration_id)!;
    assignToSlot(
      p,
      reg,
      slot,
      `Legacy serial #${p.ticket_serial} reconciled into ${slot.ticket_code}`
    );
    reconciledAbove500.push({
      participant_id: p.id,
      participant_name: p.name,
      legacy_serial: p.ticket_serial,
      assigned_ticket_code: slot.ticket_code,
    });
  }

  const seenCodes = new Set<string>();
  const duplicateCodes: string[] = [];
  const seenHashes = new Set<string>();
  const duplicateQrHashes: string[] = [];

  for (const row of state.ticketInventory) {
    if (seenCodes.has(row.ticket_code)) duplicateCodes.push(row.ticket_code);
    seenCodes.add(row.ticket_code);
    if (seenHashes.has(row.qr_token_hash)) {
      duplicateQrHashes.push(row.qr_token_hash);
    }
    seenHashes.add(row.qr_token_hash);
  }

  return {
    total_inventory_rows: state.ticketInventory.length,
    available_count: state.ticketInventory.filter(
      (t) => t.inventory_status === "AVAILABLE"
    ).length,
    reserved_count: state.ticketInventory.filter(
      (t) => t.inventory_status === "RESERVED"
    ).length,
    sold_count: state.ticketInventory.filter((t) => t.inventory_status === "SOLD")
      .length,
    cancelled_count: state.ticketInventory.filter(
      (t) => t.inventory_status === "CANCELLED"
    ).length,
    preserved_participants: activeParticipants.length,
    reconciled_above_500: reconciledAbove500,
    legacy_voided_serials: [...state.voidedSerials],
    duplicate_codes: duplicateCodes,
    duplicate_qr_hashes: duplicateQrHashes,
    financial_checksum: {
      total_amount_sum: state.registrations.reduce(
        (s, r) => s + r.total_amount,
        0
      ),
      paid_amount_sum: state.registrations.reduce(
        (s, r) => s + r.paid_amount,
        0
      ),
      due_amount_sum: state.registrations.reduce(
        (s, r) => s + r.due_amount,
        0
      ),
    },
  };
}

function normalizeState(raw: Partial<MockDbState>): MockDbState {
  const base = createEmptyState();
  const state: MockDbState = {
    ...base,
    ...raw,
    nextOnlineSerial: raw.nextOnlineSerial ?? 1,
    nextWalkInSerial: raw.nextWalkInSerial ?? 401,
    voidedSerials: raw.voidedSerials ?? [],
    paperSerials: raw.paperSerials ?? {},
    ticketBooks: raw.ticketBooks ?? [],
    cashLedger: raw.cashLedger ?? [],
    cashHandovers: raw.cashHandovers ?? [],
    donations: raw.donations ?? [],
    expenses: raw.expenses ?? [],
    auditLogs: raw.auditLogs ?? [],
    tickets: raw.tickets ?? [],
    qrTokens: raw.qrTokens ?? [],
    printBatches: raw.printBatches ?? [],
    ticketReprints: raw.ticketReprints ?? [],
    landingMedia: raw.landingMedia ?? {
      heroCoverUrl: null,
      galleryItems: null,
    },
    committee: raw.committee?.groups?.length
      ? ensureCommitteeHierarchyV2({
          groups: raw.committee.groups,
          members: raw.committee.members ?? [],
          departments: raw.committee.departments ?? [],
          assignments: raw.committee.assignments ?? [],
        })
      : createDefaultCommitteeSeed(),
    foodActivities: raw.foodActivities?.food_sections?.length
      ? ensureAdultMusicalChair({
          food_sections: raw.foodActivities.food_sections,
          food_items: raw.foodActivities.food_items ?? [],
          games: raw.foodActivities.games ?? [],
          activities: raw.foodActivities.activities ?? [],
          schedule: raw.foodActivities.schedule ?? [],
        })
      : createDefaultFoodActivitiesSeed(),
    buildings: raw.buildings?.length
      ? raw.buildings
      : createDefaultBuildingsSeed(),
    buses: raw.buses ?? [],
    busAllocations: raw.busAllocations ?? [],
    eventCheckins: raw.eventCheckins ?? [],
    ticketInventory: raw.ticketInventory ?? [],
    ticketLifecycleLogs: raw.ticketLifecycleLogs ?? [],
    raffleDraws: raw.raffleDraws ?? [],
    raffleWinners: raw.raffleWinners ?? [],
    rolePermissions: raw.rolePermissions,
    users: raw.users,
  };

  ensureRbacState(state);
  ensurePhase3FinanceState(state);

  if (state.ticketInventory.length < 500) {
    reconcileUnified500InventoryInState(state);
  }

  // Migrate any legacy SSDUP-0xxx codes -> canonical 3-digit string ('001'..'500') safely
  const migrateLegacyCode = (raw: string | null | undefined): string | null => {
    if (!raw) return null;
    const m = /^SSDUP-0*(\d{1,3})$/i.exec(raw.trim());
    if (m) {
      const seq = Number.parseInt(m[1], 10);
      if (seq >= 1 && seq <= 500) return formatCanonicalTicketCode(seq);
    }
    return raw;
  };

  for (const inv of state.ticketInventory) {
    const canonical = formatCanonicalTicketCode(inv.ticket_seq);
    if (inv.ticket_code !== canonical) {
      inv.legacy_ticket_code =
        inv.legacy_ticket_code ??
        (inv.ticket_code?.startsWith("SSDUP-")
          ? inv.ticket_code
          : toLegacyTicketCode(inv.ticket_seq));
      inv.ticket_code = canonical;
    }
    inv.ticket_number = canonical;
    // Keep unassigned AVAILABLE slots synchronized to canonical 3-digit QR identity
    // (old SSDUP-0xxx v1 QRs continue resolving via findMockSlotByQrTokenHash)
    if (inv.inventory_status === "AVAILABLE" && !inv.participant_id) {
      inv.qr_token_hash = hashQrToken(
        deriveUnifiedSlotQrToken(DEFAULT_EVENT.id, canonical, inv.qr_key_version ?? 1)
      );
    }
  }
  for (const p of state.participants) {
    if (p.ticket_code && p.ticket_code.startsWith("SSDUP-")) {
      p.ticket_code = migrateLegacyCode(p.ticket_code);
    }
  }
  for (const l of state.ticketLifecycleLogs) {
    if (l.ticket_code && l.ticket_code.startsWith("SSDUP-")) {
      l.ticket_code = migrateLegacyCode(l.ticket_code) ?? l.ticket_code;
    }
  }
  for (const w of state.raffleWinners || []) {
    if (w.ticket_code && w.ticket_code.startsWith("SSDUP-")) {
      w.ticket_code = migrateLegacyCode(w.ticket_code) ?? w.ticket_code;
    }
  }
  return state;
}

function loadState(): MockDbState {
  if (globalForMock.__ssdupMockState) {
    return globalForMock.__ssdupMockState;
  }
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, "utf8");
      const parsed = normalizeState(JSON.parse(raw) as Partial<MockDbState>);
      globalForMock.__ssdupMockState = parsed;
      return parsed;
    }
  } catch {
    // Fallback to in-memory state
  }
  const initial = createEmptyState();
  globalForMock.__ssdupMockState = initial;
  return initial;
}

function saveState(state: MockDbState): void {
  globalForMock.__ssdupMockState = state;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), "utf8");
  } catch {
    // Safe fallback if read-only filesystem
  }
}

export class MockStoreError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function appendAudit(
  state: MockDbState,
  actor: { type: string; id: string | null; name: string | null },
  action: string,
  entityType: string,
  entityId: string | null,
  details: Record<string, unknown>
) {
  state.auditLogs.unshift({
    id: crypto.randomUUID(),
    actor_type: actor.type,
    actor_id: actor.id,
    actor_name: actor.name,
    action,
    entity_type: entityType,
    entity_id: entityId,
    details,
    created_at: new Date().toISOString(),
  });
}

export function recordMockAuditEvent(
  actor: { type: string; id: string | null; name: string | null },
  action: string,
  entityType: string,
  entityId: string | null,
  details: Record<string, unknown>
): void {
  const state = loadState();
  appendAudit(state, actor, action, entityType, entityId, details);
  saveState(state);
}

function generateTrackingCode(state: MockDbState): string {
  let trackingCode = "";
  do {
    trackingCode = `ANV27-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  } while (state.families.some((f) => f.tracking_code === trackingCode));
  return trackingCode;
}

function hashQrToken(token: string): string {
  return sharedHashQrToken(token);
}

/**
 * Ensures a ticket record exists for any participant, and issues an
 * unpredictable server-side QR token for ALL unified SSDUP-0001..0500 tickets
 * (suppressing QR only for legacy un-migrated >500 serials without ticket_code).
 */
function ensureTicketAndQrForParticipant(
  state: MockDbState,
  participant: MockParticipant,
  channel: RegistrationChannel,
  regStatus: RegistrationStatus
): { ticket: MockTicketRecord; qrToken: MockQrTokenRecord | null; mutated: boolean } {
  let mutated = false;
  const isRevoked = regStatus === "VOID" || regStatus === "REJECTED";
  let ticket = state.tickets.find((t) => t.participant_id === participant.id);

  if (!ticket) {
    ticket = {
      id: crypto.randomUUID(),
      participant_id: participant.id,
      ticket_serial: participant.ticket_serial,
      channel,
      status: isRevoked ? "REVOKED" : "ACTIVE",
      revoked_reason: isRevoked ? "Registration voided or rejected" : null,
      revoked_at: isRevoked ? new Date().toISOString() : null,
      created_at: participant.created_at,
    };
    state.tickets.push(ticket);
    mutated = true;
  }

  // Only legacy >500 serials lacking a canonical SSDUP-0001..0500 ticket_code lack QR
  const isLegacyUnmigratedPaper =
    !participant.ticket_code && participant.ticket_serial > 500;
  if (isLegacyUnmigratedPaper) {
    return { ticket, qrToken: null, mutated };
  }

  const invRow = state.ticketInventory.find(
    (inv) => inv.participant_id === participant.id
  );

  let qrToken = state.qrTokens.find((q) => q.participant_id === participant.id);
  if (!qrToken) {
    let rawSecret = invRow
      ? deriveUnifiedSlotQrToken(
          DEFAULT_EVENT.id,
          invRow.ticket_code,
          invRow.qr_key_version ?? 1
        )
      : `SSDP27.${crypto.randomBytes(24).toString("base64url")}`;
    let tokenHash = hashQrToken(rawSecret);

    // If a previously expired reservation left a REVOKED token with this slot's hash, retire it cleanly
    for (const prevQr of state.qrTokens) {
      if (
        prevQr.token_hash === tokenHash &&
        prevQr.status === "REVOKED" &&
        prevQr.participant_id !== participant.id
      ) {
        prevQr.token_hash = `RETIRED:${prevQr.id}`;
      }
    }

    while (
      state.qrTokens.some((q) => q.token_hash === tokenHash) ||
      state.ticketInventory.some(
        (inv) => inv.participant_id !== participant.id && inv.qr_token_hash === tokenHash
      )
    ) {
      rawSecret = `SSDP27.${crypto.randomBytes(24).toString("base64url")}`;
      tokenHash = hashQrToken(rawSecret);
    }
    qrToken = {
      id: crypto.randomUUID(),
      ticket_id: ticket.id,
      participant_id: participant.id,
      token: rawSecret,
      token_hash: tokenHash,
      status: isRevoked ? "REVOKED" : "ACTIVE",
      revoked_at: isRevoked ? new Date().toISOString() : null,
      created_at: participant.created_at,
    };
    state.qrTokens.push(qrToken);
    mutated = true;
  }

  if (invRow && invRow.qr_token_hash !== qrToken.token_hash) {
    invRow.qr_token_hash = qrToken.token_hash;
    mutated = true;
  }

  return { ticket, qrToken, mutated };
}

function getEffectivePermissionsForMockUser(
  state: MockDbState,
  u: MockUserRecord
): AdminPermission[] {
  if (u.role_code === "SUPER_ADMIN") return [...ALL_PERMISSIONS];
  if (u.permission_mode === "CUSTOM") return u.permissions || [];
  return (
    state.rolePermissions?.[u.role_code]?.permissions ||
    DEFAULT_ROLE_PERMISSIONS[u.role_code] ||
    []
  );
}

function dispatchMockNotification(
  state: MockDbState,
  input: {
    event_type: AdminNotificationEventType;
    title_bn: string;
    message_bn: string;
    related_ticket_code?: string | null;
    related_registration_id?: string | null;
    related_payment_id?: string | null;
    target_url: string;
    event_key: string;
    audience: "FINANCE" | "OPS" | "BOTH";
  }
): void {
  if (!Array.isArray(state.notifications)) {
    state.notifications = [];
  }
  const now = new Date().toISOString();
  const recipientIds: string[] = [];

  for (const u of state.users || []) {
    if (!u.is_active) continue;
    const perms = getEffectivePermissionsForMockUser(state, u);
    const eligible =
      u.role_code === "SUPER_ADMIN" ||
      (input.audience === "FINANCE" && perms.includes("NOTIFICATIONS_FINANCE")) ||
      (input.audience === "OPS" && perms.includes("NOTIFICATIONS_OPS")) ||
      (input.audience === "BOTH" &&
        (perms.includes("NOTIFICATIONS_FINANCE") ||
          perms.includes("NOTIFICATIONS_OPS")));
    if (!eligible) continue;

    const exists = state.notifications.some(
      (n) => n.recipient_user_id === u.id && n.event_key === input.event_key
    );
    if (exists) continue;

    state.notifications.unshift({
      id: crypto.randomUUID(),
      recipient_user_id: u.id,
      event_type: input.event_type,
      title_bn: input.title_bn,
      message_bn: input.message_bn,
      related_ticket_code: input.related_ticket_code ?? null,
      related_registration_id: input.related_registration_id ?? null,
      related_payment_id: input.related_payment_id ?? null,
      target_url: input.target_url,
      event_key: input.event_key,
      read_at: null,
      created_at: now,
    });
    recipientIds.push(u.id);
  }

  if (state.notifications.length > 500) {
    state.notifications = state.notifications.slice(0, 500);
  }

  if (recipientIds.length > 0) {
    emitAdminRealtimePulse({
      type: "NOTIFICATION_CREATED",
      event_type: input.event_type,
      ticket_code: input.related_ticket_code ?? null,
      recipient_user_ids: recipientIds,
    });
  }
}

export function sweepExpiredMockReservations(
  state: MockDbState,
  nowIso = new Date().toISOString()
): { releasedCount: number; expiredRegistrationIds: string[] } {
  const affectedRegIds = new Set<string>();
  let releasedCount = 0;

  for (const slot of state.ticketInventory) {
    if (
      slot.inventory_status === "RESERVED" &&
      slot.registration_id
    ) {
      const reg = state.registrations.find((r) => r.id === slot.registration_id);
      if (!reg) continue;
      const effectiveBookingStatus = deriveBookingStatus(state, reg);
      const hasProtectedPayment = state.payments.some(
        (pm) =>
          pm.registration_id === reg.id &&
          (pm.status === "PENDING_VERIFICATION" || pm.status === "VERIFIED")
      );
      // Critical rule (Section 6.3): NEVER auto-expire PENDING_VERIFICATION or PARTIAL bookings
      if (
        effectiveBookingStatus !== "BOOKED" ||
        reg.payment_status !== "UNPAID" ||
        reg.paid_amount > 0 ||
        hasProtectedPayment
      ) {
        continue;
      }

      const deadline = reg.payment_deadline_at || slot.reserved_until;
      if (!deadline || deadline > nowIso) {
        continue;
      }

      const prevParticipantId = slot.participant_id;
      const prevRegId = slot.registration_id;
      affectedRegIds.add(prevRegId);

      slot.inventory_status = "AVAILABLE";
      slot.sales_channel = null;
      slot.registration_id = null;
      slot.participant_id = null;
      slot.reserved_at = null;
      slot.reserved_until = null;
      slot.updated_at = nowIso;
      releasedCount++;

      if (prevParticipantId) {
        const releasedPart = state.participants.find(
          (pt) => pt.id === prevParticipantId
        );
        if (releasedPart) {
          releasedPart.legacy_ticket_serial =
            releasedPart.legacy_ticket_serial ?? releasedPart.ticket_serial;
          releasedPart.ticket_code = null;
        }
        for (const t of state.tickets) {
          if (t.participant_id === prevParticipantId) {
            t.status = "REVOKED";
            t.revoked_reason = "48H_PAYMENT_DEADLINE_EXPIRED";
            t.revoked_at = nowIso;
          }
        }
        for (const q of state.qrTokens) {
          if (q.participant_id === prevParticipantId) {
            q.status = "REVOKED";
            q.token_hash = `RETIRED:${q.id}`;
            q.revoked_at = nowIso;
          }
        }
      }

      state.ticketLifecycleLogs.unshift({
        id: crypto.randomUUID(),
        event_id: DEFAULT_EVENT.id,
        ticket_id: slot.id,
        ticket_code: slot.ticket_code,
        previous_status: "RESERVED",
        new_status: "AVAILABLE",
        actor_type: "SYSTEM",
        actor_id: null,
        actor_name: "ReservationSweeper",
        reason: "48H_PAYMENT_DEADLINE_EXPIRED",
        metadata: {
          previous_participant_id: prevParticipantId,
          previous_registration_id: prevRegId,
        },
        created_at: nowIso,
      });
    }
  }

  const expiredRegistrationIds: string[] = [];
  for (const regId of affectedRegIds) {
    const reg = state.registrations.find((r) => r.id === regId);
    if (!reg) continue;
    const stillHoldsAny = state.ticketInventory.some(
      (t) =>
        t.registration_id === regId &&
        (t.inventory_status === "RESERVED" || t.inventory_status === "SOLD")
    );
    if (
      !stillHoldsAny &&
      deriveBookingStatus(state, reg) === "BOOKED" &&
      reg.payment_status === "UNPAID" &&
      reg.paid_amount === 0
    ) {
      reg.booking_status = "EXPIRED";
      reg.registration_status = "REJECTED";
      reg.expired_at = nowIso;
      reg.expiry_reason = "48H_PAYMENT_DEADLINE_EXPIRED";
      reg.void_reason = "RESERVATION_EXPIRED";
      expiredRegistrationIds.push(regId);
      appendAudit(
        state,
        { type: "SYSTEM", id: null, name: "ReservationSweeper" },
        "BOOKING_EXPIRED",
        "registrations",
        reg.id,
        {
          module: "TICKET",
          reason: "48H_PAYMENT_DEADLINE_EXPIRED",
          total_amount: reg.total_amount,
        }
      );
      const firstReleasedTicket =
        state.ticketLifecycleLogs.find(
          (l) =>
            l.new_status === "AVAILABLE" &&
            (l.metadata as { previous_registration_id?: string })
              ?.previous_registration_id === reg.id
        )?.ticket_code ?? null;
      dispatchMockNotification(state, {
        event_type: "BOOKING_EXPIRED",
        title_bn: "৪৮ ঘণ্টা মেয়াদোত্তীর্ণ বুকিং রিলিজ",
        message_bn: `${firstReleasedTicket || "অপরিশোধিত"} বুকিংয়ের ৪৮ ঘণ্টা সময় শেষ হওয়ায় টিকিট পুনরায় খালি হয়েছে।`,
        related_ticket_code: firstReleasedTicket,
        related_registration_id: reg.id,
        target_url: "/admin/inventory",
        event_key: `expired:${reg.id}`,
        audience: "OPS",
      });
    }
  }

  if (releasedCount > 0 || expiredRegistrationIds.length > 0) {
    emitAdminRealtimePulse({ type: "INVENTORY_CHANGED" });
  }

  return { releasedCount, expiredRegistrationIds };
}

function reserveOrAssignUnifiedMockTickets(
  state: MockDbState,
  opts: {
    reg: MockRegistration;
    participants: MockParticipant[];
    channel: RegistrationChannel;
    preferredSeqs?: number[];
    actor: { type: string; id: string | null; name: string | null };
    nowIso?: string;
  }
): TicketInventoryRecord[] {
  const now = opts.nowIso ?? new Date().toISOString();
  sweepExpiredMockReservations(state, now);

  const count = opts.participants.length;
  const availableSlots = state.ticketInventory
    .filter((t) => t.inventory_status === "AVAILABLE")
    .sort((a, b) => a.ticket_seq - b.ticket_seq);

  let selectedSlots: TicketInventoryRecord[] = [];
  if (opts.preferredSeqs && opts.preferredSeqs.length > 0) {
    if (opts.preferredSeqs.length !== count) {
      throw new MockStoreError(
        "INVALID_TICKET_SELECTION",
        "প্রতিটি সদস্যের জন্য একটি করে টিকিট নম্বর নির্বাচন করুন।",
        400
      );
    }
    const seqMap = new Map(state.ticketInventory.map((t) => [t.ticket_seq, t]));
    for (const seq of opts.preferredSeqs) {
      if (seq < 1 || seq > 500) {
        throw new MockStoreError(
          "INVALID_TICKET_RANGE",
          `টিকিট নম্বর ${seq} বৈধ সীমার (১–৫০০) বাইরে।`,
          400
        );
      }
      const row = seqMap.get(seq);
      if (!row || row.inventory_status !== "AVAILABLE") {
        throw new MockStoreError(
          "TICKET_UNAVAILABLE",
          `টিকিট ${formatCanonicalTicketCode(seq)} বর্তমানে খালি নেই।`,
          409
        );
      }
      selectedSlots.push(row);
    }
  } else {
    if (availableSlots.length < count) {
      throw new MockStoreError(
        "INVENTORY_EXHAUSTED",
        `দুঃখিত! নির্ধারিত ৫০০টি টিকিটের মধ্যে মাত্র ${availableSlots.length}টি অবশিষ্ট রয়েছে।`,
        409
      );
    }
    selectedSlots = availableSlots.slice(0, count);
  }

  const isSold =
    opts.reg.registration_status === "CONFIRMED" ||
    opts.reg.payment_status === "PAID" ||
    opts.reg.payment_status === "FREE";
  const targetStatus: TicketInventoryStatus = isSold ? "SOLD" : "RESERVED";
  const ttlMinutes = state.reservationTtlMinutes ?? 2880;
  const reservedUntil = isSold
    ? null
    : opts.reg.payment_deadline_at ||
      new Date(Date.parse(now) + ttlMinutes * 60_000).toISOString();
  if (!isSold && !opts.reg.payment_deadline_at) {
    opts.reg.payment_deadline_at = reservedUntil;
  }

  opts.participants.forEach((p, idx) => {
    const slot = selectedSlots[idx];
    slot.inventory_status = targetStatus;
    slot.sales_channel = opts.channel;
    slot.registration_id = opts.reg.id;
    slot.participant_id = p.id;
    slot.reserved_at = isSold ? null : now;
    slot.reserved_until = reservedUntil;
    slot.sold_at = isSold ? now : null;
    slot.cancelled_at = null;
    slot.cancel_reason = "";
    slot.updated_at = now;

    p.ticket_serial = slot.ticket_seq;
    p.ticket_code = slot.ticket_code;

    ensureTicketAndQrForParticipant(
      state,
      p,
      opts.channel,
      opts.reg.registration_status
    );

    state.ticketLifecycleLogs.unshift({
      id: crypto.randomUUID(),
      event_id: DEFAULT_EVENT.id,
      ticket_id: slot.id,
      ticket_code: slot.ticket_code,
      previous_status: "AVAILABLE",
      new_status: targetStatus,
      actor_type: opts.actor.type,
      actor_id: opts.actor.id,
      actor_name: opts.actor.name,
      reason: isSold ? "DIRECT_SALE_ASSIGNMENT" : "RESERVATION_CREATED",
      metadata: {
        channel: opts.channel,
        registration_id: opts.reg.id,
        participant_id: p.id,
        reserved_until: reservedUntil,
      },
      created_at: now,
    });
  });

  return selectedSlots;
}

function confirmTicketsForRegistrationOnSale(
  state: MockDbState,
  reg: MockRegistration,
  actor: { type: string; id: string | null; name: string | null }
): void {
  const now = new Date().toISOString();
  sweepExpiredMockReservations(state, now);

  const regParticipants = state.participants
    .filter((p) => p.registration_id === reg.id)
    .sort((a, b) => a.member_order - b.member_order);

  for (const p of regParticipants) {
    let slot = state.ticketInventory.find((t) => t.participant_id === p.id);

    if (slot && slot.inventory_status === "SOLD") {
      continue;
    }

    if (slot && slot.inventory_status === "RESERVED") {
      slot.inventory_status = "SOLD";
      slot.reserved_at = null;
      slot.reserved_until = null;
      slot.sold_at = now;
      slot.updated_at = now;

      for (const t of state.tickets) {
        if (t.participant_id === p.id) {
          t.status = "ACTIVE";
          t.revoked_reason = null;
          t.revoked_at = null;
        }
      }
      for (const q of state.qrTokens) {
        if (q.participant_id === p.id) {
          q.status = "ACTIVE";
          q.revoked_at = null;
        }
      }

      state.ticketLifecycleLogs.unshift({
        id: crypto.randomUUID(),
        event_id: DEFAULT_EVENT.id,
        ticket_id: slot.id,
        ticket_code: slot.ticket_code,
        previous_status: "RESERVED",
        new_status: "SOLD",
        actor_type: actor.type,
        actor_id: actor.id,
        actor_name: actor.name,
        reason: "PAYMENT_VERIFIED",
        metadata: { registration_id: reg.id, participant_id: p.id },
        created_at: now,
      });
      continue;
    }

    // If reservation previously expired and was released to AVAILABLE, safely re-allocate if stock exists
    slot = state.ticketInventory
      .filter((t) => t.inventory_status === "AVAILABLE")
      .sort((a, b) => a.ticket_seq - b.ticket_seq)[0];

    if (!slot) {
      throw new MockStoreError(
        "INVENTORY_EXHAUSTED_MANUAL_REFUND",
        "রিজার্ভেশন মেয়াদ উত্তীর্ণ হয়েছে এবং ৫০০-টিকিটের কোটা পূর্ণ। অনুগ্রহ করে ম্যানুয়ালি রিফান্ড করুন।",
        409
      );
    }

    slot.inventory_status = "SOLD";
    slot.sales_channel = reg.channel;
    slot.registration_id = reg.id;
    slot.participant_id = p.id;
    slot.reserved_at = null;
    slot.reserved_until = null;
    slot.sold_at = now;
    slot.updated_at = now;

    p.ticket_serial = slot.ticket_seq;
    p.ticket_code = slot.ticket_code;

    for (const t of state.tickets) {
      if (t.participant_id === p.id) {
        t.ticket_serial = slot.ticket_seq;
        t.status = "ACTIVE";
        t.revoked_reason = null;
        t.revoked_at = null;
      }
    }
    for (const q of state.qrTokens) {
      if (q.participant_id === p.id) {
        q.status = "ACTIVE";
        q.revoked_at = null;
        slot.qr_token_hash = q.token_hash;
      }
    }

    state.ticketLifecycleLogs.unshift({
      id: crypto.randomUUID(),
      event_id: DEFAULT_EVENT.id,
      ticket_id: slot.id,
      ticket_code: slot.ticket_code,
      previous_status: "AVAILABLE",
      new_status: "SOLD",
      actor_type: actor.type,
      actor_id: actor.id,
      actor_name: actor.name,
      reason: "RESERVATION_EXPIRED_REALLOCATED",
      metadata: { registration_id: reg.id, participant_id: p.id },
      created_at: now,
    });
  }
}

function cancelInventoryTicketsForRegistration(
  state: MockDbState,
  registrationId: string,
  actor: { type: string; id: string | null; name: string | null },
  reason: string
): void {
  const now = new Date().toISOString();
  for (const slot of state.ticketInventory) {
    if (
      slot.registration_id === registrationId &&
      (slot.inventory_status === "RESERVED" || slot.inventory_status === "SOLD")
    ) {
      const prevStatus = slot.inventory_status;
      slot.inventory_status = "CANCELLED";
      slot.cancelled_at = now;
      slot.cancel_reason = reason;
      slot.reserved_until = null;
      slot.updated_at = now;

      state.ticketLifecycleLogs.unshift({
        id: crypto.randomUUID(),
        event_id: DEFAULT_EVENT.id,
        ticket_id: slot.id,
        ticket_code: slot.ticket_code,
        previous_status: prevStatus,
        new_status: "CANCELLED",
        actor_type: actor.type,
        actor_id: actor.id,
        actor_name: actor.name,
        reason: reason || "CANCELLED",
        metadata: {
          action_type: "TICKET_CANCELLED",
          ticket_uuid: slot.id,
          ticket_number: slot.ticket_code,
          actor_user_id: actor.id,
          actor_role: actor.type,
          reason: reason || "CANCELLED",
          registration_id: registrationId,
          participant_id: slot.participant_id,
        },
        created_at: now,
      });
    }
  }
}

function revokeTicketsForRegistration(
  state: MockDbState,
  registrationId: string,
  reason: string
): void {
  const now = new Date().toISOString();
  const participantIds = new Set(
    state.participants
      .filter((p) => p.registration_id === registrationId)
      .map((p) => p.id)
  );
  for (const t of state.tickets) {
    if (participantIds.has(t.participant_id)) {
      t.status = "REVOKED";
      t.revoked_reason = reason;
      t.revoked_at = now;
    }
  }
  for (const q of state.qrTokens) {
    if (participantIds.has(q.participant_id)) {
      q.status = "REVOKED";
      q.token_hash = `RETIRED:${q.id}`;
      q.token = "";
      q.revoked_at = now;
    }
  }
}

function getPaymentProviderKey(method: PaymentMethod | string): string {
  const m = (method || "").toUpperCase();
  if (m === "BKASH_PRA" || m === "BKASH") return "BKASH";
  return m;
}

function resolvePaymentMethodMaster(
  state: MockDbState,
  methodCode: PaymentMethod | string
): PaymentMethodMasterRecord | null {
  ensurePhase3FinanceState(state);
  const key = getPaymentProviderKey(methodCode);
  return (
    (state.paymentMethods || []).find(
      (pm) => pm.code.toUpperCase() === key || pm.code.toUpperCase() === methodCode.toUpperCase()
    ) ?? null
  );
}

function deriveBookingStatus(
  state: MockDbState,
  reg: MockRegistration
): BookingStatus {
  if (reg.booking_status) return reg.booking_status;
  if (reg.registration_status === "VOID") return "CANCELLED";
  if (reg.registration_status === "REJECTED") {
    return reg.void_reason === "RESERVATION_EXPIRED" ? "EXPIRED" : "CANCELLED";
  }
  if (
    reg.registration_status === "CONFIRMED" ||
    reg.payment_status === "PAID" ||
    reg.payment_status === "FREE"
  ) {
    return "CONFIRMED";
  }
  const hasPending = state.payments.some(
    (p) => p.registration_id === reg.id && p.status === "PENDING_VERIFICATION"
  );
  if (hasPending || reg.payment_status === "PENDING_VERIFICATION") {
    return "PENDING_VERIFICATION";
  }
  return "BOOKED";
}

function isPaymentOverdue(
  p: MockPayment,
  reg: MockRegistration | undefined,
  nowMs = Date.now()
): boolean {
  if (p.status !== "PENDING_VERIFICATION") return false;
  const createdMs = Date.parse(p.created_at);
  if (!Number.isNaN(createdMs) && nowMs - createdMs > 24 * 3600_000) {
    return true;
  }
  if (reg?.payment_deadline_at) {
    const deadlineMs = Date.parse(reg.payment_deadline_at);
    if (!Number.isNaN(deadlineMs) && nowMs > deadlineMs) {
      return true;
    }
  }
  return false;
}

function recalculateRegistrationTotals(
  state: MockDbState,
  reg: MockRegistration
): void {
  if (reg.registration_status === "VOID") {
    reg.payment_status = "VOID";
    reg.booking_status = "CANCELLED";
    return;
  }
  if (reg.booking_status === "EXPIRED") {
    return;
  }
  const regPayments = state.payments.filter(
    (p) => p.registration_id === reg.id
  );
  const verifiedPaid = regPayments
    .filter((p) => p.status === "VERIFIED")
    .reduce((sum, p) => sum + p.amount, 0);

  reg.paid_amount = verifiedPaid;
  reg.due_amount = Math.max(0, reg.total_amount - verifiedPaid);

  const hasPendingVerification = regPayments.some(
    (p) => p.status === "PENDING_VERIFICATION"
  );

  const isCancelledBooking =
    reg.registration_status === "REJECTED" || reg.booking_status === "CANCELLED";

  if (reg.total_amount === 0) {
    reg.payment_status = "FREE";
    if (!isCancelledBooking && reg.registration_status === "PENDING") {
      reg.registration_status = "CONFIRMED";
    }
    if (!isCancelledBooking) {
      reg.booking_status = "CONFIRMED";
    }
  } else if (verifiedPaid >= reg.total_amount) {
    reg.payment_status = "PAID";
    if (!isCancelledBooking && reg.registration_status === "PENDING") {
      reg.registration_status = "CONFIRMED";
    }
    if (!isCancelledBooking) {
      reg.booking_status = "CONFIRMED";
    }
  } else if (hasPendingVerification) {
    reg.payment_status = verifiedPaid > 0 ? "PARTIAL" : "PENDING_VERIFICATION";
    if (!isCancelledBooking) {
      reg.booking_status = "PENDING_VERIFICATION";
    }
  } else if (verifiedPaid > 0) {
    reg.payment_status = "PARTIAL";
    if (!isCancelledBooking) {
      reg.booking_status = "BOOKED";
    }
  } else if (
    regPayments.some((p) => p.status === "REJECTED") &&
    !regPayments.some(
      (p) => p.status === "VERIFIED" || p.status === "PENDING_VERIFICATION"
    )
  ) {
    reg.payment_status = "REJECTED";
    if (!isCancelledBooking) {
      reg.booking_status = "BOOKED";
    }
  } else if (
    regPayments.some((p) => p.status === "REFUNDED") &&
    verifiedPaid === 0
  ) {
    reg.payment_status = "REFUNDED";
    reg.booking_status = "CANCELLED";
  } else {
    reg.payment_status = "UNPAID";
    if (!isCancelledBooking) {
      reg.booking_status = "BOOKED";
    }
  }
}

export function sweepMockExpiredBookings(nowIso = new Date().toISOString()): {
  released_count: number;
  expired_registration_ids: string[];
} {
  const state = loadState();
  const res = sweepExpiredMockReservations(state, nowIso);
  if (res.releasedCount > 0 || res.expiredRegistrationIds.length > 0) {
    saveState(state);
  }
  return {
    released_count: res.releasedCount,
    expired_registration_ids: res.expiredRegistrationIds,
  };
}

export function listMockPaymentMethods(
  includeInactive = false
): PaymentMethodMasterRecord[] {
  const state = loadState();
  ensurePhase3FinanceState(state);
  return [...(state.paymentMethods || [])]
    .filter((pm) => includeInactive || pm.is_active)
    .sort((a, b) => a.display_order - b.display_order);
}

export function createMockPaymentMethod(
  actor: AdminSessionUser,
  input: {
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
  }
): PaymentMethodMasterRecord {
  const state = loadState();
  ensurePhase3FinanceState(state);
  const code = input.code.trim().toUpperCase();
  if (
    (state.paymentMethods || []).some((pm) => pm.code.toUpperCase() === code)
  ) {
    throw new MockStoreError(
      "DUPLICATE_PAYMENT_METHOD",
      `পেমেন্ট কোড "${code}" ইতিপূর্বে তৈরি রয়েছে।`,
      409
    );
  }
  if (
    input.is_active &&
    input.payment_type === "MFS" &&
    (!input.receiving_account_number.trim() || !input.account_holder_name.trim())
  ) {
    throw new MockStoreError(
      "ACCOUNT_INFO_REQUIRED",
      "মোবাইল ব্যাংকিং (MFS) সক্রিয় করতে প্রাপক নম্বর ও হিসাবধারীর নাম দিন।",
      400
    );
  }

  const now = new Date().toISOString();
  const created: PaymentMethodMasterRecord = {
    id: `pm-${crypto.randomUUID().slice(0, 8)}`,
    event_id: DEFAULT_EVENT.id,
    code,
    name_bn: input.name_bn.trim(),
    payment_type: input.payment_type,
    provider_name: input.provider_name.trim(),
    receiving_account_number: input.receiving_account_number.trim(),
    account_holder_name: input.account_holder_name.trim(),
    account_type: input.account_type.trim(),
    instructions_bn: input.instructions_bn.trim(),
    is_active: input.is_active,
    display_order: input.display_order,
    created_at: now,
    updated_at: now,
  };
  state.paymentMethods!.push(created);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "PAYMENT_METHOD_CREATED",
    "payment_methods",
    created.id,
    { module: "FINANCE", code: created.code, is_active: created.is_active }
  );
  saveState(state);
  return created;
}

export function updateMockPaymentMethod(
  actor: AdminSessionUser,
  input: {
    id: string;
    name_bn?: string;
    payment_type?: "CASH" | "MFS" | "BANK" | "OTHER";
    provider_name?: string;
    receiving_account_number?: string;
    account_holder_name?: string;
    account_type?: string;
    instructions_bn?: string;
    is_active?: boolean;
    display_order?: number;
  }
): PaymentMethodMasterRecord {
  const state = loadState();
  ensurePhase3FinanceState(state);
  const pm = (state.paymentMethods || []).find((m) => m.id === input.id);
  if (!pm) {
    throw new MockStoreError("NOT_FOUND", "পেমেন্ট মাধ্যম পাওয়া যায়নি।", 404);
  }

  const nextType = input.payment_type ?? pm.payment_type;
  const nextActive = input.is_active ?? pm.is_active;
  const nextAcct = (
    input.receiving_account_number ?? pm.receiving_account_number
  ).trim();
  const nextHolder = (input.account_holder_name ?? pm.account_holder_name).trim();

  if (nextActive && nextType === "MFS" && (!nextAcct || !nextHolder)) {
    throw new MockStoreError(
      "ACCOUNT_INFO_REQUIRED",
      "সক্রিয় করতে প্রাপক নম্বর এবং হিসাবধারীর নাম অবশ্যই দিতে হবে।",
      400
    );
  }

  const prevSnapshot = {
    receiving_account_number: pm.receiving_account_number,
    account_holder_name: pm.account_holder_name,
    is_active: pm.is_active,
  };

  if (input.name_bn !== undefined) pm.name_bn = input.name_bn.trim();
  if (input.payment_type !== undefined) pm.payment_type = input.payment_type;
  if (input.provider_name !== undefined)
    pm.provider_name = input.provider_name.trim();
  pm.receiving_account_number = nextAcct;
  pm.account_holder_name = nextHolder;
  if (input.account_type !== undefined) pm.account_type = input.account_type.trim();
  if (input.instructions_bn !== undefined)
    pm.instructions_bn = input.instructions_bn.trim();
  pm.is_active = nextActive;
  if (input.display_order !== undefined) pm.display_order = input.display_order;
  pm.updated_at = new Date().toISOString();

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "PAYMENT_METHOD_UPDATED",
    "payment_methods",
    pm.id,
    {
      module: "FINANCE",
      code: pm.code,
      previous: prevSnapshot,
      next: {
        receiving_account_number: pm.receiving_account_number,
        account_holder_name: pm.account_holder_name,
        is_active: pm.is_active,
      },
    }
  );
  saveState(state);
  return pm;
}

// ============================================================================
// PHASE 1 PUBLIC FUNCTIONS (UNCHANGED SIGNATURES & BEHAVIOR)
// ============================================================================

export function getMockPublicEventSummary(): PublicEventSummary {
  const state = loadState();
  const swept = sweepExpiredMockReservations(state);
  if (swept.releasedCount > 0) {
    saveState(state);
  }
  const activeRegs = state.registrations.filter(
    (r) => r.registration_status !== "REJECTED" && r.registration_status !== "VOID"
  );
  const activeRegIds = new Set(activeRegs.map((r) => r.id));
  const activeParticipants = state.participants.filter((p) =>
    activeRegIds.has(p.registration_id)
  );
  const availableUnified = state.ticketInventory.filter(
    (t) => t.inventory_status === "AVAILABLE"
  ).length;

  const bkashPm = resolvePaymentMethodMaster(state, "BKASH");
  const nagadPm = resolvePaymentMethodMaster(state, "NAGAD");

  return {
    event: DEFAULT_EVENT,
    settings: {
      ...DEFAULT_SETTINGS,
      bkash_pra_number:
        bkashPm?.is_active && bkashPm.receiving_account_number
          ? bkashPm.receiving_account_number
          : DEFAULT_SETTINGS.bkash_pra_number,
      nagad_number:
        nagadPm?.is_active && nagadPm.receiving_account_number
          ? nagadPm.receiving_account_number
          : null,
      reservation_ttl_minutes: state.reservationTtlMinutes ?? 2880,
      hero_cover_url:
        state.landingMedia.heroCoverUrl || DEFAULT_SETTINGS.hero_cover_url,
      gallery_items:
        state.landingMedia.galleryItems ?? DEFAULT_SETTINGS.gallery_items,
    },
    fee_structures: DEFAULT_FEE_TIERS,
    stats: {
      total_families: activeRegs.length,
      total_participants: activeParticipants.length,
      remaining_online_serials: availableUnified,
    },
    source: "mock",
  };
}

export function checkMockDuplicatePhone(phone: string): {
  hasDuplicate: boolean;
  count: number;
} {
  const state = loadState();
  const activeRegIds = new Set(
    state.registrations
      .filter(
        (r) => r.registration_status !== "REJECTED" && r.registration_status !== "VOID"
      )
      .map((r) => r.id)
  );
  const matchingFamilies = new Set(
    state.participants
      .filter((p) => activeRegIds.has(p.registration_id) && p.phone === phone)
      .map((p) => p.family_id)
  );

  return {
    hasDuplicate: matchingFamilies.size > 0,
    count: matchingFamilies.size,
  };
}

export function registerMockFamily(
  payload: RegistrationSubmitPayload
): RegistrationResponse {
  const state = loadState();

  const existingReg = state.registrations.find(
    (r) => r.client_request_id === payload.client_request_id
  );
  if (existingReg) {
    const family = state.families.find((f) => f.id === existingReg.family_id)!;
    const participants: RegisteredParticipantSummary[] = state.participants
      .filter((p) => p.registration_id === existingReg.id)
      .sort((a, b) => a.member_order - b.member_order)
      .map((p) => {
        const slot = state.ticketInventory.find(
          (t) => t.participant_id === p.id
        );
        const qr = state.qrTokens.find(
          (q) => q.participant_id === p.id && q.status === "ACTIVE"
        );
        return {
          id: p.id,
          name: p.name,
          age: p.age,
          age_category_code: p.age_category_code,
          age_category_label_bn: p.age_category_label_bn,
          fee_snapshot: p.fee_snapshot,
          food_preference: p.food_preference,
          tshirt_size: p.tshirt_size,
          ticket_serial: slot?.ticket_seq ?? p.ticket_serial,
          ticket_code: (slot?.ticket_code ?? p.ticket_code) || undefined,
          ticket_inventory_status: slot?.inventory_status,
          reserved_until: slot?.reserved_until ?? null,
          qr_token: qr?.token ?? null,
          is_paper_book: false,
          photo_url: null,
          photo_status: p.photo_status ?? "NONE",
        };
      });

    return {
      idempotent_replay: true,
      tracking_code: family.tracking_code,
      family_id: family.id,
      registration_id: existingReg.id,
      building_id: family.building_id,
      building_name_bn: resolveFamilyBuildingDisplay(state, family),
      custom_building_name: family.custom_building_name,
      channel: existingReg.channel,
      booking_status: deriveBookingStatus(state, existingReg),
      payment_deadline_at: existingReg.payment_deadline_at ?? null,
      created_at: existingReg.created_at,
      registration_status: existingReg.registration_status,
      payment_status: existingReg.payment_status,
      total_amount: existingReg.total_amount,
      participants,
      source: "mock",
    };
  }

  const tierMap = new Map(DEFAULT_FEE_TIERS.map((t) => [t.code, t]));
  let totalAmount = 0;
  for (const member of payload.members) {
    const tier = tierMap.get(member.age_category_code);
    if (!tier) {
      throw new MockStoreError(
        "INVALID_AGE_CATEGORY",
        "অবৈধ বয়স ক্যাটাগরি নির্বাচন করা হয়েছে।",
        400
      );
    }
    totalAmount += tier.fee_amount;
  }

  const isDigitalMethod =
    payload.payment.method === "BKASH" ||
    payload.payment.method === "BKASH_PRA" ||
    payload.payment.method === "NAGAD" ||
    payload.payment.method === "ROCKET" ||
    payload.payment.method === "BANK" ||
    payload.payment.method === "OTHER";
  const normalizedTrx = payload.payment.trx_id?.trim().toUpperCase() || "";
  const pmMaster =
    totalAmount > 0
      ? resolvePaymentMethodMaster(state, payload.payment.method)
      : null;

  if (totalAmount > 0 && isDigitalMethod) {
    if (pmMaster && !pmMaster.is_active) {
      throw new MockStoreError(
        "PAYMENT_METHOD_INACTIVE",
        `${pmMaster.name_bn} পেমেন্ট মাধ্যমটি বর্তমানে সক্রিয় নয়। অন্য সক্রিয় মাধ্যম নির্বাচন করুন।`,
        400
      );
    }
    if (
      pmMaster &&
      pmMaster.payment_type === "MFS" &&
      !pmMaster.receiving_account_number.trim()
    ) {
      throw new MockStoreError(
        "PAYMENT_ACCOUNT_NOT_CONFIGURED",
        `${pmMaster.name_bn} প্রাপক নম্বর এখনো সেট করা হয়নি।`,
        400
      );
    }
  }

  const receivingAcctSnapshot =
    pmMaster?.receiving_account_number?.trim() || "";
  const receivingHolderSnapshot =
    pmMaster?.account_holder_name?.trim() || "";
  const providerKey = getPaymentProviderKey(payload.payment.method);

  if (totalAmount > 0 && isDigitalMethod && normalizedTrx) {
    const duplicateTrx = state.payments.some(
      (p) =>
        getPaymentProviderKey(p.method) === providerKey &&
        (p.receiving_account_snapshot || receivingAcctSnapshot) ===
          receivingAcctSnapshot &&
        p.status !== "VOID" &&
        p.status !== "REJECTED" &&
        p.trx_id.trim().toUpperCase() === normalizedTrx
    );
    if (duplicateTrx) {
      appendAudit(
        state,
        { type: "PUBLIC", id: null, name: payload.members[0]?.phone || "PUBLIC" },
        "DUPLICATE_TRX_ATTEMPT",
        "payments",
        null,
        {
          module: "FINANCE",
          method: payload.payment.method,
          receiving_account: receivingAcctSnapshot,
          trx_id: normalizedTrx,
          channel: "ONLINE",
        }
      );
      saveState(state);
      throw new MockStoreError(
        "DUPLICATE_TRX_ID",
        "এই ট্রানজেকশন আইডি (TrxID) দিয়ে ইতিপূর্বে একটি পেমেন্ট জমা দেওয়া হয়েছে।",
        409
      );
    }
  }

  let paymentStatus: PaymentStatus = "UNPAID";
  let registrationStatus: RegistrationStatus = "PENDING";
  let bookingStatus: BookingStatus = "BOOKED";
  if (totalAmount === 0) {
    paymentStatus = "FREE";
    registrationStatus = "CONFIRMED";
    bookingStatus = "CONFIRMED";
  } else if (isDigitalMethod && normalizedTrx) {
    paymentStatus = "PENDING_VERIFICATION";
    registrationStatus = "PENDING";
    bookingStatus = "PENDING_VERIFICATION";
  }

  const now = new Date().toISOString();
  const ttlMinutes = state.reservationTtlMinutes ?? 2880;
  const paymentDeadlineIso =
    totalAmount === 0
      ? null
      : new Date(Date.parse(now) + ttlMinutes * 60_000).toISOString();
  const buildingInfo = resolveBuildingInput(
    state,
    payload.building_id ?? null,
    payload.custom_building_name ?? ""
  );
  const familyId = crypto.randomUUID();
  const registrationId = crypto.randomUUID();
  const trackingCode = generateTrackingCode(state);

  const newFamily: MockFamily = {
    id: familyId,
    event_id: DEFAULT_EVENT.id,
    tracking_code: trackingCode,
    building_id: buildingInfo.building_id,
    custom_building_name: buildingInfo.custom_building_name,
    primary_phone: payload.members[0].phone,
    primary_address: payload.members[0].address,
    total_members: payload.members.length,
    total_fee: totalAmount,
    created_at: now,
  };

  const newReg: MockRegistration = {
    id: registrationId,
    event_id: DEFAULT_EVENT.id,
    family_id: familyId,
    channel: "ONLINE",
    booking_status: bookingStatus,
    payment_deadline_at: paymentDeadlineIso,
    registration_status: registrationStatus,
    payment_status: paymentStatus,
    total_amount: totalAmount,
    paid_amount: 0,
    due_amount: totalAmount,
    client_request_id: payload.client_request_id,
    created_at: now,
  };

  const newParticipants: MockParticipant[] = [];
  const participantsOut: RegisteredParticipantSummary[] = [];

  payload.members.forEach((m, index) => {
    const tier = tierMap.get(m.age_category_code)!;
    const participantId = crypto.randomUUID();

    newParticipants.push({
      id: participantId,
      event_id: DEFAULT_EVENT.id,
      family_id: familyId,
      registration_id: registrationId,
      member_order: index + 1,
      name: m.name,
      age: m.age ?? null,
      age_category_code: tier.code,
      age_category_label_bn: tier.label_bn,
      fee_snapshot: tier.fee_amount,
      food_preference: m.food_preference,
      phone: m.phone,
      address: m.address,
      tshirt_size: m.tshirt_size ?? "NONE",
      special_needs: m.special_needs ?? "",
      remarks: m.remarks ?? "",
      ticket_serial: 0,
      ticket_code: null,
      legacy_ticket_serial: null,
      photo_url: m.photo_url ?? null,
      photo_status: m.photo_url ? "PENDING" : "NONE",
      photo_rejection_reason: "",
      photo_submitted_at: m.photo_url ? now : null,
      photo_reviewed_at: null,
      photo_reviewed_by: null,
      created_at: now,
    });

    participantsOut.push({
      id: participantId,
      name: m.name,
      age: m.age ?? null,
      age_category_code: tier.code,
      age_category_label_bn: tier.label_bn,
      fee_snapshot: tier.fee_amount,
      food_preference: m.food_preference,
      tshirt_size: m.tshirt_size ?? "NONE",
      ticket_serial: 0,
      photo_url: null,
      photo_status: m.photo_url ? "PENDING" : "NONE",
    });
  });

  const reservedSlots = reserveOrAssignUnifiedMockTickets(state, {
    reg: newReg,
    participants: newParticipants,
    channel: "ONLINE",
    actor: { type: "PUBLIC", id: null, name: payload.members[0].name },
    nowIso: now,
  });

  let createdOnlinePayId: string | null = null;
  if (totalAmount > 0 && isDigitalMethod && normalizedTrx) {
    createdOnlinePayId = crypto.randomUUID();
    state.payments.push({
      id: createdOnlinePayId,
      event_id: DEFAULT_EVENT.id,
      registration_id: registrationId,
      family_id: familyId,
      method: providerKey === "BKASH" ? "BKASH" : payload.payment.method,
      amount: payload.payment.amount,
      sender_phone: payload.payment.sender_phone ?? "",
      trx_id: normalizedTrx,
      payment_date:
        payload.payment.payment_date || now.slice(0, 10),
      receipt_no: generateMockReceiptNo(state, now),
      payment_reference: payload.payment.payment_reference || "",
      screenshot_url: payload.payment.screenshot_url ?? null,
      submitted_by_name: payload.members[0]?.name || payload.members[0]?.phone || "অনলাইন নিবন্ধনকারী",
      status: "PENDING_VERIFICATION",
      payment_method_id: pmMaster?.id ?? null,
      receiving_account_snapshot: receivingAcctSnapshot,
      receiving_holder_snapshot: receivingHolderSnapshot,
      verification_history: [],
      created_at: now,
    });
  }

  state.families.push(newFamily);
  state.registrations.push(newReg);
  state.participants.push(...newParticipants);
  for (let i = 0; i < newParticipants.length; i++) {
    const ensured = ensureTicketAndQrForParticipant(
      state,
      newParticipants[i],
      "ONLINE",
      registrationStatus
    );
    const slot = reservedSlots[i];
    participantsOut[i].ticket_serial = slot.ticket_seq;
    participantsOut[i].ticket_code = slot.ticket_code;
    participantsOut[i].ticket_inventory_status = slot.inventory_status;
    participantsOut[i].reserved_until = slot.reserved_until;
    participantsOut[i].qr_token = ensured.qrToken?.token ?? null;
    participantsOut[i].is_paper_book = false;
  }
  const firstCode = reservedSlots[0]?.ticket_code || trackingCode;
  dispatchMockNotification(state, {
    event_type: "ONLINE_BOOKING_CREATED",
    title_bn: "নতুন অনলাইন বুকিং",
    message_bn: `${firstCode} (${payload.members.length}টি টিকিট) — অনলাইনে সংরক্ষিত হয়েছে।`,
    related_ticket_code: reservedSlots[0]?.ticket_code ?? null,
    related_registration_id: registrationId,
    related_payment_id: createdOnlinePayId,
    target_url: `/admin/inventory?ticket=${encodeURIComponent(firstCode)}`,
    event_key: `reg-online:${registrationId}`,
    audience: "OPS",
  });
  if (createdOnlinePayId) {
    dispatchMockNotification(state, {
      event_type: "PAYMENT_SUBMITTED",
      title_bn: "নতুন অনলাইন পেমেন্ট জমা",
      message_bn: `${firstCode}-এর জন্য ৳${payload.payment.amount} (${providerKey}) যাচাইয়ের অপেক্ষায়।`,
      related_ticket_code: reservedSlots[0]?.ticket_code ?? null,
      related_registration_id: registrationId,
      related_payment_id: createdOnlinePayId,
      target_url: "/admin/finance?tab=verify",
      event_key: `pay-submit:${createdOnlinePayId}`,
      audience: "BOTH",
    });
  }
  appendAudit(
    state,
    { type: "PUBLIC", id: null, name: payload.members[0].name },
    "ONLINE_REGISTRATION_CREATED",
    "registrations",
    registrationId,
    {
      tracking_code: trackingCode,
      members: payload.members.length,
      total_amount: totalAmount,
      booking_status: bookingStatus,
      payment_deadline_at: paymentDeadlineIso,
    }
  );
  saveState(state);
  emitAdminRealtimePulse({
    type: "INVENTORY_CHANGED",
    ticket_code: reservedSlots[0]?.ticket_code ?? null,
  });

  return {
    idempotent_replay: false,
    tracking_code: trackingCode,
    family_id: familyId,
    registration_id: registrationId,
    building_id: buildingInfo.building_id,
    building_name_bn: resolveFamilyBuildingDisplay(state, newFamily),
    custom_building_name: buildingInfo.custom_building_name,
    channel: "ONLINE",
    booking_status: bookingStatus,
    payment_deadline_at: paymentDeadlineIso,
    created_at: now,
    registration_status: registrationStatus,
    payment_status: paymentStatus,
    total_amount: totalAmount,
    participants: participantsOut,
    source: "mock",
  };
}

/**
 * Allows a participant with an active 48h BOOKED / UNPAID (or REJECTED-repay)
 * registration to submit bKash/Nagad TrxID online before the deadline expires.
 */
export function submitMockPayLaterPayment(input: {
  booking_ref: string;
  mobile: string;
  method: "BKASH" | "BKASH_PRA" | "NAGAD";
  amount: number;
  sender_phone: string;
  trx_id: string;
  payment_date?: string;
  payment_reference?: string;
  screenshot_url?: string | null;
}): {
  tracking_code: string;
  booking_status: BookingStatus;
  payment_status: PaymentStatus;
  ticket_codes: string[];
  message_bn: string;
} {
  const state = loadState();
  const now = new Date().toISOString();
  sweepExpiredMockReservations(state, now);

  const ref = normalizeDigits(input.booking_ref).trim().toUpperCase();
  const mobile = normalizeBdPhone(input.mobile);

  let family = state.families.find(
    (f) => f.tracking_code.toUpperCase() === ref && f.primary_phone === mobile
  );
  let reg: MockRegistration | undefined;

  if (family) {
    reg = state.registrations.find((r) => r.family_id === family!.id);
  } else {
    const matchedPart = state.participants.find(
      (p) =>
        (p.ticket_code?.toUpperCase() === ref ||
          formatCanonicalTicketCode(p.ticket_serial) === ref) &&
        (p.phone === mobile ||
          state.families.find((f) => f.id === p.family_id)?.primary_phone === mobile)
    );
    if (matchedPart) {
      family = state.families.find((f) => f.id === matchedPart.family_id);
      reg = state.registrations.find((r) => r.id === matchedPart.registration_id);
    }
  }

  if (!family || !reg) {
    throw new MockStoreError(
      "BOOKING_NOT_FOUND",
      "দুঃখিত! প্রদত্ত Booking/Ticket ID ও মোবাইল নম্বর দিয়ে কোনো বুকিং পাওয়া যায়নি।",
      404
    );
  }

  const bookingStatus = deriveBookingStatus(state, reg);
  if (bookingStatus === "EXPIRED") {
    saveState(state);
    throw new MockStoreError(
      "BOOKING_EXPIRED",
      "দুঃখিত! নির্ধারিত সময়ের মধ্যে পেমেন্ট সম্পন্ন না হওয়ায় আপনার বুকিংয়ের মেয়াদ শেষ হয়েছে।",
      409
    );
  }
  if (bookingStatus === "CANCELLED" || reg.registration_status === "VOID") {
    throw new MockStoreError(
      "BOOKING_CANCELLED",
      "এই বুকিংটি বাতিল করা হয়েছে।",
      409
    );
  }
  if (bookingStatus === "CONFIRMED" || reg.due_amount <= 0) {
    throw new MockStoreError(
      "ALREADY_CONFIRMED",
      "এই বুকিংয়ের সম্পূর্ণ পেমেন্ট ইতিপূর্বে অনুমোদিত হয়েছে।",
      409
    );
  }

  const pmMaster = resolvePaymentMethodMaster(state, input.method);
  if (!pmMaster || !pmMaster.is_active || !pmMaster.receiving_account_number.trim()) {
    throw new MockStoreError(
      "PAYMENT_METHOD_INACTIVE",
      "নির্বাচিত পেমেন্ট মাধ্যমটি বর্তমানে সক্রিয় নেই।",
      400
    );
  }

  const normalizedTrx = normalizeDigits(input.trx_id).trim().toUpperCase();
  const providerKey = getPaymentProviderKey(input.method);
  const receivingAcct = pmMaster.receiving_account_number.trim();

  const dupTrx = state.payments.some(
    (p) =>
      getPaymentProviderKey(p.method) === providerKey &&
      (p.receiving_account_snapshot || receivingAcct) === receivingAcct &&
      p.status !== "VOID" &&
      p.status !== "REJECTED" &&
      p.trx_id.trim().toUpperCase() === normalizedTrx
  );
  if (dupTrx) {
    throw new MockStoreError(
      "DUPLICATE_TRX_ID",
      "এই ট্রানজেকশন আইডি (TrxID) দিয়ে ইতিপূর্বে একটি পেমেন্ট জমা দেওয়া হয়েছে।",
      409
    );
  }

  state.payments.push({
    id: crypto.randomUUID(),
    event_id: DEFAULT_EVENT.id,
    registration_id: reg.id,
    family_id: family.id,
    method: providerKey === "BKASH" ? "BKASH" : input.method,
    amount: input.amount,
    sender_phone: normalizeBdPhone(input.sender_phone),
    trx_id: normalizedTrx,
    payment_date: input.payment_date || now.slice(0, 10),
    receipt_no: generateMockReceiptNo(state, now),
    payment_reference: input.payment_reference || "",
    screenshot_url: input.screenshot_url ?? null,
    submitted_by_name:
      state.participants.find((p) => p.registration_id === reg!.id)?.name || mobile,
    status: "PENDING_VERIFICATION",
    payment_method_id: pmMaster.id,
    receiving_account_snapshot: receivingAcct,
    receiving_holder_snapshot: pmMaster.account_holder_name.trim(),
    verification_history: [],
    created_at: now,
  });

  recalculateRegistrationTotals(state, reg);

  const ticketCodes = state.participants
    .filter((p) => p.registration_id === reg!.id)
    .map((p) => p.ticket_code || formatCanonicalTicketCode(p.ticket_serial));
  const latestPay = state.payments[state.payments.length - 1];

  dispatchMockNotification(state, {
    event_type: "PAYMENT_SUBMITTED",
    title_bn: "বকেয়া বুকিংয়ের পেমেন্ট জমা",
    message_bn: `${ticketCodes[0] || family.tracking_code}-এর ৳${input.amount} (${providerKey}) যাচাইয়ের অপেক্ষায়।`,
    related_ticket_code: ticketCodes[0] ?? null,
    related_registration_id: reg.id,
    related_payment_id: latestPay?.id ?? null,
    target_url: "/admin/finance?tab=verify",
    event_key: `pay-later:${latestPay?.id || crypto.randomUUID()}`,
    audience: "BOTH",
  });

  appendAudit(
    state,
    { type: "PUBLIC", id: null, name: mobile },
    "PAY_LATER_PAYMENT_SUBMITTED",
    "payments",
    reg.id,
    {
      module: "FINANCE",
      tracking_code: family.tracking_code,
      method: providerKey,
      trx_id: normalizedTrx,
      amount: input.amount,
      related_ticket_codes: ticketCodes,
    }
  );

  saveState(state);
  emitAdminRealtimePulse({
    type: "INVENTORY_CHANGED",
    ticket_code: ticketCodes[0] ?? null,
  });
  return {
    tracking_code: family.tracking_code,
    booking_status: reg.booking_status || "PENDING_VERIFICATION",
    payment_status: reg.payment_status,
    ticket_codes: ticketCodes,
    message_bn:
      "আপনার পেমেন্টের তথ্য জমা হয়েছে। কোষাধ্যক্ষের যাচাই সম্পন্ন হলে পেমেন্ট নিশ্চিত হবে।",
  };
}

function buildLookupResultForFamily(
  state: MockDbState,
  family: MockFamily,
  reg: MockRegistration
): { result: LookupRegistrationResult; mutated: boolean } {
  let mutated = false;
  const participants = state.participants
    .filter((p) => p.registration_id === reg.id)
    .sort((a, b) => a.member_order - b.member_order)
    .map((p) => {
      const ensured = ensureTicketAndQrForParticipant(
        state,
        p,
        reg.channel,
        reg.registration_status
      );
      if (ensured.mutated) mutated = true;
      const invSlot = state.ticketInventory.find(
        (t) => t.participant_id === p.id
      );
      const isLegacyUnmigratedPaper = !p.ticket_code && p.ticket_serial > 500;
      return {
        id: p.id,
        name: p.name,
        age_category_label_bn: p.age_category_label_bn,
        fee_snapshot: p.fee_snapshot,
        food_preference: p.food_preference,
        tshirt_size: p.tshirt_size,
        ticket_serial: p.ticket_serial,
        ticket_code:
          p.ticket_code ?? invSlot?.ticket_code ?? formatCanonicalTicketCode(p.ticket_serial),
        ticket_inventory_status: invSlot?.inventory_status,
        reserved_until: invSlot?.reserved_until ?? null,
        is_paper_book: isLegacyUnmigratedPaper,
        qr_token:
          isLegacyUnmigratedPaper || ensured.ticket.status === "REVOKED"
            ? null
            : ensured.qrToken?.token ?? null,
        ticket_status: ensured.ticket.status,
        photo_url:
          p.photo_status === "APPROVED" ? p.photo_url ?? null : null,
        photo_status: p.photo_status ?? "NONE",
        photo_rejection_reason:
          p.photo_status === "REJECTED"
            ? p.photo_rejection_reason ?? ""
            : "",
      };
    });

  return {
    mutated,
    result: {
      tracking_code: family.tracking_code,
      channel: reg.channel,
      booking_status: deriveBookingStatus(state, reg),
      payment_deadline_at: reg.payment_deadline_at ?? null,
      expired_at: reg.expired_at ?? null,
      expiry_reason: reg.expiry_reason ?? "",
      total_members: family.total_members,
      total_amount: reg.total_amount,
      paid_amount: reg.paid_amount,
      due_amount: reg.due_amount,
      registration_status: reg.registration_status,
      payment_status: reg.payment_status,
      created_at: reg.created_at,
      participants,
    },
  };
}

export function lookupMockRegistrations(options: {
  trackingCode?: string;
  phone?: string;
}): LookupRegistrationResult[] {
  const state = loadState();
  const code = options.trackingCode?.trim().toUpperCase() || "";
  const phone = options.phone?.trim() || "";

  let matchedFamilies: MockFamily[] = [];
  if (code && phone) {
    matchedFamilies = state.families.filter(
      (f) => f.tracking_code.toUpperCase() === code && f.primary_phone === phone
    );
  } else if (code) {
    matchedFamilies = state.families.filter(
      (f) => f.tracking_code.toUpperCase() === code
    );
  } else if (phone) {
    matchedFamilies = state.families.filter((f) => f.primary_phone === phone);
  }

  let anyMutated = false;
  const results: LookupRegistrationResult[] = [];
  for (const family of matchedFamilies) {
    const reg = state.registrations.find((r) => r.family_id === family.id);
    if (!reg) continue;
    const built = buildLookupResultForFamily(state, family, reg);
    if (built.mutated) anyMutated = true;
    results.push(built.result);
  }
  if (anyMutated) {
    saveState(state);
  }
  return results;
}

export function lookupMockRegistrationStatus(
  trackingCode: string,
  phone: string
): LookupRegistrationResult | null {
  const list = lookupMockRegistrations({ trackingCode, phone });
  return list[0] ?? null;
}

// ============================================================================
// PHASE 2 ADMIN, ASSISTED REGISTRATION, PAPER BOOK & FINANCE FUNCTIONS
// ============================================================================

export function getMockAdminDashboard(
  includeFinance: boolean,
  includeOps = true
): AdminDashboardSummary {
  const state = loadState();
  const activeRegs = state.registrations.filter(
    (r) => r.registration_status !== "REJECTED" && r.registration_status !== "VOID"
  );
  const activeRegIds = new Set(activeRegs.map((r) => r.id));
  const activeParticipants = state.participants.filter((p) =>
    activeRegIds.has(p.registration_id)
  );

  const ageMap = new Map<string, number>();
  for (const tier of DEFAULT_FEE_TIERS) {
    ageMap.set(tier.code, 0);
  }
  const foodBreakdown = { non_veg: 0, veg: 0 };
  const tshirtBreakdown: AdminDashboardSummary["tshirt_breakdown"] = {
    S: 0,
    M: 0,
    L: 0,
    XL: 0,
    XXL: 0,
    NONE: 0,
  };

  for (const p of activeParticipants) {
    ageMap.set(p.age_category_code, (ageMap.get(p.age_category_code) || 0) + 1);
    if (p.food_preference === "আমিষ") foodBreakdown.non_veg += 1;
    else foodBreakdown.veg += 1;
    tshirtBreakdown[p.tshirt_size] = (tshirtBreakdown[p.tshirt_size] || 0) + 1;
  }

  const channelBreakdown: AdminDashboardSummary["channel_breakdown"] = {
    ONLINE: 0,
    COMMITTEE_BOOTH: 0,
    PAPERBOOK: 0,
    ONLINE_SELF: 0,
    BOOTH_DIGITAL: 0,
    WALK_IN: 0,
    OFFLINE_BOOK: 0,
    OFFLINE_PREPRINTED: 0,
  };
  const bookingBreakdown: NonNullable<AdminDashboardSummary["booking_breakdown"]> = {
    BOOKED: 0,
    PENDING_VERIFICATION: 0,
    CONFIRMED: 0,
    EXPIRED: 0,
    CANCELLED: 0,
  };
  for (const r of state.registrations) {
    const bStat = deriveBookingStatus(state, r);
    bookingBreakdown[bStat] = (bookingBreakdown[bStat] || 0) + 1;
  }
  for (const r of activeRegs) {
    channelBreakdown[r.channel] = (channelBreakdown[r.channel] || 0) + 1;
  }

  const voidOnline = state.voidedSerials.filter((s) => s >= 1 && s <= 400).length;
  const usedOnline = Math.max(0, state.nextOnlineSerial - 1 - voidOnline);
  const availableOnline = Math.max(0, 401 - state.nextOnlineSerial);

  const voidWalkIn = state.voidedSerials.filter((s) => s >= 401 && s <= 500).length;
  const usedWalkIn = Math.max(0, state.nextWalkInSerial - 401 - voidWalkIn);
  const availableWalkIn = Math.max(0, 501 - state.nextWalkInSerial);

  const paperEntries = Object.values(state.paperSerials);
  const usedPaper = paperEntries.filter((e) => e.status === "ALLOCATED").length;
  const voidPaper = paperEntries.filter((e) => e.status === "VOID").length;
  const availablePaper = Math.max(0, 500 - usedPaper - voidPaper);

  let financialSummary: AdminDashboardSummary["financial_summary"] = null;
  if (includeFinance) {
    const expiredRegs = state.registrations.filter(
      (r) => deriveBookingStatus(state, r) === "EXPIRED"
    );
    const totalExpiredAmount = expiredRegs.reduce((s, r) => s + r.total_amount, 0);
    const totalBookedAmount = state.registrations
      .filter((r) => r.registration_status !== "VOID" && deriveBookingStatus(state, r) !== "CANCELLED")
      .reduce((s, r) => s + r.total_amount, 0);
    const totalExpected = activeRegs.reduce((s, r) => s + r.total_amount, 0);
    const totalCollected = activeRegs.reduce((s, r) => s + r.paid_amount, 0);
    const totalDue = activeRegs.reduce((s, r) => s + r.due_amount, 0);
    const pendingPayments = state.payments.filter(
      (p) => p.status === "PENDING_VERIFICATION"
    );
    const overdueCount = pendingPayments.filter((p) => {
      const reg = state.registrations.find((r) => r.id === p.registration_id);
      return isPaymentOverdue(p, reg);
    }).length;
    const totalDonationsOnly = state.donations
      .filter(
        (d) =>
          d.status === "ACTIVE" &&
          d.category === "DONATION" &&
          (d.verification_status ?? "VERIFIED") === "VERIFIED"
      )
      .reduce((s, d) => s + d.amount, 0);
    const legacySponsorDonations = state.donations
      .filter(
        (d) =>
          d.status === "ACTIVE" &&
          d.category === "SPONSORSHIP" &&
          (d.verification_status ?? "VERIFIED") === "VERIFIED"
      )
      .reduce((s, d) => s + d.amount, 0);
    const activeSponsors = (state.sponsorships || []).filter(
      (sp) => sp.status === "ACTIVE"
    );
    const totalSponsorCommitted = activeSponsors.reduce(
      (s, sp) => s + sp.committed_amount,
      0
    );
    const totalSponsorReceived =
      legacySponsorDonations +
      activeSponsors.reduce(
        (s, sp) =>
          s +
          (sp.payments || [])
            .filter((pm) => pm.verification_status === "VERIFIED")
            .reduce((ps, pm) => ps + pm.amount, 0),
        0
      );
    const totalOtherIncome = (state.otherIncomes || [])
      .filter((o) => o.status === "ACTIVE" && o.verification_status === "VERIFIED")
      .reduce((s, o) => s + o.amount, 0);
    const totalGrossIncome =
      totalCollected + totalDonationsOnly + totalSponsorReceived + totalOtherIncome;

    const approvedExpensesList = state.expenses.filter(
      (e) =>
        e.status === "ACTIVE" &&
        (e.approval_status === "APPROVED" ||
          e.approval_status === "PAID" ||
          !e.approval_status)
    );
    const totalExpenses = approvedExpensesList.reduce((s, e) => s + e.amount, 0);
    const pendingExpensesList = state.expenses.filter(
      (e) => e.status === "ACTIVE" && e.approval_status === "PENDING"
    );
    const totalCashCollected = state.cashLedger.reduce((s, c) => s + c.amount, 0);
    const totalCashConfirmedHandover = state.cashHandovers
      .filter((h) => h.status === "CONFIRMED")
      .reduce((s, h) => s + h.amount, 0);

    financialSummary = {
      total_booked_amount: totalBookedAmount,
      total_ticket_expected: totalExpected,
      total_ticket_collected: totalCollected,
      total_ticket_due: totalDue,
      total_expired_amount: totalExpiredAmount,
      pending_verification_count: pendingPayments.length,
      pending_verification_amount: pendingPayments.reduce(
        (s, p) => s + p.amount,
        0
      ),
      overdue_verification_count: overdueCount,
      total_donations: totalDonationsOnly,
      total_donations_only: totalDonationsOnly,
      total_sponsorship_committed: totalSponsorCommitted,
      total_sponsorship_received: totalSponsorReceived,
      total_sponsorship_outstanding: Math.max(
        0,
        totalSponsorCommitted - totalSponsorReceived
      ),
      total_other_income: totalOtherIncome,
      total_gross_income: totalGrossIncome,
      total_expenses: totalExpenses,
      total_pending_expenses_count: pendingExpensesList.length,
      total_pending_expenses_amount: pendingExpensesList.reduce(
        (s, e) => s + e.amount,
        0
      ),
      net_surplus_deficit: totalGrossIncome - totalExpenses,
      total_cash_collected: totalCashCollected,
      total_cash_confirmed_handover: totalCashConfirmedHandover,
      total_cash_in_hand: totalCashCollected - totalCashConfirmedHandover,
    };
  }

  return {
    can_view_ops: includeOps,
    can_view_finance: includeFinance,
    total_registrations: includeOps ? activeRegs.length : 0,
    total_families: includeOps ? activeRegs.length : 0,
    total_participants: includeOps ? activeParticipants.length : 0,
    age_breakdown: includeOps
      ? DEFAULT_FEE_TIERS.map((t) => ({
          code: t.code,
          label_bn: t.label_bn,
          count: ageMap.get(t.code) || 0,
        }))
      : [],
    food_breakdown: includeOps ? foodBreakdown : { non_veg: 0, veg: 0 },
    tshirt_breakdown: includeOps
      ? tshirtBreakdown
      : { S: 0, M: 0, L: 0, XL: 0, XXL: 0, NONE: 0 },
    channel_breakdown: includeOps
      ? channelBreakdown
      : {
          ONLINE: 0,
          COMMITTEE_BOOTH: 0,
          PAPERBOOK: 0,
          ONLINE_SELF: 0,
          BOOTH_DIGITAL: 0,
          WALK_IN: 0,
          OFFLINE_BOOK: 0,
          OFFLINE_PREPRINTED: 0,
        },
    booking_breakdown: includeOps
      ? bookingBreakdown
      : {
          BOOKED: 0,
          PENDING_VERIFICATION: 0,
          CONFIRMED: 0,
          EXPIRED: 0,
          CANCELLED: 0,
        },
    serial_pools: includeOps
      ? {
          online_booth: {
            total: 400,
            used: usedOnline,
            available: availableOnline,
            voided: voidOnline,
          },
          walk_in: {
            total: 100,
            used: usedWalkIn,
            available: availableWalkIn,
            voided: voidWalkIn,
          },
          paper_book: {
            total: 500,
            used: usedPaper,
            available: availablePaper,
            voided: voidPaper,
          },
        }
      : {
          online_booth: { total: 400, used: 0, available: 0, voided: 0 },
          walk_in: { total: 100, used: 0, available: 0, voided: 0 },
          paper_book: { total: 500, used: 0, available: 0, voided: 0 },
        },
    financial_summary: financialSummary,
  };
}

function generateMockReceiptNo(state: MockDbState, isoNow = new Date().toISOString()): string {
  const yymmdd = isoNow.slice(2, 10).replace(/-/g, "");
  for (let i = 0; i < 10; i++) {
    const suffix = crypto.randomBytes(3).toString("hex").toUpperCase().slice(0, 5);
    const candidate = `RCP-${yymmdd}-${suffix}`;
    if (!state.payments.some((p) => p.receipt_no === candidate)) {
      return candidate;
    }
  }
  return `RCP-${yymmdd}-${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

function generateMockCashCode(
  prefix: "CSH" | "HND",
  existingCodes: Array<string | null | undefined>,
  isoNow = new Date().toISOString()
): string {
  const yymmdd = isoNow.slice(2, 10).replace(/-/g, "");
  const set = new Set(existingCodes.filter(Boolean) as string[]);
  for (let i = 0; i < 12; i++) {
    const suffix = crypto.randomBytes(3).toString("hex").toUpperCase().slice(0, 5);
    const candidate = `${prefix}-${yymmdd}-${suffix}`;
    if (!set.has(candidate)) return candidate;
  }
  return `${prefix}-${yymmdd}-${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

function appendMockCashLedgerEntry(
  state: MockDbState,
  opts: {
    collector_user_id: string;
    collector_name_bn: string;
    payment_id: string | null;
    tracking_code?: string | null;
    entry_type: "COLLECTION" | "ADJUSTMENT" | "REVERSAL";
    amount: number;
    notes: string;
    created_by_name?: string | null;
    nowIso?: string;
  }
): CashLedgerEntry {
  if (
    opts.entry_type === "COLLECTION" &&
    opts.payment_id &&
    state.cashLedger.some(
      (e) => e.entry_type === "COLLECTION" && e.payment_id === opts.payment_id
    )
  ) {
    throw new MockStoreError(
      "DUPLICATE_COLLECTION",
      "এই পেমেন্টের জন্য নগদ সংগ্রহ ইতিপূর্বে রেকর্ড করা হয়েছে।",
      409
    );
  }

  const now = opts.nowIso || new Date().toISOString();
  const receiptNo = generateMockCashCode(
    "CSH",
    state.cashLedger.map((c) => c.receipt_no),
    now
  );

  const entry: CashLedgerEntry = {
    id: crypto.randomUUID(),
    collector_user_id: opts.collector_user_id,
    collector_name_bn: opts.collector_name_bn,
    payment_id: opts.payment_id,
    tracking_code: opts.tracking_code ?? "ADJUSTMENT",
    receipt_no: receiptNo,
    collection_date: now.slice(0, 10),
    handover_id: null,
    created_by_name: opts.created_by_name ?? opts.collector_name_bn,
    entry_type: opts.entry_type,
    amount: opts.amount,
    notes: opts.notes,
    created_at: now,
  };
  state.cashLedger.unshift(entry);
  return entry;
}

function buildMockEnrichedPaymentRecord(
  state: MockDbState,
  p: MockPayment
): AdminPaymentRecord {
  const family = state.families.find((f) => f.id === p.family_id);
  const reg = state.registrations.find((r) => r.id === p.registration_id);
  const regParts = state.participants
    .filter((pt) => pt.registration_id === p.registration_id)
    .sort((a, b) => a.member_order - b.member_order);
  const linkedTickets: PaymentLinkedTicketInfo[] = regParts.map((pt) => {
    const inv = state.ticketInventory.find((t) => t.participant_id === pt.id);
    return {
      participant_id: pt.id,
      participant_name: pt.name,
      ticket_serial: pt.ticket_serial,
      ticket_code: pt.ticket_code ?? inv?.ticket_code ?? null,
      ticket_inventory_status: inv?.inventory_status,
    };
  });

  return {
    id: p.id,
    registration_id: p.registration_id,
    family_id: p.family_id,
    tracking_code: family?.tracking_code || "",
    primary_name: regParts[0]?.name || "",
    primary_phone: family?.primary_phone || "",
    building_name_bn: family
      ? resolveFamilyBuildingDisplay(state, family)
      : "উল্লেখ নেই",
    channel: reg?.channel,
    order_total_amount: reg?.total_amount ?? 0,
    order_paid_amount: reg?.paid_amount ?? 0,
    order_due_amount: reg?.due_amount ?? 0,
    order_payment_status: reg?.payment_status,
    ticket_count: regParts.length,
    linked_tickets: linkedTickets,
    method: p.method,
    amount: p.amount,
    sender_phone: p.sender_phone,
    trx_id: p.trx_id,
    payment_date: p.payment_date || p.created_at.slice(0, 10),
    receipt_no: p.receipt_no ?? null,
    payment_reference: p.payment_reference ?? "",
    screenshot_url: p.screenshot_url ?? null,
    submitted_by_name:
      p.submitted_by_name ?? p.collected_by_name ?? regParts[0]?.name ?? null,
    status: p.status,
    collected_by_user_id: p.collected_by_user_id,
    collected_by_name: p.collected_by_name,
    verified_by_name: p.verified_by_name,
    verified_at: p.verified_at,
    rejection_reason: p.rejection_reason,
    verification_checklist: p.verification_checklist ?? null,
    verification_history: p.verification_history ?? [],
    payment_method_id: p.payment_method_id ?? null,
    receiving_account_snapshot: p.receiving_account_snapshot ?? "",
    receiving_holder_snapshot: p.receiving_holder_snapshot ?? "",
    overdue_flagged: isPaymentOverdue(p, reg),
    needs_reconciliation: Boolean(p.needs_reconciliation),
    reconciliation_note: p.reconciliation_note || "",
    notes: p.notes,
    created_at: p.created_at,
  };
}

function hydrateAdminRegistration(
  state: MockDbState,
  reg: MockRegistration,
  includeFinance: boolean
): AdminRegistrationRecord {
  const family = state.families.find((f) => f.id === reg.family_id)!;
  const participants = state.participants
    .filter((p) => p.registration_id === reg.id)
    .sort((a, b) => a.member_order - b.member_order);

  const payments: AdminPaymentRecord[] = includeFinance
    ? state.payments
        .filter((p) => p.registration_id === reg.id)
        .map((p) => buildMockEnrichedPaymentRecord(state, p))
    : [];

  return {
    id: reg.id,
    family_id: reg.family_id,
    tracking_code: family.tracking_code,
    building_id: family.building_id ?? null,
    building_name_bn: resolveFamilyBuildingDisplay(state, family),
    custom_building_name: family.custom_building_name ?? "",
    primary_phone: family.primary_phone,
    primary_address: family.primary_address,
    channel: reg.channel,
    canonical_channel: normalizeCanonicalChannel(reg.channel),
    booking_status: deriveBookingStatus(state, reg),
    payment_deadline_at: reg.payment_deadline_at ?? null,
    expired_at: reg.expired_at ?? null,
    expiry_reason: reg.expiry_reason ?? "",
    registration_status: reg.registration_status,
    payment_status: reg.payment_status,
    total_amount: includeFinance ? reg.total_amount : 0,
    paid_amount: includeFinance ? reg.paid_amount : 0,
    due_amount: includeFinance ? reg.due_amount : 0,
    created_by_name: reg.created_by_name,
    void_reason: reg.void_reason,
    created_at: reg.created_at,
    participants: participants.map((p) => {
      const inv = state.ticketInventory.find((t) => t.participant_id === p.id);
      return {
        id: p.id,
        family_id: p.family_id,
        registration_id: p.registration_id,
        member_order: p.member_order,
        name: p.name,
        age: p.age,
        age_category_code: p.age_category_code,
        age_category_label_bn: p.age_category_label_bn,
        fee_snapshot: includeFinance ? p.fee_snapshot : 0,
        food_preference: p.food_preference,
        phone: p.phone,
        address: p.address,
        tshirt_size: p.tshirt_size,
        special_needs: p.special_needs,
        remarks: p.remarks,
        ticket_serial: p.ticket_serial,
        ticket_code: p.ticket_code ?? inv?.ticket_code ?? null,
        legacy_ticket_serial: p.legacy_ticket_serial ?? inv?.legacy_serial ?? null,
        ticket_inventory_status: inv?.inventory_status,
        reserved_until: inv?.reserved_until ?? null,
        photo_url: p.photo_url ?? null,
        photo_status: p.photo_status ?? "NONE",
        photo_rejection_reason: p.photo_rejection_reason ?? "",
        photo_submitted_at: p.photo_submitted_at ?? null,
        photo_reviewed_at: p.photo_reviewed_at ?? null,
        photo_reviewed_by: p.photo_reviewed_by ?? null,
        created_at: p.created_at,
      };
    }),
    payments,
  };
}

export function listMockAdminRegistrations(options: {
  query?: string;
  channel?: string;
  status?: string;
  paymentStatus?: string;
  buildingId?: string;
  photoStatus?: string;
  includeFinance: boolean;
}): AdminRegistrationRecord[] {
  const state = loadState();
  sweepExpiredMockReservations(state);
  const q = options.query?.trim().toLowerCase() || "";

  const hydrated = state.registrations
    .slice()
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((reg) => hydrateAdminRegistration(state, reg, options.includeFinance));

  return hydrated.filter((item) => {
    if (options.channel && options.channel !== "ALL") {
      const targetUpper = options.channel.toUpperCase();
      const canonicalMatch =
        item.canonical_channel === targetUpper || item.channel === targetUpper;
      if (!canonicalMatch) {
        return false;
      }
    }
    if (options.status && options.status !== "ALL") {
      const st = options.status.toUpperCase();
      if (item.booking_status !== st && item.registration_status !== st) {
        return false;
      }
    }
    if (
      options.paymentStatus &&
      options.paymentStatus !== "ALL" &&
      item.payment_status !== options.paymentStatus
    ) {
      return false;
    }
    if (options.photoStatus && options.photoStatus !== "ALL") {
      const hasMatchingPhoto = item.participants.some(
        (p) => (p.photo_status ?? "NONE") === options.photoStatus
      );
      if (!hasMatchingPhoto) return false;
    }
    if (options.buildingId && options.buildingId !== "ALL") {
      if (options.buildingId === "NOT_SPECIFIED") {
        if (item.building_id) return false;
      } else if (item.building_id !== options.buildingId) {
        return false;
      }
    }
    if (q) {
      const matchesTracking = item.tracking_code.toLowerCase().includes(q);
      const matchesPhone = item.primary_phone.includes(q);
      const matchesBuilding =
        item.building_name_bn.toLowerCase().includes(q) ||
        item.custom_building_name.toLowerCase().includes(q);
      const matchesParticipant = item.participants.some(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.phone.includes(q) ||
          (p.ticket_code || "").toLowerCase().includes(q) ||
          String(p.ticket_serial).padStart(3, "0").includes(q)
      );
      if (!matchesTracking && !matchesPhone && !matchesBuilding && !matchesParticipant) {
        return false;
      }
    }
    return true;
  });
}

export function registerMockCommitteeFamily(
  actor: AdminSessionUser,
  input: {
    client_request_id?: string;
    channel: RegistrationChannel;
    building_id?: string | null;
    custom_building_name?: string;
    members: RegistrationMemberInput[];
    preferred_ticket_seqs?: number[];
    paper_serials?: number[];
    payment: {
      method: PaymentMethod;
      amount: number;
      sender_phone?: string;
      trx_id?: string;
      payment_date?: string;
      payment_reference?: string;
      screenshot_url?: string | null;
      notes?: string;
    };
  }
): AdminRegistrationRecord {
  const state = loadState();
  const clientReqId = input.client_request_id?.trim();
  if (clientReqId) {
    const existingReg = state.registrations.find(
      (r) => r.client_request_id === clientReqId
    );
    if (existingReg) {
      return hydrateAdminRegistration(state, existingReg, true);
    }
  }
  const tierMap = new Map(DEFAULT_FEE_TIERS.map((t) => [t.code, t]));

  let totalAmount = 0;
  for (const m of input.members) {
    const tier = tierMap.get(m.age_category_code);
    if (!tier) {
      throw new MockStoreError(
        "INVALID_AGE_CATEGORY",
        "অবৈধ বয়স ক্যাটাগরি নির্বাচন করা হয়েছে।",
        400
      );
    }
    totalAmount += tier.fee_amount;
  }

  const preferredSeqs = input.preferred_ticket_seqs ?? input.paper_serials;
  const normalizedTrx = input.payment.trx_id?.trim().toUpperCase() || "";
  const isDigital =
    input.payment.method === "BKASH" ||
    input.payment.method === "BKASH_PRA" ||
    input.payment.method === "NAGAD" ||
    input.payment.method === "ROCKET" ||
    input.payment.method === "BANK" ||
    input.payment.method === "OTHER";

  const pmMaster =
    input.payment.amount > 0
      ? resolvePaymentMethodMaster(state, input.payment.method)
      : null;

  if (input.payment.amount > 0 && pmMaster && !pmMaster.is_active) {
    throw new MockStoreError(
      "PAYMENT_METHOD_INACTIVE",
      `${pmMaster.name_bn} পেমেন্ট মাধ্যমটি বর্তমানে সক্রিয় নয়।`,
      400
    );
  }
  if (
    input.payment.amount > 0 &&
    pmMaster &&
    pmMaster.payment_type === "MFS" &&
    !pmMaster.receiving_account_number.trim()
  ) {
    throw new MockStoreError(
      "PAYMENT_ACCOUNT_NOT_CONFIGURED",
      `${pmMaster.name_bn} প্রাপক নম্বর এখনো সেট করা হয়নি।`,
      400
    );
  }

  const receivingAcctSnapshot =
    pmMaster?.receiving_account_number?.trim() || "";
  const receivingHolderSnapshot =
    pmMaster?.account_holder_name?.trim() || "";
  const providerKey = getPaymentProviderKey(input.payment.method);

  if (input.payment.amount > 0 && isDigital && normalizedTrx) {
    const duplicate = state.payments.some(
      (p) =>
        getPaymentProviderKey(p.method) === providerKey &&
        (p.receiving_account_snapshot || receivingAcctSnapshot) ===
          receivingAcctSnapshot &&
        p.status !== "VOID" &&
        p.status !== "REJECTED" &&
        p.trx_id.trim().toUpperCase() === normalizedTrx
    );
    if (duplicate) {
      appendAudit(
        state,
        { type: actor.role, id: actor.id, name: actor.name_bn },
        "DUPLICATE_TRX_ATTEMPT",
        "payments",
        null,
        {
          module: "FINANCE",
          method: input.payment.method,
          receiving_account: receivingAcctSnapshot,
          trx_id: normalizedTrx,
          channel: input.channel,
        }
      );
      saveState(state);
      throw new MockStoreError(
        "DUPLICATE_TRX_ID",
        "এই ট্রানজেকশন আইডি (TrxID) ইতিপূর্বে ব্যবহৃত হয়েছে।",
        409
      );
    }
  }

  const now = new Date().toISOString();
  const ttlMinutes = state.reservationTtlMinutes ?? 2880;
  const paymentDeadlineIso =
    totalAmount === 0
      ? null
      : new Date(Date.parse(now) + ttlMinutes * 60_000).toISOString();
  const buildingInfo = resolveBuildingInput(
    state,
    input.building_id ?? null,
    input.custom_building_name ?? ""
  );
  const familyId = crypto.randomUUID();
  const registrationId = crypto.randomUUID();
  const trackingCode = generateTrackingCode(state);

  const family: MockFamily = {
    id: familyId,
    event_id: DEFAULT_EVENT.id,
    tracking_code: trackingCode,
    building_id: buildingInfo.building_id,
    custom_building_name: buildingInfo.custom_building_name,
    primary_phone: input.members[0].phone,
    primary_address: input.members[0].address,
    total_members: input.members.length,
    total_fee: totalAmount,
    created_at: now,
  };

  const reg: MockRegistration = {
    id: registrationId,
    event_id: DEFAULT_EVENT.id,
    family_id: familyId,
    channel: input.channel,
    booking_status: totalAmount === 0 ? "CONFIRMED" : "BOOKED",
    payment_deadline_at: paymentDeadlineIso,
    registration_status: "PENDING",
    payment_status: "UNPAID",
    total_amount: totalAmount,
    paid_amount: 0,
    due_amount: totalAmount,
    client_request_id: `committee-${crypto.randomUUID()}`,
    created_by_user_id: actor.id,
    created_by_name: actor.name_bn,
    created_at: now,
  };

  const createdParticipants: MockParticipant[] = input.members.map((m, index) => {
    const tier = tierMap.get(m.age_category_code)!;
    return {
      id: crypto.randomUUID(),
      event_id: DEFAULT_EVENT.id,
      family_id: familyId,
      registration_id: registrationId,
      member_order: index + 1,
      name: m.name,
      age: m.age ?? null,
      age_category_code: tier.code,
      age_category_label_bn: tier.label_bn,
      fee_snapshot: tier.fee_amount,
      food_preference: m.food_preference,
      phone: m.phone,
      address: m.address,
      tshirt_size: m.tshirt_size ?? "NONE",
      special_needs: m.special_needs ?? "",
      remarks: m.remarks ?? "",
      ticket_serial: 0,
      ticket_code: null,
      legacy_ticket_serial: null,
      photo_url: m.photo_url ?? null,
      photo_status: m.photo_url ? "PENDING" : "NONE",
      photo_rejection_reason: "",
      photo_submitted_at: m.photo_url ? now : null,
      photo_reviewed_at: null,
      photo_reviewed_by: null,
      created_at: now,
    };
  });

  if (totalAmount > 0 && input.payment.amount > 0) {
    const paymentId = crypto.randomUUID();
    const canInstantVerifyCash =
      actor.role === "HISHAB" || actor.role === "SUPER_ADMIN";
    const isInstantConfirmed =
      input.payment.method === "SPONSORED" ||
      (input.payment.method === "CASH" && canInstantVerifyCash);
    const paymentStatus = isInstantConfirmed
      ? "VERIFIED"
      : "PENDING_VERIFICATION";

    state.payments.push({
      id: paymentId,
      event_id: DEFAULT_EVENT.id,
      registration_id: registrationId,
      family_id: familyId,
      method: providerKey === "BKASH" ? "BKASH" : input.payment.method,
      amount: input.payment.amount,
      sender_phone: input.payment.sender_phone ?? "",
      trx_id: normalizedTrx,
      payment_date: input.payment.payment_date || now.slice(0, 10),
      receipt_no: generateMockReceiptNo(state, now),
      payment_reference: input.payment.payment_reference || "",
      screenshot_url: input.payment.screenshot_url ?? null,
      submitted_by_name: actor.name_bn,
      status: paymentStatus,
      collected_by_user_id: actor.id,
      collected_by_name: actor.name_bn,
      verified_by_name: isInstantConfirmed ? actor.name_bn : null,
      verified_at: isInstantConfirmed ? now : null,
      payment_method_id: pmMaster?.id ?? null,
      receiving_account_snapshot: receivingAcctSnapshot,
      receiving_holder_snapshot: receivingHolderSnapshot,
      verification_history: [],
      notes: input.payment.notes || "",
      created_at: now,
    });

    if (input.payment.method === "CASH") {
      appendMockCashLedgerEntry(state, {
        collector_user_id: actor.id,
        collector_name_bn: actor.name_bn,
        payment_id: paymentId,
        tracking_code: trackingCode,
        entry_type: "COLLECTION",
        amount: input.payment.amount,
        notes: `${input.channel} নিবন্ধন নগদ সংগ্রহ (${trackingCode})`,
        created_by_name: actor.name_bn,
        nowIso: now,
      });
    }
  }

  recalculateRegistrationTotals(state, reg);

  // Atomically reserve or assign from unified 500-ticket inventory BEFORE saving registration
  const assignedAdminSlots = reserveOrAssignUnifiedMockTickets(state, {
    reg,
    participants: createdParticipants,
    channel: input.channel,
    preferredSeqs,
    actor: { type: actor.role, id: actor.id, name: actor.name_bn },
    nowIso: now,
  });

  if (clientReqId) {
    reg.client_request_id = clientReqId;
  }
  state.families.push(family);
  state.registrations.push(reg);
  state.participants.push(...createdParticipants);

  const firstAdminCode = assignedAdminSlots[0]?.ticket_code || trackingCode;
  const isPaperSale =
    input.channel === "PAPERBOOK" ||
    input.channel === "OFFLINE_BOOK" ||
    input.channel === "OFFLINE_PREPRINTED";
  dispatchMockNotification(state, {
    event_type: isPaperSale ? "PAPERBOOK_SALE_CREATED" : "BOOTH_BOOKING_CREATED",
    title_bn: isPaperSale ? "নতুন পেপারবুক বিক্রয়" : "নতুন কমিটি বুথ নিবন্ধন",
    message_bn: `${firstAdminCode} (${input.members.length} জন) — ${actor.name_bn}।`,
    related_ticket_code: assignedAdminSlots[0]?.ticket_code ?? null,
    related_registration_id: registrationId,
    related_payment_id:
      reg.payment_status === "PENDING_VERIFICATION"
        ? state.payments[state.payments.length - 1]?.id ?? null
        : null,
    target_url: `/admin/inventory?ticket=${encodeURIComponent(firstAdminCode)}`,
    event_key: `reg-admin:${registrationId}`,
    audience: "OPS",
  });
  if (
    totalAmount > 0 &&
    input.payment.amount > 0 &&
    reg.payment_status === "PENDING_VERIFICATION"
  ) {
    const latestPay = state.payments[state.payments.length - 1];
    dispatchMockNotification(state, {
      event_type: "PAYMENT_VERIFICATION_PENDING",
      title_bn: "পেমেন্ট অনুমোদনের অপেক্ষায়",
      message_bn: `${firstAdminCode}-এর ৳${input.payment.amount} পেমেন্ট হিসাব অনুমোদনের অপেক্ষায়।`,
      related_ticket_code: assignedAdminSlots[0]?.ticket_code ?? null,
      related_registration_id: registrationId,
      related_payment_id: latestPay?.id ?? null,
      target_url: "/admin/finance?tab=verify",
      event_key: `pay-pending:${latestPay?.id || registrationId}`,
      audience: "FINANCE",
    });
  }

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    `ASSISTED_REG_${input.channel}`,
    "registrations",
    registrationId,
    {
      tracking_code: trackingCode,
      channel: input.channel,
      members: input.members.length,
      total_amount: totalAmount,
    }
  );

  saveState(state);
  emitAdminRealtimePulse({
    type: "INVENTORY_CHANGED",
    ticket_code: assignedAdminSlots[0]?.ticket_code ?? null,
  });
  return hydrateAdminRegistration(state, reg, true);
}

export function updateMockRegistrationStatus(
  actor: AdminSessionUser,
  registrationId: string,
  status: "CONFIRMED" | "REJECTED" | "VOID",
  reason: string
): AdminRegistrationRecord {
  if (status === "REJECTED" || status === "VOID") {
    if (actor.role === "HISHAB") {
      throw new MockStoreError(
        "FORBIDDEN",
        "হিসাব (Hishab) রোল থেকে কোনো টিকিট বা নিবন্ধন বাতিল করা অনুমোদিত নয়।",
        403
      );
    }
    if (status === "VOID" && actor.role !== "SUPER_ADMIN") {
      throw new MockStoreError(
        "FORBIDDEN",
        "নিবন্ধন ভয়েড (VOID) করতে সুপার অ্যাডমিনের অনুমতি প্রয়োজন।",
        403
      );
    }
    if (!canCancelTicket(actor)) {
      throw new MockStoreError(
        "FORBIDDEN",
        "টিকিট বা নিবন্ধন বাতিল করার অনুমতি আপনার নেই।",
        403
      );
    }
  }

  const state = loadState();
  const reg = state.registrations.find((r) => r.id === registrationId);
  if (!reg) {
    throw new MockStoreError("NOT_FOUND", "নিবন্ধনটি পাওয়া যায়নি।", 404);
  }

  const prevStatus = reg.registration_status;
  reg.registration_status = status;
  if (status === "VOID" || status === "REJECTED") {
    reg.booking_status = "CANCELLED";
  }
  if (reason) {
    reg.void_reason = reason;
  }

  if (status === "VOID") {
    reg.payment_status = "VOID";
    revokeTicketsForRegistration(state, reg.id, reason || "VOID");
    cancelInventoryTicketsForRegistration(
      state,
      reg.id,
      { type: actor.role, id: actor.id, name: actor.name_bn },
      reason || "VOID"
    );
    const regParticipants = state.participants.filter(
      (p) => p.registration_id === reg.id
    );
    for (const p of regParticipants) {
      if (!state.voidedSerials.includes(p.ticket_serial)) {
        state.voidedSerials.push(p.ticket_serial);
      }
      if (p.ticket_serial >= 501 && p.ticket_serial <= 1000) {
        state.paperSerials[p.ticket_serial] = {
          status: "VOID",
          participant_id: p.id,
          void_reason: reason,
        };
      }
    }
  } else {
    if (status === "REJECTED") {
      revokeTicketsForRegistration(state, reg.id, reason || "REJECTED");
      cancelInventoryTicketsForRegistration(
        state,
        reg.id,
        { type: actor.role, id: actor.id, name: actor.name_bn },
        reason || "REJECTED"
      );
    } else if (status === "CONFIRMED") {
      confirmTicketsForRegistrationOnSale(state, reg, {
        type: actor.role,
        id: actor.id,
        name: actor.name_bn,
      });
    }
    recalculateRegistrationTotals(state, reg);
  }

  if (status === "VOID" || status === "REJECTED") {
    const firstCode =
      state.participants.find((p) => p.registration_id === reg.id)?.ticket_code || null;
    dispatchMockNotification(state, {
      event_type: "TICKET_CANCELLED",
      title_bn: "টিকিট ও নিবন্ধন বাতিল",
      message_bn: `${firstCode || reg.id} বাতিল করা হয়েছে (${reason || status})।`,
      related_ticket_code: firstCode,
      related_registration_id: reg.id,
      target_url: "/admin/inventory",
      event_key: `reg-cancel:${reg.id}:${status}`,
      audience: "OPS",
    });
  }

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    `REGISTRATION_STATUS_${status}`,
    "registrations",
    reg.id,
    { previous_status: prevStatus, new_status: status, reason }
  );

  saveState(state);
  emitAdminRealtimePulse({ type: "INVENTORY_CHANGED" });
  return hydrateAdminRegistration(state, reg, true);
}

export function recordMockPaymentOnRegistration(
  actor: AdminSessionUser,
  input: {
    registration_id: string;
    method: PaymentMethod;
    amount: number;
    sender_phone?: string;
    trx_id?: string;
    payment_date?: string;
    payment_reference?: string;
    screenshot_url?: string | null;
    notes?: string;
  }
): AdminRegistrationRecord {
  const state = loadState();
  const reg = state.registrations.find((r) => r.id === input.registration_id);
  if (!reg) {
    throw new MockStoreError("NOT_FOUND", "নিবন্ধনটি পাওয়া যায়নি।", 404);
  }
  if (reg.registration_status === "VOID") {
    throw new MockStoreError(
      "REGISTRATION_VOID",
      "ভয়েডকৃত নিবন্ধনে পেমেন্ট যোগ করা যাবে না।",
      400
    );
  }

  const family = state.families.find((f) => f.id === reg.family_id)!;
  const normalizedTrx = input.trx_id?.trim().toUpperCase() || "";
  const isDigital =
    input.method === "BKASH" ||
    input.method === "BKASH_PRA" ||
    input.method === "NAGAD" ||
    input.method === "ROCKET" ||
    input.method === "BANK" ||
    input.method === "OTHER";

  const pmMaster = resolvePaymentMethodMaster(state, input.method);
  if (pmMaster && !pmMaster.is_active) {
    throw new MockStoreError(
      "PAYMENT_METHOD_INACTIVE",
      `${pmMaster.name_bn} পেমেন্ট মাধ্যমটি বর্তমানে সক্রিয় নয়।`,
      400
    );
  }
  const receivingAcctSnapshot = pmMaster?.receiving_account_number?.trim() || "";
  const receivingHolderSnapshot = pmMaster?.account_holder_name?.trim() || "";
  const providerKey = getPaymentProviderKey(input.method);

  if (isDigital && normalizedTrx) {
    const duplicate = state.payments.some(
      (p) =>
        getPaymentProviderKey(p.method) === providerKey &&
        (p.receiving_account_snapshot || receivingAcctSnapshot) ===
          receivingAcctSnapshot &&
        p.status !== "VOID" &&
        p.status !== "REJECTED" &&
        p.trx_id.trim().toUpperCase() === normalizedTrx
    );
    if (duplicate) {
      appendAudit(
        state,
        { type: actor.role, id: actor.id, name: actor.name_bn },
        "DUPLICATE_TRX_ATTEMPT",
        "payments",
        null,
        {
          module: "FINANCE",
          tracking_code: family.tracking_code,
          method: input.method,
          receiving_account: receivingAcctSnapshot,
          trx_id: normalizedTrx,
        }
      );
      saveState(state);
      throw new MockStoreError(
        "DUPLICATE_TRX_ID",
        "এই ট্রানজেকশন আইডি (TrxID) ইতিপূর্বে ব্যবহৃত হয়েছে।",
        409
      );
    }
  }

  const now = new Date().toISOString();
  const paymentId = crypto.randomUUID();
  const canInstantVerifyCash =
    actor.role === "HISHAB" || actor.role === "SUPER_ADMIN";
  const isInstantConfirmed =
    input.method === "SPONSORED" ||
    (input.method === "CASH" && canInstantVerifyCash);
  const receiptNo = generateMockReceiptNo(state, now);

  state.payments.push({
    id: paymentId,
    event_id: DEFAULT_EVENT.id,
    registration_id: reg.id,
    family_id: reg.family_id,
    method: providerKey === "BKASH" ? "BKASH" : input.method,
    amount: input.amount,
    sender_phone: input.sender_phone ?? "",
    trx_id: normalizedTrx,
    payment_date: input.payment_date || now.slice(0, 10),
    receipt_no: receiptNo,
    payment_reference: input.payment_reference || "",
    screenshot_url: input.screenshot_url ?? null,
    submitted_by_name: actor.name_bn,
    status: isInstantConfirmed ? "VERIFIED" : "PENDING_VERIFICATION",
    collected_by_user_id: actor.id,
    collected_by_name: actor.name_bn,
    verified_by_name: isInstantConfirmed ? actor.name_bn : null,
    verified_at: isInstantConfirmed ? now : null,
    payment_method_id: pmMaster?.id ?? null,
    receiving_account_snapshot: receivingAcctSnapshot,
    receiving_holder_snapshot: receivingHolderSnapshot,
    verification_history: [],
    notes: input.notes || "",
    created_at: now,
  });

  if (input.method === "CASH") {
    appendMockCashLedgerEntry(state, {
      collector_user_id: actor.id,
      collector_name_bn: actor.name_bn,
      payment_id: paymentId,
      tracking_code: family.tracking_code,
      entry_type: "COLLECTION",
      amount: input.amount,
      notes: `বকেয়া/আংশিক নগদ সংগ্রহ (${family.tracking_code} • ${receiptNo})`,
      created_by_name: actor.name_bn,
      nowIso: now,
    });
  }

  recalculateRegistrationTotals(state, reg);
  if (
    reg.registration_status === "CONFIRMED" ||
    reg.payment_status === "PAID" ||
    reg.payment_status === "FREE"
  ) {
    confirmTicketsForRegistrationOnSale(state, reg, {
      type: actor.role,
      id: actor.id,
      name: actor.name_bn,
    });
  }
  const linkedTicketCodes = state.participants
    .filter((pt) => pt.registration_id === reg.id && pt.ticket_code)
    .map((pt) => pt.ticket_code as string);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "PAYMENT_RECORDED",
    "payments",
    paymentId,
    {
      module: "FINANCE",
      tracking_code: family.tracking_code,
      receipt_no: receiptNo,
      related_ticket_codes: linkedTicketCodes,
      method: input.method,
      amount: input.amount,
      trx_id: normalizedTrx || null,
    }
  );

  saveState(state);
  return hydrateAdminRegistration(state, reg, true);
}

export function listMockPayments(statusFilter?: string): AdminPaymentRecord[] {
  const state = loadState();
  return state.payments
    .filter((p) => !statusFilter || statusFilter === "ALL" || p.status === statusFilter)
    .slice()
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((p) => buildMockEnrichedPaymentRecord(state, p));
}

export function verifyMockPayment(
  actor: AdminSessionUser,
  paymentId: string,
  decision: "VERIFIED" | "REJECTED",
  reason: string,
  checklist?: PaymentVerificationChecklist
): AdminPaymentRecord {
  const state = loadState();
  const payment = state.payments.find((p) => p.id === paymentId);
  if (!payment) {
    throw new MockStoreError("NOT_FOUND", "পেমেন্ট রেকর্ডটি পাওয়া যায়নি।", 404);
  }
  if (payment.status !== "PENDING_VERIFICATION") {
    throw new MockStoreError(
      "ALREADY_PROCESSED",
      "এই পেমেন্টটি ইতিপূর্বে যাচাই বা নিষ্পত্তি করা হয়েছে।",
      409
    );
  }

  const normalizedTrx = payment.trx_id.trim().toUpperCase();
  const providerKey = getPaymentProviderKey(payment.method);
  const acctSnapshot = payment.receiving_account_snapshot || "";
  if (
    decision === "VERIFIED" &&
    normalizedTrx &&
    payment.method !== "CASH" &&
    payment.method !== "SPONSORED"
  ) {
    const dupVerified = state.payments.some(
      (other) =>
        other.id !== payment.id &&
        getPaymentProviderKey(other.method) === providerKey &&
        (other.receiving_account_snapshot || "") === acctSnapshot &&
        other.status === "VERIFIED" &&
        other.trx_id.trim().toUpperCase() === normalizedTrx
    );
    if (dupVerified) {
      throw new MockStoreError(
        "DUPLICATE_TRX_ID",
        "এই ট্রানজেকশন আইডি (TrxID) ইতিপূর্বে অন্য অনুমোদিত পেমেন্টে ব্যবহৃত হয়েছে।",
        409
      );
    }
  }

  const prevStatus = payment.status;
  const now = new Date().toISOString();
  payment.status = decision;
  payment.verified_by_name = actor.name_bn;
  payment.verified_at = now;
  if (decision === "REJECTED") {
    payment.rejection_reason = reason;
  } else if (checklist) {
    payment.verification_checklist = checklist;
  }
  payment.verification_history = payment.verification_history ?? [];
  payment.verification_history.unshift({
    id: crypto.randomUUID(),
    decision,
    reason: reason || null,
    checklist_json: checklist ?? null,
    verified_by_name: actor.name_bn,
    created_at: now,
  });

  const reg = state.registrations.find((r) => r.id === payment.registration_id);
  const wasReleasedOrCancelled = Boolean(
    reg &&
      (reg.booking_status === "CANCELLED" ||
        reg.booking_status === "EXPIRED" ||
        reg.registration_status === "REJECTED" ||
        reg.registration_status === "VOID")
  );
  if (reg) {
    recalculateRegistrationTotals(state, reg);
    if (decision === "VERIFIED" && wasReleasedOrCancelled) {
      // Section 4 Payment Safety: NEVER silently issue/sell a ticket on a released booking
      payment.needs_reconciliation = true;
      payment.reconciliation_note =
        "রিলিজ/বাতিল হওয়া বুকিংয়ের বিপরীতে পেমেন্ট যাচাই হয়েছে — স্বয়ংক্রিয়ভাবে কোনো টিকিট ইস্যু হয়নি; ম্যানুয়াল রিফান্ড বা সমন্বয় প্রয়োজন।";
    } else if (
      decision === "VERIFIED" &&
      (reg.registration_status === "CONFIRMED" ||
        reg.payment_status === "PAID" ||
        reg.payment_status === "FREE")
    ) {
      confirmTicketsForRegistrationOnSale(state, reg, {
        type: actor.role,
        id: actor.id,
        name: actor.name_bn,
      });
    }
  }

  const linkedTicketCodes = state.participants
    .filter((pt) => pt.registration_id === payment.registration_id && pt.ticket_code)
    .map((pt) => pt.ticket_code as string);

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    decision === "VERIFIED" && wasReleasedOrCancelled
      ? "PAYMENT_VERIFIED_RECONCILIATION_REQUIRED"
      : `PAYMENT_${decision}`,
    "payments",
    payment.id,
    {
      module: "FINANCE",
      previous_status: prevStatus,
      new_status: decision,
      needs_reconciliation: decision === "VERIFIED" && wasReleasedOrCancelled,
      trx_id: payment.trx_id,
      amount: payment.amount,
      decision,
      reason: reason || null,
      checklist: checklist ?? null,
      related_ticket_codes: linkedTicketCodes,
    }
  );

  if (decision === "VERIFIED" && wasReleasedOrCancelled) {
    dispatchMockNotification(state, {
      event_type: "PAYMENT_APPROVED",
      title_bn: "রিলিজ হওয়া বুকিংয়ে পেমেন্ট যাচাই — রিকনসিলিয়েশন প্রয়োজন",
      message_bn: `৳${payment.amount} পেমেন্ট যাচাই হয়েছে, তবে টিকিট আগেই রিলিজ থাকায় নতুন টিকিট ইস্যু হয়নি।`,
      related_registration_id: payment.registration_id,
      related_payment_id: payment.id,
      target_url: "/admin/finance?tab=verify",
      event_key: `pay-recon:${payment.id}`,
      audience: "BOTH",
    });
  } else {
    dispatchMockNotification(state, {
      event_type: decision === "VERIFIED" ? "PAYMENT_APPROVED" : "PAYMENT_REJECTED",
      title_bn: decision === "VERIFIED" ? "পেমেন্ট অনুমোদিত" : "পেমেন্ট প্রত্যাখ্যাত",
      message_bn: `${linkedTicketCodes[0] || "টিকিট"}-এর ৳${payment.amount} পেমেন্ট ${
        decision === "VERIFIED" ? "অনুমোদন করেছেন" : "বাতিল করেছেন"
      } ${actor.name_bn}।`,
      related_ticket_code: linkedTicketCodes[0] ?? null,
      related_registration_id: payment.registration_id,
      related_payment_id: payment.id,
      target_url: `/admin/inventory?ticket=${encodeURIComponent(linkedTicketCodes[0] || "")}`,
      event_key: `pay-decided:${payment.id}:${decision}:${now}`,
      audience: "FINANCE",
    });
  }

  saveState(state);
  emitAdminRealtimePulse({
    type: "INVENTORY_CHANGED",
    ticket_code: linkedTicketCodes[0] ?? null,
  });
  return listMockPayments().find((p) => p.id === payment.id)!;
}

export function reverseOrVoidMockPayment(
  actor: AdminSessionUser,
  paymentId: string,
  actionType: "VOID" | "REFUNDED",
  reason: string
): AdminPaymentRecord {
  const state = loadState();
  const payment = state.payments.find((p) => p.id === paymentId);
  if (!payment) {
    throw new MockStoreError("NOT_FOUND", "পেমেন্ট রেকর্ডটি পাওয়া যায়নি।", 404);
  }
  if (payment.status === "VOID" || payment.status === "REFUNDED") {
    throw new MockStoreError(
      "ALREADY_REVERSED",
      "এই পেমেন্টটি ইতিপূর্বে ভয়েড বা রিফান্ড করা হয়েছে।",
      409
    );
  }

  const prevStatus = payment.status;
  payment.status = actionType;
  payment.rejection_reason = reason;

  if (payment.method === "CASH" && prevStatus === "VERIFIED") {
    const family = state.families.find((f) => f.id === payment.family_id);
    appendMockCashLedgerEntry(state, {
      collector_user_id: payment.collected_by_user_id || actor.id,
      collector_name_bn: payment.collected_by_name || actor.name_bn,
      payment_id: payment.id,
      tracking_code: family?.tracking_code || null,
      entry_type: "REVERSAL",
      amount: -payment.amount,
      notes: `${actionType}: ${reason}`,
      created_by_name: actor.name_bn,
    });
  }

  const reg = state.registrations.find((r) => r.id === payment.registration_id);
  if (reg) {
    recalculateRegistrationTotals(state, reg);
    if (
      reg.payment_status === "REFUNDED" ||
      (actionType === "VOID" && reg.paid_amount === 0)
    ) {
      cancelInventoryTicketsForRegistration(
        state,
        reg.id,
        { type: actor.role, id: actor.id, name: actor.name_bn },
        `${actionType}: ${reason}`
      );
      revokeTicketsForRegistration(state, reg.id, reason);
    }
  }

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    `PAYMENT_${actionType}`,
    "payments",
    payment.id,
    { previous_status: prevStatus, amount: payment.amount, reason }
  );

  dispatchMockNotification(state, {
    event_type: "PAYMENT_REJECTED",
    title_bn: actionType === "REFUNDED" ? "পেমেন্ট রিফান্ড হয়েছে" : "পেমেন্ট ভয়েড করা হয়েছে",
    message_bn: `৳${payment.amount} পেমেন্ট ${actionType} করেছেন ${actor.name_bn} (${reason || ""})।`,
    related_registration_id: payment.registration_id,
    related_payment_id: payment.id,
    target_url: "/admin/finance",
    event_key: `pay-rev:${payment.id}:${actionType}`,
    audience: "FINANCE",
  });

  saveState(state);
  emitAdminRealtimePulse({ type: "INVENTORY_CHANGED" });
  return listMockPayments().find((p) => p.id === payment.id)!;
}

function buildMockEnrichedCashLedgerEntry(
  state: MockDbState,
  entry: CashLedgerEntry
): CashLedgerEntry {
  const pay = entry.payment_id
    ? state.payments.find((p) => p.id === entry.payment_id)
    : undefined;
  const reg = pay
    ? state.registrations.find((r) => r.id === pay.registration_id)
    : undefined;
  const fam = pay
    ? state.families.find((f) => f.id === pay.family_id)
    : entry.tracking_code
      ? state.families.find((f) => f.tracking_code === entry.tracking_code)
      : undefined;
  const regParts = reg
    ? state.participants
        .filter((pt) => pt.registration_id === reg.id)
        .sort((a, b) => a.member_order - b.member_order)
    : [];
  const linkedTickets: PaymentLinkedTicketInfo[] = regParts.map((pt) => {
    const inv = state.ticketInventory.find((t) => t.participant_id === pt.id);
    return {
      participant_id: pt.id,
      participant_name: pt.name,
      ticket_serial: pt.ticket_serial,
      ticket_code: pt.ticket_code ?? inv?.ticket_code ?? null,
      ticket_inventory_status: inv?.inventory_status,
    };
  });

  return {
    ...entry,
    tracking_code: fam?.tracking_code || entry.tracking_code || "ADJUSTMENT",
    receipt_no: pay?.receipt_no || entry.receipt_no || null,
    collection_date: entry.collection_date || entry.created_at.slice(0, 10),
    handover_id: entry.handover_id ?? null,
    order_id: reg?.id ?? null,
    building_name_bn: fam
      ? resolveFamilyBuildingDisplay(state, fam)
      : "—",
    primary_name: regParts[0]?.name || "",
    ticket_count: regParts.length,
    linked_tickets: linkedTickets,
    created_by_name: entry.created_by_name ?? entry.collector_name_bn,
  };
}

function buildMockEnrichedHandover(
  state: MockDbState,
  h: CashHandoverRecord
): CashHandoverRecord {
  const linkedIds = h.linked_collection_ids || [];
  const linkedEntries = state.cashLedger.filter(
    (e) => e.handover_id === h.id || linkedIds.includes(e.id)
  );
  const ticketCodes = new Set<string>();
  for (const entry of linkedEntries) {
    const enriched = buildMockEnrichedCashLedgerEntry(state, entry);
    for (const lt of enriched.linked_tickets || []) {
      if (lt.ticket_code) ticketCodes.add(lt.ticket_code);
    }
  }
  return {
    ...h,
    handover_code: h.handover_code || `HND-${h.id.slice(0, 6).toUpperCase()}`,
    expected_amount: h.expected_amount ?? h.amount,
    variance_amount: h.variance_amount ?? 0,
    variance_reason: h.variance_reason ?? "",
    period_start: h.period_start ?? null,
    period_end: h.period_end ?? null,
    supporting_doc_url: h.supporting_doc_url ?? null,
    linked_collection_ids: linkedIds,
    linked_tickets_summary: Array.from(ticketCodes).sort(),
  };
}

export function getMockCashLedgerData(scopeCollectorUserId?: string): {
  entries: CashLedgerEntry[];
  collectorBalances: CollectorBalanceSummary[];
  handovers: CashHandoverRecord[];
  is_scoped_to_self?: boolean;
} {
  const state = loadState();
  const collectorMap = new Map<string, CollectorBalanceSummary>();

  const scopedEntriesRaw = scopeCollectorUserId
    ? state.cashLedger.filter((e) => e.collector_user_id === scopeCollectorUserId)
    : state.cashLedger;
  const scopedHandoversRaw = scopeCollectorUserId
    ? state.cashHandovers.filter((h) => h.from_user_id === scopeCollectorUserId)
    : state.cashHandovers;

  for (const entry of scopedEntriesRaw) {
    const existing = collectorMap.get(entry.collector_user_id) || {
      collector_user_id: entry.collector_user_id,
      collector_name_bn: entry.collector_name_bn,
      opening_balance: 0,
      total_collected: 0,
      approved_adjustments: 0,
      total_handed_over_confirmed: 0,
      pending_handover: 0,
      unreconciled_collected: 0,
      unreconciled_count: 0,
      cash_in_hand: 0,
      closing_balance: 0,
    };
    if (entry.entry_type === "ADJUSTMENT") {
      existing.approved_adjustments = (existing.approved_adjustments || 0) + entry.amount;
    } else {
      existing.total_collected += entry.amount;
    }
    if (!entry.handover_id) {
      existing.unreconciled_collected =
        (existing.unreconciled_collected || 0) + entry.amount;
      existing.unreconciled_count = (existing.unreconciled_count || 0) + 1;
    }
    collectorMap.set(entry.collector_user_id, existing);
  }

  for (const h of scopedHandoversRaw) {
    const existing = collectorMap.get(h.from_user_id) || {
      collector_user_id: h.from_user_id,
      collector_name_bn: h.from_name_bn,
      opening_balance: 0,
      total_collected: 0,
      approved_adjustments: 0,
      total_handed_over_confirmed: 0,
      pending_handover: 0,
      unreconciled_collected: 0,
      unreconciled_count: 0,
      cash_in_hand: 0,
      closing_balance: 0,
    };
    if (h.status === "CONFIRMED") {
      existing.total_handed_over_confirmed += h.amount;
    } else if (h.status === "PENDING") {
      existing.pending_handover += h.amount;
    }
    collectorMap.set(h.from_user_id, existing);
  }

  const collectorBalances = Array.from(collectorMap.values()).map((c) => {
    const closing =
      (c.opening_balance || 0) +
      c.total_collected +
      (c.approved_adjustments || 0) -
      c.total_handed_over_confirmed;
    return {
      ...c,
      cash_in_hand: closing,
      closing_balance: closing,
    };
  });

  return {
    entries: scopedEntriesRaw.map((e) => buildMockEnrichedCashLedgerEntry(state, e)),
    collectorBalances,
    handovers: scopedHandoversRaw.map((h) => buildMockEnrichedHandover(state, h)),
    is_scoped_to_self: Boolean(scopeCollectorUserId),
  };
}

export function createMockCashHandover(
  actor: AdminSessionUser,
  input: {
    to_name_bn: string;
    amount: number;
    variance_reason?: string;
    period_start?: string;
    period_end?: string;
    supporting_doc_url?: string | null;
    notes?: string;
  }
): CashHandoverRecord {
  const state = loadState();
  const hasPending = state.cashHandovers.some(
    (h) => h.from_user_id === actor.id && h.status === "PENDING"
  );
  if (hasPending) {
    throw new MockStoreError(
      "PENDING_HANDOVER_EXISTS",
      "আপনার একটি হ্যান্ডওভার অনুরোধ ইতিমধ্যেই যাচাইয়ের অপেক্ষায় রয়েছে। সেটি নিষ্পত্তি না হওয়া পর্যন্ত নতুন অনুরোধ পাঠানো যাবে না।",
      409
    );
  }

  const unreconciled = state.cashLedger.filter(
    (e) => e.collector_user_id === actor.id && !e.handover_id
  );
  const expectedAmount = unreconciled.reduce((s, e) => s + e.amount, 0);
  if (unreconciled.length === 0 || expectedAmount <= 0) {
    throw new MockStoreError(
      "NO_UNRECONCILED_CASH",
      "আপনার হাতে হ্যান্ডওভার করার মতো কোনো অমীমাংসিত নগদ সংগ্রহ নেই।",
      400
    );
  }

  const varianceAmount = input.amount - expectedAmount;
  const varianceReason = (input.variance_reason || "").trim();
  if (varianceAmount !== 0 && varianceReason.length < 3) {
    throw new MockStoreError(
      "VARIANCE_REASON_REQUIRED",
      `প্রত্যাশিত (${expectedAmount}৳) ও প্রকৃত (${input.amount}৳) জমার মধ্যে ${Math.abs(varianceAmount)}৳ পার্থক্য রয়েছে; অনুগ্রহ করে কারণ লিখুন।`,
      400
    );
  }

  const now = new Date().toISOString();
  const linkedIds = unreconciled.map((e) => e.id);
  const handoverCode = generateMockCashCode(
    "HND",
    state.cashHandovers.map((h) => h.handover_code),
    now
  );

  const record: CashHandoverRecord = {
    id: crypto.randomUUID(),
    handover_code: handoverCode,
    from_user_id: actor.id,
    from_name_bn: actor.name_bn,
    to_name_bn: input.to_name_bn,
    expected_amount: expectedAmount,
    amount: input.amount,
    variance_amount: varianceAmount,
    variance_reason: varianceReason,
    period_start: input.period_start || unreconciled[unreconciled.length - 1].created_at.slice(0, 10),
    period_end: input.period_end || now.slice(0, 10),
    supporting_doc_url: input.supporting_doc_url ?? null,
    linked_collection_ids: linkedIds,
    status: "PENDING",
    notes: input.notes || "",
    confirmed_by_user_id: null,
    confirmed_by_name: null,
    confirmed_at: null,
    created_at: now,
  };

  state.cashHandovers.unshift(record);
  const enriched = buildMockEnrichedHandover(state, record);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "CASH_HANDOVER_CREATED",
    "cash_handovers",
    record.id,
    {
      module: "FINANCE",
      handover_code: handoverCode,
      to_name_bn: input.to_name_bn,
      expected_amount: expectedAmount,
      actual_amount: input.amount,
      variance_amount: varianceAmount,
      related_ticket_codes: enriched.linked_tickets_summary,
    }
  );
  saveState(state);
  return enriched;
}

export function decideMockCashHandover(
  actor: AdminSessionUser,
  handoverId: string,
  decision: "CONFIRMED" | "REJECTED",
  notes?: string
): CashHandoverRecord {
  const state = loadState();
  const handover = state.cashHandovers.find((h) => h.id === handoverId);
  if (!handover) {
    throw new MockStoreError("NOT_FOUND", "হ্যান্ডওভার রেকর্ড পাওয়া যায়নি।", 404);
  }
  if (handover.status !== "PENDING") {
    throw new MockStoreError(
      "ALREADY_PROCESSED",
      "এই হ্যান্ডওভারটি ইতিপূর্বে নিষ্পত্তি হয়েছে।",
      409
    );
  }
  if (actor.role !== "SUPER_ADMIN" && handover.from_user_id === actor.id) {
    throw new MockStoreError(
      "SELF_CONFIRMATION_FORBIDDEN",
      "নিজের জমা দেওয়া ক্যাশ হ্যান্ডওভার নিজেই অনুমোদন করা যাবে না।",
      403
    );
  }

  const prevStatus = handover.status;
  handover.status = decision;
  handover.confirmed_by_user_id = actor.id;
  handover.confirmed_by_name = actor.name_bn;
  handover.confirmed_at = new Date().toISOString();
  if (notes) {
    handover.notes = handover.notes ? `${handover.notes} | ${notes}` : notes;
  }

  if (decision === "CONFIRMED") {
    const targetIds = new Set(handover.linked_collection_ids || []);
    for (const entry of state.cashLedger) {
      if (
        !entry.handover_id &&
        (targetIds.size > 0
          ? targetIds.has(entry.id)
          : entry.collector_user_id === handover.from_user_id)
      ) {
        entry.handover_id = handover.id;
      }
    }
  }

  const enriched = buildMockEnrichedHandover(state, handover);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    `CASH_HANDOVER_${decision}`,
    "cash_handovers",
    handover.id,
    {
      module: "FINANCE",
      handover_code: enriched.handover_code,
      previous_status: prevStatus,
      new_status: decision,
      expected_amount: handover.expected_amount ?? handover.amount,
      actual_amount: handover.amount,
      variance_amount: handover.variance_amount ?? 0,
      from: handover.from_name_bn,
      related_ticket_codes: enriched.linked_tickets_summary,
    }
  );
  saveState(state);
  return enriched;
}

export function createMockCashAdjustment(
  actor: AdminSessionUser,
  input: { collector_user_id: string; collector_name_bn?: string; amount: number; notes: string }
): CashLedgerEntry {
  const state = loadState();
  const knownCollector =
    (state.users || []).find((u) => u.id === input.collector_user_id)?.full_name_bn ||
    state.cashLedger.find((c) => c.collector_user_id === input.collector_user_id)
      ?.collector_name_bn ||
    input.collector_name_bn ||
    input.collector_user_id;

  const entry = appendMockCashLedgerEntry(state, {
    collector_user_id: input.collector_user_id,
    collector_name_bn: knownCollector,
    payment_id: null,
    tracking_code: "ADJUSTMENT",
    entry_type: "ADJUSTMENT",
    amount: input.amount,
    notes: input.notes,
    created_by_name: actor.name_bn,
  });

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "CASH_ADJUSTMENT_CREATED",
    "cash_ledger",
    entry.id,
    {
      module: "FINANCE",
      receipt_no: entry.receipt_no,
      collector_user_id: input.collector_user_id,
      amount: input.amount,
      notes: input.notes,
    }
  );
  saveState(state);
  return buildMockEnrichedCashLedgerEntry(state, entry);
}

function generateMockFinanceCode(
  prefix: "DON" | "SPN" | "SPR" | "EXP" | "VCH" | "INC",
  existing: Array<string | null | undefined>,
  isoNow = new Date().toISOString()
): string {
  const yymmdd = isoNow.slice(2, 10).replace(/-/g, "");
  const set = new Set(existing.filter(Boolean) as string[]);
  for (let i = 0; i < 12; i++) {
    const suffix = crypto.randomBytes(3).toString("hex").toUpperCase().slice(0, 5);
    const candidate = `${prefix}-${yymmdd}-${suffix}`;
    if (!set.has(candidate)) return candidate;
  }
  return `${prefix}-${yymmdd}-${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

export function listMockDonations(): DonationRecord[] {
  return loadState().donations.map((d) => ({
    ...d,
    verification_status: d.verification_status ?? "VERIFIED",
    donation_date: d.donation_date || d.created_at.slice(0, 10),
    receipt_no: d.receipt_no ?? `DON-${d.id.slice(0, 6).toUpperCase()}`,
  }));
}

export function createMockDonation(
  actor: AdminSessionUser,
  input: {
    donor_name: string;
    phone?: string;
    address?: string;
    donation_date?: string;
    category: "DONATION" | "SPONSORSHIP";
    method: Exclude<PaymentMethod, "SPONSORED">;
    amount: number;
    reference?: string;
    supporting_doc_url?: string | null;
    notes?: string;
  }
): DonationRecord {
  const state = loadState();
  const now = new Date().toISOString();
  const isCash = input.method === "CASH";
  const record: DonationRecord = {
    id: crypto.randomUUID(),
    donor_name: input.donor_name,
    phone: input.phone || "",
    address: input.address || "",
    donation_date: input.donation_date || now.slice(0, 10),
    receipt_no: generateMockFinanceCode(
      "DON",
      state.donations.map((d) => d.receipt_no),
      now
    ),
    supporting_doc_url: input.supporting_doc_url ?? null,
    verification_status: isCash ? "VERIFIED" : "PENDING",
    verified_by_name: isCash ? actor.name_bn : null,
    verified_at: isCash ? now : null,
    rejection_reason: null,
    category: input.category,
    method: input.method,
    amount: input.amount,
    reference: input.reference || "",
    notes: input.notes || "",
    status: "ACTIVE",
    void_reason: null,
    recorded_by_name: actor.name_bn,
    created_at: now,
  };

  state.donations.unshift(record);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "DONATION_RECORDED",
    "donations",
    record.id,
    {
      module: "FINANCE",
      receipt_no: record.receipt_no,
      donor_name: input.donor_name,
      category: input.category,
      method: input.method,
      amount: input.amount,
      verification_status: record.verification_status,
    }
  );
  saveState(state);
  return record;
}

export function verifyMockDonation(
  actor: AdminSessionUser,
  id: string,
  decision: "VERIFIED" | "REJECTED",
  reason: string
): DonationRecord {
  const state = loadState();
  const item = state.donations.find((d) => d.id === id);
  if (!item) {
    throw new MockStoreError("NOT_FOUND", "অনুদান রেকর্ডটি পাওয়া যায়নি।", 404);
  }
  const curStatus = item.verification_status ?? "VERIFIED";
  if (curStatus !== "PENDING") {
    throw new MockStoreError(
      "ALREADY_PROCESSED",
      "এই অনুদানটি ইতিপূর্বে যাচাই করা হয়েছে।",
      409
    );
  }
  const now = new Date().toISOString();
  item.verification_status = decision;
  item.verified_by_name = actor.name_bn;
  item.verified_at = now;
  item.rejection_reason = decision === "REJECTED" ? reason : null;

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    `DONATION_${decision}`,
    "donations",
    item.id,
    { module: "FINANCE", amount: item.amount, reason: reason || null }
  );
  saveState(state);
  return listMockDonations().find((d) => d.id === id)!;
}

export function voidMockDonation(
  actor: AdminSessionUser,
  id: string,
  reason: string
): DonationRecord {
  const state = loadState();
  const item = state.donations.find((d) => d.id === id);
  if (!item) {
    throw new MockStoreError("NOT_FOUND", "অনুদান রেকর্ডটি পাওয়া যায়নি।", 404);
  }
  item.status = "VOID";
  item.void_reason = reason;
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "DONATION_VOIDED",
    "donations",
    item.id,
    { module: "FINANCE", amount: item.amount, reason }
  );
  saveState(state);
  return item;
}

function computeMockSponsorshipRecord(sp: SponsorshipRecord): SponsorshipRecord {
  const received = (sp.payments || [])
    .filter((p) => p.verification_status === "VERIFIED")
    .reduce((s, p) => s + p.amount, 0);
  const pending = (sp.payments || [])
    .filter((p) => p.verification_status === "PENDING")
    .reduce((s, p) => s + p.amount, 0);
  return {
    ...sp,
    received_amount: received,
    pending_amount: pending,
    outstanding_amount: Math.max(0, sp.committed_amount - received),
  };
}

export function listMockSponsorships(): SponsorshipRecord[] {
  const state = loadState();
  ensurePhase3FinanceState(state);
  return (state.sponsorships || []).map(computeMockSponsorshipRecord);
}

export function createMockSponsorship(
  actor: AdminSessionUser,
  input: {
    sponsor_name: string;
    contact_person?: string;
    mobile?: string;
    sponsorship_category?: string;
    committed_amount: number;
    sponsorship_date?: string;
    agreement_doc_url?: string | null;
    remarks?: string;
  }
): SponsorshipRecord {
  const state = loadState();
  ensurePhase3FinanceState(state);
  const now = new Date().toISOString();
  const code = generateMockFinanceCode(
    "SPN",
    (state.sponsorships || []).map((s) => s.sponsorship_code),
    now
  );
  const record: SponsorshipRecord = {
    id: crypto.randomUUID(),
    sponsorship_code: code,
    sponsor_name: input.sponsor_name,
    contact_person: input.contact_person || "",
    mobile: input.mobile || "",
    sponsorship_category: input.sponsorship_category || "OTHER",
    committed_amount: input.committed_amount,
    received_amount: 0,
    outstanding_amount: input.committed_amount,
    pending_amount: 0,
    sponsorship_date: input.sponsorship_date || now.slice(0, 10),
    agreement_doc_url: input.agreement_doc_url ?? null,
    remarks: input.remarks || "",
    status: "ACTIVE",
    void_reason: null,
    recorded_by_name: actor.name_bn,
    payments: [],
    created_at: now,
  };
  state.sponsorships!.unshift(record);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "SPONSORSHIP_COMMITTED",
    "sponsorships",
    record.id,
    {
      module: "FINANCE",
      sponsorship_code: code,
      sponsor_name: input.sponsor_name,
      committed_amount: input.committed_amount,
    }
  );
  saveState(state);
  return computeMockSponsorshipRecord(record);
}

export function addMockSponsorshipPayment(
  actor: AdminSessionUser,
  sponsorshipId: string,
  input: {
    amount: number;
    method: Exclude<PaymentMethod, "SPONSORED">;
    trx_reference?: string;
    payment_date?: string;
    supporting_doc_url?: string | null;
    notes?: string;
  }
): SponsorshipRecord {
  const state = loadState();
  ensurePhase3FinanceState(state);
  const sp = (state.sponsorships || []).find((s) => s.id === sponsorshipId);
  if (!sp || sp.status === "VOID") {
    throw new MockStoreError("NOT_FOUND", "স্পন্সরশিপ রেকর্ডটি পাওয়া যায়নি।", 404);
  }
  const now = new Date().toISOString();
  const isCash = input.method === "CASH";
  const allPayReceipts = (state.sponsorships || []).flatMap((s) =>
    (s.payments || []).map((p) => p.receipt_no)
  );
  const pay: SponsorshipPaymentRecord = {
    id: crypto.randomUUID(),
    sponsorship_id: sp.id,
    receipt_no: generateMockFinanceCode("SPR", allPayReceipts, now),
    amount: input.amount,
    method: input.method,
    trx_reference: input.trx_reference || "",
    payment_date: input.payment_date || now.slice(0, 10),
    supporting_doc_url: input.supporting_doc_url ?? null,
    verification_status: isCash ? "VERIFIED" : "PENDING",
    received_by_name: actor.name_bn,
    verified_by_name: isCash ? actor.name_bn : null,
    verified_at: isCash ? now : null,
    rejection_reason: null,
    notes: input.notes || "",
    created_at: now,
  };
  sp.payments = sp.payments || [];
  sp.payments.unshift(pay);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "SPONSORSHIP_PAYMENT_RECORDED",
    "sponsorship_payments",
    pay.id,
    {
      module: "FINANCE",
      sponsorship_code: sp.sponsorship_code,
      receipt_no: pay.receipt_no,
      amount: pay.amount,
      verification_status: pay.verification_status,
    }
  );
  saveState(state);
  return computeMockSponsorshipRecord(sp);
}

export function verifyMockSponsorshipPayment(
  actor: AdminSessionUser,
  paymentId: string,
  decision: "VERIFIED" | "REJECTED",
  reason: string
): SponsorshipRecord {
  const state = loadState();
  ensurePhase3FinanceState(state);
  for (const sp of state.sponsorships || []) {
    const pay = (sp.payments || []).find((p) => p.id === paymentId);
    if (pay) {
      if (pay.verification_status !== "PENDING") {
        throw new MockStoreError("ALREADY_PROCESSED", "ইতিপূর্বে যাচাই করা হয়েছে।", 409);
      }
      pay.verification_status = decision;
      pay.verified_by_name = actor.name_bn;
      pay.verified_at = new Date().toISOString();
      pay.rejection_reason = decision === "REJECTED" ? reason : null;
      appendAudit(
        state,
        { type: actor.role, id: actor.id, name: actor.name_bn },
        `SPONSORSHIP_PAYMENT_${decision}`,
        "sponsorship_payments",
        pay.id,
        { module: "FINANCE", amount: pay.amount, reason: reason || null }
      );
      saveState(state);
      return computeMockSponsorshipRecord(sp);
    }
  }
  throw new MockStoreError("NOT_FOUND", "স্পন্সরশিপ পেমেন্ট পাওয়া যায়নি।", 404);
}

export function voidMockSponsorship(
  actor: AdminSessionUser,
  id: string,
  reason: string
): SponsorshipRecord {
  const state = loadState();
  ensurePhase3FinanceState(state);
  const sp = (state.sponsorships || []).find((s) => s.id === id);
  if (!sp) {
    throw new MockStoreError("NOT_FOUND", "স্পন্সরশিপ রেকর্ডটি পাওয়া যায়নি।", 404);
  }
  sp.status = "VOID";
  sp.void_reason = reason;
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "SPONSORSHIP_VOIDED",
    "sponsorships",
    sp.id,
    { module: "FINANCE", reason }
  );
  saveState(state);
  return computeMockSponsorshipRecord(sp);
}

export function listMockExpenseCategories(): ExpenseCategoryRecord[] {
  const state = loadState();
  ensurePhase3FinanceState(state);
  return (state.expenseCategories || [])
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order);
}

export function upsertMockExpenseCategory(
  actor: AdminSessionUser,
  input: {
    id?: string;
    code: string;
    parent_id?: string | null;
    name_bn: string;
    is_active?: boolean;
    sort_order?: number;
  }
): ExpenseCategoryRecord {
  const state = loadState();
  ensurePhase3FinanceState(state);
  const list = state.expenseCategories!;
  if (input.id) {
    const existing = list.find((c) => c.id === input.id);
    if (!existing) {
      throw new MockStoreError("NOT_FOUND", "ক্যাটাগরি পাওয়া যায়নি।", 404);
    }
    existing.name_bn = input.name_bn;
    existing.is_active = input.is_active ?? existing.is_active;
    existing.sort_order = input.sort_order ?? existing.sort_order;
    saveState(state);
    return existing;
  }
  if (list.some((c) => c.code.toUpperCase() === input.code.toUpperCase())) {
    throw new MockStoreError("DUPLICATE_CODE", "এই ক্যাটাগরি কোড ইতিমধ্যেই আছে।", 409);
  }
  const created: ExpenseCategoryRecord = {
    id: crypto.randomUUID(),
    code: input.code.toUpperCase(),
    parent_id: input.parent_id ?? null,
    name_bn: input.name_bn,
    is_active: input.is_active ?? true,
    sort_order: input.sort_order ?? list.length + 1,
  };
  list.push(created);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "EXPENSE_CATEGORY_CREATED",
    "expense_categories",
    created.id,
    { module: "FINANCE", code: created.code, name_bn: created.name_bn }
  );
  saveState(state);
  return created;
}

export function listMockExpenses(): ExpenseRecord[] {
  const state = loadState();
  ensurePhase3FinanceState(state);
  const catMap = new Map(
    (state.expenseCategories || []).map((c) => [c.code, c.name_bn])
  );
  return state.expenses.map((e) => ({
    ...e,
    expense_code: e.expense_code ?? `EXP-${e.id.slice(0, 6).toUpperCase()}`,
    expense_date: e.expense_date || e.created_at.slice(0, 10),
    category_name_bn: e.category_name_bn || catMap.get(e.category) || e.category,
    approval_status: e.approval_status ?? "APPROVED",
    payment_method: e.payment_method || "CASH",
    paid_to_vendor: e.paid_to_vendor || "",
    subcategory_name: e.subcategory_name || "",
  }));
}

export function createMockExpense(
  actor: AdminSessionUser,
  input: {
    category: ExpenseCategory;
    category_id?: string | null;
    subcategory_name?: string;
    title_bn: string;
    amount: number;
    expense_date?: string;
    payment_method?: string;
    paid_by: string;
    paid_to_vendor?: string;
    voucher_no?: string;
    reference_no?: string;
    bill_attachment_url?: string | null;
    notes?: string;
  }
): ExpenseRecord {
  const state = loadState();
  ensurePhase3FinanceState(state);
  const now = new Date().toISOString();
  const catObj = (state.expenseCategories || []).find(
    (c) => c.code === input.category || c.id === input.category_id
  );
  const record: ExpenseRecord = {
    id: crypto.randomUUID(),
    expense_code: generateMockFinanceCode(
      "EXP",
      state.expenses.map((e) => e.expense_code),
      now
    ),
    expense_date: input.expense_date || now.slice(0, 10),
    category: catObj?.code || input.category,
    category_id: catObj?.id ?? input.category_id ?? null,
    category_name_bn: catObj?.name_bn || input.category,
    subcategory_name: input.subcategory_name || "",
    payment_method: input.payment_method || "CASH",
    paid_to_vendor: input.paid_to_vendor || "",
    reference_no: input.reference_no || "",
    bill_attachment_url: input.bill_attachment_url ?? null,
    approval_status: "PENDING",
    created_by_user_id: actor.id,
    approved_by_user_id: null,
    approved_by_name: null,
    approved_at: null,
    paid_at: null,
    rejection_reason: null,
    title_bn: input.title_bn,
    amount: input.amount,
    paid_by: input.paid_by,
    voucher_no:
      input.voucher_no ||
      `${state.financialSettings?.voucher_prefix || "VCH"}-${now.slice(2, 10).replace(/-/g, "")}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`,
    notes: input.notes || "",
    status: "ACTIVE",
    void_reason: null,
    recorded_by_name: actor.name_bn,
    created_at: now,
  };

  state.expenses.unshift(record);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "EXPENSE_CREATED",
    "expenses",
    record.id,
    {
      module: "FINANCE",
      expense_code: record.expense_code,
      title_bn: input.title_bn,
      category: record.category,
      amount: input.amount,
      approval_status: "PENDING",
    }
  );
  saveState(state);
  return record;
}

export function decideMockExpense(
  actor: AdminSessionUser,
  id: string,
  decision: "APPROVED" | "REJECTED" | "PAID",
  reason: string
): ExpenseRecord {
  const state = loadState();
  ensurePhase3FinanceState(state);
  const item = state.expenses.find((e) => e.id === id);
  if (!item || item.status === "VOID") {
    throw new MockStoreError("NOT_FOUND", "খরচের রেকর্ডটি পাওয়া যায়নি।", 404);
  }
  const cur = item.approval_status ?? "APPROVED";
  if (
    (decision === "APPROVED" || decision === "REJECTED") &&
    cur !== "PENDING"
  ) {
    throw new MockStoreError(
      "ALREADY_PROCESSED",
      "এই খরচটি ইতিপূর্বে অনুমোদিত বা বাতিল হয়েছে।",
      409
    );
  }
  if (decision === "PAID" && cur !== "APPROVED") {
    throw new MockStoreError(
      "NOT_APPROVED",
      "পরিশোধিত (PAID) চিহ্নিত করতে খরচটি পূর্বে অনুমোদিত (APPROVED) হতে হবে।",
      400
    );
  }

  const allowSelf = Boolean(state.financialSettings?.allow_self_expense_approval);
  if (
    (decision === "APPROVED" || decision === "REJECTED") &&
    actor.role !== "SUPER_ADMIN" &&
    !allowSelf &&
    item.created_by_user_id === actor.id
  ) {
    throw new MockStoreError(
      "SELF_APPROVAL_FORBIDDEN",
      "নিজের তৈরি করা খরচ নিজেই অনুমোদন করা যাবে না।",
      403
    );
  }

  const now = new Date().toISOString();
  item.approval_status = decision;
  if (decision === "APPROVED" || decision === "REJECTED") {
    item.approved_by_user_id = actor.id;
    item.approved_by_name = actor.name_bn;
    item.approved_at = now;
    item.rejection_reason = decision === "REJECTED" ? reason : null;
  } else if (decision === "PAID") {
    item.paid_at = now;
  }

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    `EXPENSE_${decision}`,
    "expenses",
    item.id,
    {
      module: "FINANCE",
      expense_code: item.expense_code,
      previous_status: cur,
      new_status: decision,
      amount: item.amount,
      reason: reason || null,
    }
  );
  saveState(state);
  return listMockExpenses().find((e) => e.id === id)!;
}

export function voidMockExpense(
  actor: AdminSessionUser,
  id: string,
  reason: string
): ExpenseRecord {
  const state = loadState();
  const item = state.expenses.find((e) => e.id === id);
  if (!item) {
    throw new MockStoreError("NOT_FOUND", "খরচের রেকর্ডটি পাওয়া যায়নি।", 404);
  }
  item.status = "VOID";
  item.void_reason = reason;
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "EXPENSE_VOIDED",
    "expenses",
    item.id,
    { module: "FINANCE", amount: item.amount, reason }
  );
  saveState(state);
  return item;
}

export function listMockOtherIncomes(): OtherIncomeRecord[] {
  const state = loadState();
  ensurePhase3FinanceState(state);
  return state.otherIncomes || [];
}

export function createMockOtherIncome(
  actor: AdminSessionUser,
  input: {
    title_bn: string;
    source_reference?: string;
    amount: number;
    method: Exclude<PaymentMethod, "SPONSORED">;
    trx_reference?: string;
    received_date?: string;
    notes?: string;
  }
): OtherIncomeRecord {
  const state = loadState();
  ensurePhase3FinanceState(state);
  const now = new Date().toISOString();
  const isCash = input.method === "CASH";
  const record: OtherIncomeRecord = {
    id: crypto.randomUUID(),
    income_code: generateMockFinanceCode(
      "INC",
      (state.otherIncomes || []).map((o) => o.income_code),
      now
    ),
    title_bn: input.title_bn,
    source_reference: input.source_reference || "",
    amount: input.amount,
    method: input.method,
    trx_reference: input.trx_reference || "",
    received_date: input.received_date || now.slice(0, 10),
    verification_status: isCash ? "VERIFIED" : "PENDING",
    notes: input.notes || "",
    status: "ACTIVE",
    void_reason: null,
    created_by_name: actor.name_bn,
    verified_by_name: isCash ? actor.name_bn : null,
    verified_at: isCash ? now : null,
    created_at: now,
  };
  state.otherIncomes!.unshift(record);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "OTHER_INCOME_CREATED",
    "other_incomes",
    record.id,
    { module: "FINANCE", income_code: record.income_code, amount: record.amount }
  );
  saveState(state);
  return record;
}

export function verifyMockOtherIncome(
  actor: AdminSessionUser,
  id: string,
  decision: "VERIFIED" | "REJECTED",
  reason?: string
): OtherIncomeRecord {
  const state = loadState();
  ensurePhase3FinanceState(state);
  const record = (state.otherIncomes || []).find((o) => o.id === id);
  if (!record || record.status !== "ACTIVE") {
    throw new MockStoreError("NOT_FOUND", "অন্যান্য আয় রেকর্ড পাওয়া যায়নি।", 404);
  }
  const now = new Date().toISOString();
  record.verification_status = decision;
  record.verified_by_name = actor.name_bn;
  record.verified_at = now;
  if (decision === "REJECTED" && reason) {
    record.void_reason = reason;
  }
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    decision === "VERIFIED" ? "OTHER_INCOME_VERIFIED" : "OTHER_INCOME_REJECTED",
    "other_incomes",
    record.id,
    { module: "FINANCE", decision, reason: reason || null }
  );
  saveState(state);
  return record;
}

export function voidMockOtherIncome(
  actor: AdminSessionUser,
  id: string,
  reason: string
): OtherIncomeRecord {
  const state = loadState();
  ensurePhase3FinanceState(state);
  const record = (state.otherIncomes || []).find((o) => o.id === id);
  if (!record) {
    throw new MockStoreError("NOT_FOUND", "অন্যান্য আয় রেকর্ড পাওয়া যায়নি।", 404);
  }
  record.status = "VOID";
  record.void_reason = reason;
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "OTHER_INCOME_VOIDED",
    "other_incomes",
    record.id,
    { module: "FINANCE", reason }
  );
  saveState(state);
  return record;
}

export function getMockFinancialSettings(): FinancialSettingsRecord {
  const state = loadState();
  ensurePhase3FinanceState(state);
  return state.financialSettings!;
}

export function updateMockFinancialSettings(
  actor: AdminSessionUser,
  patch: Partial<FinancialSettingsRecord>
): FinancialSettingsRecord {
  const state = loadState();
  ensurePhase3FinanceState(state);
  state.financialSettings = {
    ...state.financialSettings!,
    ...patch,
    updated_by_name: actor.name_bn,
    updated_at: new Date().toISOString(),
  };
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "FINANCIAL_SETTINGS_UPDATED",
    "financial_settings",
    null,
    { module: "FINANCE", ...patch }
  );
  saveState(state);
  return state.financialSettings!;
}

export function getMockPaperBookOverview(): {
  books: TicketBookRecord[];
  summary: { total: number; sold: number; available: number; voided: number };
  usedOrVoidedSerials: PaperBookSerialStatus[];
} {
  const state = loadState();
  const usedOrVoidedSerials: PaperBookSerialStatus[] = [];

  for (const [serialStr, meta] of Object.entries(state.paperSerials)) {
    const serialNum = Number(serialStr);
    const participant = meta.participant_id
      ? state.participants.find((p) => p.id === meta.participant_id)
      : undefined;
    const family = participant
      ? state.families.find((f) => f.id === participant.family_id)
      : undefined;

    usedOrVoidedSerials.push({
      serial_number: serialNum,
      status: meta.status,
      participant_name: participant?.name,
      tracking_code: family?.tracking_code,
      void_reason: meta.void_reason,
    });
  }

  usedOrVoidedSerials.sort((a, b) => a.serial_number - b.serial_number);

  const sold = usedOrVoidedSerials.filter((s) => s.status === "ALLOCATED").length;
  const voided = usedOrVoidedSerials.filter((s) => s.status === "VOID").length;

  return {
    books: state.ticketBooks,
    summary: {
      total: 500,
      sold,
      available: Math.max(0, 500 - sold - voided),
      voided,
    },
    usedOrVoidedSerials,
  };
}

export function createMockTicketBook(
  actor: AdminSessionUser,
  input: {
    book_code: string;
    start_serial: number;
    end_serial: number;
    assigned_to_name: string;
    assigned_to_phone?: string;
    notes?: string;
  }
): TicketBookRecord {
  const state = loadState();
  const code = input.book_code.trim().toUpperCase();
  if (state.ticketBooks.some((b) => b.book_code.toUpperCase() === code)) {
    throw new MockStoreError(
      "DUPLICATE_BOOK_CODE",
      `বই কোড ${code} ইতিপূর্বে নিবন্ধিত আছে।`,
      409
    );
  }
  const overlapping = state.ticketBooks.find(
    (b) =>
      input.start_serial <= b.end_serial && input.end_serial >= b.start_serial
  );
  if (overlapping) {
    throw new MockStoreError(
      "SERIAL_RANGE_OVERLAP",
      `সিরিয়াল পরিসরটি বই ${overlapping.book_code} (${overlapping.start_serial}–${overlapping.end_serial}) এর সাথে মিলে যাচ্ছে।`,
      409
    );
  }

  const book: TicketBookRecord = {
    id: crypto.randomUUID(),
    book_code: code,
    start_serial: input.start_serial,
    end_serial: input.end_serial,
    assigned_to_name: input.assigned_to_name,
    assigned_to_phone: input.assigned_to_phone || "",
    status: "ISSUED",
    notes: input.notes || "",
    created_at: new Date().toISOString(),
  };

  state.ticketBooks.unshift(book);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "TICKET_BOOK_ISSUED",
    "ticket_books",
    book.id,
    {
      book_code: code,
      range: `${input.start_serial}-${input.end_serial}`,
      assigned_to: input.assigned_to_name,
    }
  );
  saveState(state);
  return book;
}

export function voidMockPaperSerial(
  actor: AdminSessionUser,
  serialNumber: number,
  reason: string
): PaperBookSerialStatus {
  const state = loadState();
  if (serialNumber < 501 || serialNumber > 1000) {
    throw new MockStoreError(
      "INVALID_PAPER_SERIAL",
      "শুধুমাত্র ৫০১–১০০০ পেপার বুক সিরিয়াল ভয়েড করা যাবে।",
      400
    );
  }
  if (state.paperSerials[serialNumber]) {
    throw new MockStoreError(
      "SERIAL_ALREADY_USED",
      `সিরিয়াল #${serialNumber} ইতিপূর্বে ব্যবহৃত বা ভয়েড করা হয়েছে।`,
      409
    );
  }

  state.paperSerials[serialNumber] = {
    status: "VOID",
    void_reason: reason,
  };
  if (!state.voidedSerials.includes(serialNumber)) {
    state.voidedSerials.push(serialNumber);
  }

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "PAPER_SERIAL_VOIDED",
    "ticket_serials",
    null,
    { serial_number: serialNumber, reason }
  );
  saveState(state);
  return {
    serial_number: serialNumber,
    status: "VOID",
    void_reason: reason,
  };
}

export function listMockAuditLogs(limit = 100): AuditLogRecord[] {
  return loadState().auditLogs.slice(0, limit);
}

// ============================================================================
// PHASE 3 TICKETS, QR VERIFICATION, REVOCATION & A4 PRINT ENGINE
// ============================================================================

function classifyMockReservedState(
  state: MockDbState,
  reg: MockDbState["registrations"][number] | undefined
): "BOOKED" | "PAYMENT_PENDING" {
  if (!reg) return "BOOKED";
  const bookingSt = deriveBookingStatus(state, reg);
  if (
    reg.payment_status === "PENDING_VERIFICATION" ||
    reg.payment_status === "PARTIAL" ||
    reg.payment_status === "REJECTED" ||
    bookingSt === "PENDING_VERIFICATION" ||
    (reg.payment_status === "UNPAID" &&
      Boolean(reg.payment_deadline_at) &&
      normalizeCanonicalChannel(reg.channel) === "ONLINE")
  ) {
    return "PAYMENT_PENDING";
  }
  return "BOOKED";
}

function buildMockPublicTicketDataForSlot(
  state: MockDbState,
  invSlot: MockDbState["ticketInventory"][number],
  options: { ownerVerified: boolean }
): PublicDigitalTicketData {
  if (invSlot.inventory_status === "AVAILABLE") {
    return {
      status: "AVAILABLE",
      canonical_state: "AVAILABLE",
      can_book: true,
      requires_owner_verification: false,
      message_bn: "টিকিটটি বর্তমানে বিক্রির জন্য উপলব্ধ।",
      public_ticket_id: invSlot.ticket_code,
      ticket_code: invSlot.ticket_code,
      ticket_serial: invSlot.ticket_seq,
      ticket_inventory_status: "AVAILABLE",
      qr_token: null,
    };
  }

  const reg = invSlot.registration_id
    ? state.registrations.find((r) => r.id === invSlot.registration_id)
    : undefined;

  if (
    invSlot.inventory_status === "CANCELLED" ||
    reg?.registration_status === "VOID" ||
    reg?.registration_status === "REJECTED"
  ) {
    const isExpired =
      reg?.booking_status === "EXPIRED" || Boolean(reg?.expiry_reason);
    const canonical = isExpired ? "EXPIRED" : "CANCELLED";
    return {
      status: canonical,
      canonical_state: canonical,
      can_book: false,
      requires_owner_verification: false,
      message_bn: isExpired
        ? "এই টিকিট বুকিংয়ের মেয়াদোত্তীর্ণ হয়েছে। পুনরায় টিকিট সংগ্রহ করতে রেজিস্ট্রেশন করুন অথবা কমিটির সাথে যোগাযোগ করুন।"
        : "এই টিকিটটি বাতিল করা হয়েছে এবং বর্তমানে ব্যবহারের জন্য বৈধ নয়।",
      public_ticket_id: invSlot.ticket_code,
      ticket_code: invSlot.ticket_code,
      ticket_serial: invSlot.ticket_seq,
      ticket_inventory_status: invSlot.inventory_status,
      booking_status: reg?.booking_status,
      expired_at: reg?.expired_at ?? null,
      expiry_reason: reg?.expiry_reason ?? "",
      ticket_status: "REVOKED",
      qr_token: null,
    };
  }

  if (invSlot.inventory_status === "RESERVED") {
    const reservedState = classifyMockReservedState(state, reg);
    const bookingSt = reg ? deriveBookingStatus(state, reg) : "BOOKED";
    const deadlineAt = reg?.payment_deadline_at ?? invSlot.reserved_until ?? null;

    if (!options.ownerVerified) {
      return {
        status: reservedState,
        canonical_state: reservedState,
        can_book: false,
        requires_owner_verification: true,
        message_bn:
          reservedState === "PAYMENT_PENDING"
            ? "আপনার টিকিট বুক করা হয়েছে। অনুগ্রহ করে পেমেন্ট সম্পন্ন করুন।"
            : "এই টিকিটটি ইতোমধ্যে বুক করা হয়েছে।",
        public_ticket_id: invSlot.ticket_code,
        ticket_code: invSlot.ticket_code,
        ticket_serial: invSlot.ticket_seq,
        ticket_inventory_status: "RESERVED",
        booking_status: bookingSt,
        payment_status: reg?.payment_status ?? "UNPAID",
        reserved_until: invSlot.reserved_until ?? null,
        payment_deadline_at: deadlineAt,
        channel: reg?.channel,
        qr_token: null,
      };
    }
  }

  const participant = invSlot.participant_id
    ? state.participants.find((p) => p.id === invSlot.participant_id)
    : undefined;
  if (!participant || !reg) {
    return {
      status: "BOOKED",
      canonical_state: "BOOKED",
      can_book: false,
      requires_owner_verification: !options.ownerVerified,
      message_bn: "এই টিকিটটি ইতোমধ্যে বুক করা হয়েছে।",
      public_ticket_id: invSlot.ticket_code,
      ticket_code: invSlot.ticket_code,
      ticket_serial: invSlot.ticket_seq,
      ticket_inventory_status: invSlot.inventory_status,
      qr_token: null,
    };
  }

  const family = state.families.find((f) => f.id === participant.family_id);
  const ensured = ensureTicketAndQrForParticipant(
    state,
    participant,
    reg.channel,
    reg.registration_status
  );
  if (ensured.mutated) saveState(state);

  const gateCheck = state.eventCheckins.find(
    (c) => c.participant_id === participant.id && c.check_type === "GATE_ARRIVAL"
  );
  const effectiveQr =
    ensured.qrToken?.status === "ACTIVE" ? ensured.qrToken.token : null;

  if (invSlot.inventory_status === "RESERVED") {
    const reservedState = classifyMockReservedState(state, reg);
    return {
      status: reservedState,
      canonical_state: reservedState,
      can_book: false,
      requires_owner_verification: false,
      message_bn:
        reservedState === "PAYMENT_PENDING"
          ? "আপনার টিকিট বুক করা হয়েছে। অনুগ্রহ করে পেমেন্ট সম্পন্ন করুন।"
          : "এই টিকিটটি ইতোমধ্যে বুক করা হয়েছে।",
      participant_id: participant.id,
      public_ticket_id: invSlot.ticket_code,
      ticket_serial: invSlot.ticket_seq,
      ticket_code: invSlot.ticket_code,
      ticket_inventory_status: "RESERVED",
      reserved_until: invSlot.reserved_until ?? null,
      tracking_code: family?.tracking_code || "",
      name: participant.name,
      age_category_label_bn: participant.age_category_label_bn,
      fee_snapshot: participant.fee_snapshot,
      food_preference: participant.food_preference,
      tshirt_size: participant.tshirt_size,
      channel: reg.channel,
      canonical_channel: normalizeCanonicalChannel(reg.channel),
      booking_status: deriveBookingStatus(state, reg),
      payment_deadline_at: reg.payment_deadline_at ?? invSlot.reserved_until ?? null,
      expired_at: reg.expired_at ?? null,
      expiry_reason: reg.expiry_reason ?? "",
      registration_status: reg.registration_status,
      payment_status: reg.payment_status,
      due_amount: reg.due_amount,
      ticket_status: ensured.ticket.status,
      already_checked_in: Boolean(gateCheck),
      checked_in_at: gateCheck?.device_timestamp ?? null,
      qr_token: effectiveQr,
      photo_url:
        participant.photo_status === "APPROVED"
          ? participant.photo_url ?? null
          : null,
      photo_status: participant.photo_status ?? "NONE",
      photo_rejection_reason:
        participant.photo_status === "REJECTED"
          ? participant.photo_rejection_reason ?? ""
          : "",
    };
  }

  return {
    status: "ACTIVE",
    canonical_state: "SOLD",
    can_book: false,
    requires_owner_verification: false,
    message_bn: "এই টিকিটটি ইতোমধ্যে বিক্রি হয়েছে।",
    participant_id: participant.id,
    public_ticket_id: invSlot.ticket_code,
    ticket_serial: invSlot.ticket_seq,
    ticket_code: invSlot.ticket_code,
    ticket_inventory_status: invSlot.inventory_status,
    reserved_until: invSlot.reserved_until ?? null,
    tracking_code: family?.tracking_code || "",
    name: participant.name,
    age_category_label_bn: participant.age_category_label_bn,
    fee_snapshot: participant.fee_snapshot,
    food_preference: participant.food_preference,
    tshirt_size: participant.tshirt_size,
    channel: reg.channel,
    canonical_channel: normalizeCanonicalChannel(reg.channel),
    booking_status: deriveBookingStatus(state, reg),
    payment_deadline_at: reg.payment_deadline_at ?? null,
    expired_at: reg.expired_at ?? null,
    expiry_reason: reg.expiry_reason ?? "",
    registration_status: reg.registration_status,
    payment_status: reg.payment_status,
    due_amount: reg.due_amount,
    ticket_status: ensured.ticket.status,
    already_checked_in: Boolean(gateCheck),
    checked_in_at: gateCheck?.device_timestamp ?? null,
    qr_token: effectiveQr,
    photo_url:
      participant.photo_status === "APPROVED"
        ? participant.photo_url ?? null
        : null,
    photo_status: participant.photo_status ?? "NONE",
    photo_rejection_reason:
      participant.photo_status === "REJECTED"
        ? participant.photo_rejection_reason ?? ""
        : "",
  };
}

export function verifyMockQrToken(rawToken: string): QrVerificationResult {
  const state = loadState();
  const sweepRes = sweepExpiredMockReservations(state);
  if (sweepRes.releasedCount > 0) saveState(state);

  const trimmedRaw = rawToken.trim();
  if (!trimmedRaw) {
    return {
      valid: false,
      status: "INVALID",
      canonical_state: "INVALID",
      message_bn: "QR টোকেন বা Ticket ID খালি রাখা যাবে না।",
    };
  }

  // Support strict 3-digit manual Ticket Number lookup ('001'..'500') on admin verification
  const isManualCode = isValidTicketNumber(trimmedRaw);
  let invSlot: MockDbState["ticketInventory"][number] | undefined;
  const resolvedToken = extractQrTokenFromInput(trimmedRaw);

  if (isManualCode) {
    const cleanCode = normalizeTicketNumber(trimmedRaw);
    invSlot = state.ticketInventory.find((inv) => inv.ticket_code === cleanCode);
    if (!invSlot) {
      return {
        valid: false,
        status: "INVALID",
        canonical_state: "INVALID",
        message_bn: `অবৈধ টিকিট নম্বর (${cleanCode})! এটি অনুমোদিত ৫০০ টিকিটের তালিকায় নেই।`,
      };
    }
  } else {
    if (!resolvedToken || resolvedToken.length < 16) {
      return {
        valid: false,
        status: "INVALID",
        canonical_state: "INVALID",
        message_bn: "অবৈধ বা ভুয়া QR কোড অথবা ভুল ৩-ডিজিট টিকিট নম্বর (001–500)।",
      };
    }
    const tokenHash = hashQrToken(resolvedToken);
    invSlot = findMockSlotByQrTokenHash(state, tokenHash);
    if (!invSlot) {
      const qr = state.qrTokens.find((q) => q.token_hash === tokenHash);
      if (!qr) {
        return {
          valid: false,
          status: "INVALID",
          canonical_state: "INVALID",
          message_bn: "অবৈধ বা ভুয়া QR কোড! সিস্টেমে এই টোকেনটি নেই।",
        };
      }
      const participant = state.participants.find((p) => p.id === qr.participant_id);
      const ticket = state.tickets.find((t) => t.id === qr.ticket_id);
      if (!ticket || !participant) {
        return {
          valid: false,
          status: "INVALID",
          canonical_state: "INVALID",
          message_bn: "টিকিটের তথ্য পাওয়া যায়নি।",
        };
      }
      invSlot = state.ticketInventory.find(
        (item) =>
          item.participant_id === participant.id ||
          (participant.ticket_code && item.ticket_code === participant.ticket_code)
      );
      if (invSlot && invSlot.qr_token_hash && invSlot.qr_token_hash !== tokenHash) {
        return {
          valid: false,
          status: "INVALID",
          canonical_state: "INVALID",
          message_bn: "অবৈধ বা পুরনো প্রতিস্থাপিত QR কোড! সর্বশেষ QR কোড ব্যবহার করুন।",
        };
      }
      const reg = state.registrations.find((r) => r.id === participant.registration_id);
      const family = state.families.find((f) => f.id === participant.family_id);
      if (
        qr.status === "REVOKED" ||
        ticket.status === "REVOKED" ||
        !reg ||
        reg.registration_status === "VOID" ||
        reg.registration_status === "REJECTED"
      ) {
        const isExpired =
          reg?.booking_status === "EXPIRED" ||
          Boolean(ticket.revoked_reason?.includes("EXPIRED"));
        return {
          valid: false,
          status: isExpired ? "EXPIRED" : "CANCELLED",
          canonical_state: isExpired ? "EXPIRED" : "CANCELLED",
          ticket_code: participant.ticket_code || invSlot?.ticket_code,
          ticket_serial: participant.ticket_serial,
          message_bn: isExpired
            ? "এই টিকিট বুকিংয়ের মেয়াদোত্তীর্ণ হয়েছে।"
            : "সতর্কতা: এই টিকিট ও QR কোড বাতিল (CANCELLED) করা হয়েছে!",
        };
      }
      if (!invSlot) {
        const reservedSt =
          reg.payment_status !== "PAID" && reg.payment_status !== "FREE"
            ? classifyMockReservedState(state, reg)
            : "ACTIVE";
        return {
          valid: reservedSt === "ACTIVE",
          status: reservedSt,
          canonical_state: reservedSt === "ACTIVE" ? "SOLD" : reservedSt,
          ticket_code: participant.ticket_code || undefined,
          ticket_serial: participant.ticket_serial,
          booking_status: deriveBookingStatus(state, reg),
          payment_deadline_at: reg.payment_deadline_at ?? null,
          message_bn:
            reservedSt === "ACTIVE"
              ? "বৈধ ডিজিটাল টিকিট যাচাই সফল হয়েছে।"
              : reservedSt === "PAYMENT_PENDING"
                ? "আপনার টিকিট বুক করা হয়েছে। অনুগ্রহ করে পেমেন্ট সম্পন্ন করুন।"
                : "এই টিকিটটি ইতোমধ্যে বুক করা হয়েছে।",
          participant: {
            participant_id: participant.id,
            name: participant.name,
            ticket_serial: participant.ticket_serial,
            ticket_code: participant.ticket_code || undefined,
            tracking_code: family?.tracking_code || "",
            channel: reg.channel,
            age_category_label_bn: participant.age_category_label_bn,
            food_preference: participant.food_preference,
            tshirt_size: participant.tshirt_size,
            registration_status: reg.registration_status,
            payment_status: reg.payment_status,
          },
        };
      }
    }
  }

  // Unified invSlot branch (admin sees participant if assigned)
  const slotData = buildMockPublicTicketDataForSlot(state, invSlot, {
    ownerVerified: true,
  });
  const partPayload =
    slotData.participant_id && slotData.name
      ? {
          participant_id: slotData.participant_id,
          name: slotData.name,
          ticket_serial: slotData.ticket_serial ?? invSlot.ticket_seq,
          ticket_code: invSlot.ticket_code,
          ticket_inventory_status: invSlot.inventory_status,
          tracking_code: slotData.tracking_code || "",
          channel: slotData.channel || "ONLINE_SELF",
          age_category_label_bn: slotData.age_category_label_bn || "",
          food_preference: slotData.food_preference || "আমিষ",
          tshirt_size: slotData.tshirt_size || "NONE",
          registration_status: slotData.registration_status || "PENDING",
          payment_status: slotData.payment_status,
        }
      : undefined;

  if (slotData.canonical_state === "AVAILABLE") {
    return {
      valid: true,
      status: "AVAILABLE",
      canonical_state: "AVAILABLE",
      ticket_code: invSlot.ticket_code,
      ticket_serial: invSlot.ticket_seq,
      can_book: true,
      message_bn: "টিকিটটি বর্তমানে বিক্রির জন্য উপলব্ধ।",
    };
  }
  if (
    slotData.canonical_state === "BOOKED" ||
    slotData.canonical_state === "PAYMENT_PENDING"
  ) {
    return {
      valid: false,
      status: slotData.canonical_state,
      canonical_state: slotData.canonical_state,
      ticket_code: invSlot.ticket_code,
      ticket_serial: invSlot.ticket_seq,
      booking_status: slotData.booking_status ?? null,
      payment_deadline_at: slotData.payment_deadline_at ?? null,
      can_book: false,
      message_bn: slotData.message_bn || "এই টিকিটটি ইতোমধ্যে বুক করা হয়েছে।",
      participant: partPayload,
    };
  }
  if (
    slotData.canonical_state === "CANCELLED" ||
    slotData.canonical_state === "EXPIRED"
  ) {
    return {
      valid: false,
      status: slotData.canonical_state,
      canonical_state: slotData.canonical_state,
      ticket_code: invSlot.ticket_code,
      ticket_serial: invSlot.ticket_seq,
      booking_status: slotData.booking_status ?? null,
      can_book: false,
      message_bn: slotData.message_bn || "এই টিকিটটি বর্তমানে বৈধ নয়।",
    };
  }

  return {
    valid: true,
    status: "ACTIVE",
    canonical_state: "SOLD",
    ticket_code: invSlot.ticket_code,
    ticket_serial: invSlot.ticket_seq,
    booking_status: slotData.booking_status ?? "CONFIRMED",
    can_book: false,
    message_bn: "এই টিকিটটি ইতোমধ্যে বিক্রি হয়েছে। (বৈধ ডিজিটাল টিকিট)",
    participant: partPayload,
  };
}

export function getMockPublicDigitalTicketByToken(
  rawToken: string
): PublicDigitalTicketData {
  const state = loadState();
  const sweepRes = sweepExpiredMockReservations(state);
  if (sweepRes.releasedCount > 0) saveState(state);

  const trimmed = extractQrTokenFromInput(rawToken);
  if (!trimmed || trimmed.length < 16) {
    return {
      status: "INVALID",
      canonical_state: "INVALID",
      message_bn: "অবৈধ টিকিট লিংক! এই QR বা টিকিট কোডটি সঠিক নয়।",
    };
  }

  // Ensure tokens exist for existing digital participants
  let mutated = false;
  for (const p of state.participants) {
    const reg = state.registrations.find((r) => r.id === p.registration_id);
    if (!reg) continue;
    const ensured = ensureTicketAndQrForParticipant(
      state,
      p,
      reg.channel,
      reg.registration_status
    );
    if (ensured.mutated) mutated = true;
  }
  if (mutated) saveState(state);

  const tokenHash = hashQrToken(trimmed);
  const invByHash = findMockSlotByQrTokenHash(state, tokenHash);
  if (invByHash) {
    return buildMockPublicTicketDataForSlot(state, invByHash, {
      ownerVerified: false,
    });
  }

  const qr = state.qrTokens.find((q) => q.token_hash === tokenHash);
  if (!qr) {
    return {
      status: "INVALID",
      canonical_state: "INVALID",
      message_bn: "দুঃখিত, এই ডিজিটাল টিকিটটি সিস্টেমে পাওয়া যায়নি অথবা লিংকটি মেয়াদোত্তীর্ণ।",
    };
  }

  const ticket = state.tickets.find((t) => t.id === qr.ticket_id);
  const participant = state.participants.find((p) => p.id === qr.participant_id);
  if (!ticket || !participant) {
    return {
      status: "INVALID",
      canonical_state: "INVALID",
      message_bn: "টিকিটের তথ্য পাওয়া যায়নি।",
    };
  }

  const reg = state.registrations.find(
    (r) => r.id === participant.registration_id
  );
  const family = state.families.find((f) => f.id === participant.family_id);
  const invSlot = state.ticketInventory.find(
    (t) => t.participant_id === participant.id
  );

  // Old QR replaced by regeneration -> strictly INVALID
  if (
    invSlot &&
    invSlot.qr_token_hash &&
    invSlot.qr_token_hash !== tokenHash &&
    !(
      (invSlot.qr_key_version ?? 1) === 1 &&
      hashQrToken(
        deriveLegacyUnifiedSlotQrToken(invSlot.event_id, invSlot.ticket_seq, 1)
      ) === tokenHash
    )
  ) {
    return {
      status: "INVALID",
      canonical_state: "INVALID",
      message_bn: "অবৈধ বা পুরনো প্রতিস্থাপিত QR কোড লিংক!",
    };
  }

  if (
    qr.status === "REVOKED" ||
    ticket.status === "REVOKED" ||
    !reg ||
    reg.registration_status === "VOID" ||
    reg.registration_status === "REJECTED"
  ) {
    const isExpired =
      reg?.booking_status === "EXPIRED" ||
      Boolean(ticket.revoked_reason?.includes("EXPIRED"));
    const canonical = isExpired ? "EXPIRED" : "CANCELLED";
    return {
      status: canonical,
      canonical_state: canonical,
      can_book: false,
      message_bn: isExpired
        ? "এই টিকিট বুকিংয়ের মেয়াদোত্তীর্ণ হয়েছে। পুনরায় টিকিট সংগ্রহ করতে রেজিস্ট্রেশন করুন অথবা কমিটির সাথে যোগাযোগ করুন।"
        : "এই টিকিটটি বাতিল করা হয়েছে এবং বর্তমানে ব্যবহারের জন্য বৈধ নয়।",
      ticket_serial: participant.ticket_serial,
      ticket_code: participant.ticket_code ?? invSlot?.ticket_code,
      public_ticket_id: participant.ticket_code ?? invSlot?.ticket_code,
      ticket_status: "REVOKED",
    };
  }

  if (invSlot) {
    return buildMockPublicTicketDataForSlot(state, invSlot, {
      ownerVerified: false,
    });
  }

  const isPaid =
    reg.payment_status === "PAID" || reg.payment_status === "FREE";
  if (!isPaid) {
    const reservedState = classifyMockReservedState(state, reg);
    const canonicalCode =
      participant.ticket_code ?? formatCanonicalTicketCode(participant.ticket_serial);
    return {
      status: reservedState,
      canonical_state: reservedState,
      can_book: false,
      requires_owner_verification: true,
      message_bn:
        reservedState === "PAYMENT_PENDING"
          ? "আপনার টিকিট বুক করা হয়েছে। অনুগ্রহ করে পেমেন্ট সম্পন্ন করুন।"
          : "এই টিকিটটি ইতোমধ্যে বুক করা হয়েছে।",
      public_ticket_id: canonicalCode,
      ticket_code: canonicalCode,
      ticket_serial: participant.ticket_serial,
      ticket_inventory_status: "RESERVED",
      booking_status: deriveBookingStatus(state, reg),
      payment_status: reg.payment_status,
      payment_deadline_at: reg.payment_deadline_at ?? null,
      channel: reg.channel,
      qr_token: null,
    };
  }

  const trackingCode = family?.tracking_code || "";
  const canonicalCode =
    participant.ticket_code ?? formatCanonicalTicketCode(participant.ticket_serial);
  const gateCheck = state.eventCheckins.find(
    (c) => c.participant_id === participant.id && c.check_type === "GATE_ARRIVAL"
  );
  return {
    status: "ACTIVE",
    canonical_state: "SOLD",
    can_book: false,
    requires_owner_verification: false,
    message_bn: "এই টিকিটটি ইতোমধ্যে বিক্রি হয়েছে।",
    participant_id: participant.id,
    public_ticket_id: canonicalCode,
    ticket_serial: participant.ticket_serial,
    ticket_code: canonicalCode,
    ticket_inventory_status: "SOLD",
    reserved_until: null,
    tracking_code: trackingCode,
    name: participant.name,
    age_category_label_bn: participant.age_category_label_bn,
    fee_snapshot: participant.fee_snapshot,
    food_preference: participant.food_preference,
    tshirt_size: participant.tshirt_size,
    channel: reg.channel,
    canonical_channel: normalizeCanonicalChannel(reg.channel),
    booking_status: deriveBookingStatus(state, reg),
    payment_deadline_at: reg.payment_deadline_at ?? null,
    expired_at: reg.expired_at ?? null,
    expiry_reason: reg.expiry_reason ?? "",
    registration_status: reg.registration_status,
    payment_status: reg.payment_status,
    due_amount: reg.due_amount,
    ticket_status: ticket.status,
    already_checked_in: Boolean(gateCheck),
    checked_in_at: gateCheck?.device_timestamp ?? null,
    qr_token: qr.token,
    photo_url:
      participant.photo_status === "APPROVED"
        ? participant.photo_url ?? null
        : null,
    photo_status: participant.photo_status ?? "NONE",
    photo_rejection_reason:
      participant.photo_status === "REJECTED"
        ? participant.photo_rejection_reason ?? ""
        : "",
  };
}

export function findMockTicketByCodeAndPhone(
  ticketCode: string,
  normalizedMobile: string
): PublicDigitalTicketData | null {
  const state = loadState();
  const sweepRes = sweepExpiredMockReservations(state);
  if (sweepRes.releasedCount > 0) saveState(state);

  const cleanCode = normalizeTicketNumber(ticketCode);
  if (!isValidTicketNumber(cleanCode)) {
    return null;
  }
  const cleanPhone = normalizeBdPhone(normalizedMobile);

  // Match participant assigned to this Ticket ID via ticketInventory or participants.ticket_code
  const invSlot = state.ticketInventory.find(
    (inv) =>
      inv.ticket_code === cleanCode &&
      inv.inventory_status !== "AVAILABLE" &&
      Boolean(inv.participant_id)
  );
  const participant =
    (invSlot?.participant_id
      ? state.participants.find((p) => p.id === invSlot.participant_id)
      : null) ||
    state.participants.find(
      (p) =>
        (p.ticket_code || formatCanonicalTicketCode(p.ticket_serial)) === cleanCode
    );

  if (!participant) {
    return null;
  }

  const reg = state.registrations.find((r) => r.id === participant.registration_id);
  const family = state.families.find((f) => f.id === participant.family_id);
  if (!reg || !family) {
    return null;
  }

  const partPhone = normalizeBdPhone(participant.phone || "");
  const famPhone = normalizeBdPhone(family.primary_phone || "");
  if (partPhone !== cleanPhone && famPhone !== cleanPhone) {
    return null;
  }

  if (invSlot) {
    return buildMockPublicTicketDataForSlot(state, invSlot, {
      ownerVerified: true,
    });
  }

  const ensured = ensureTicketAndQrForParticipant(
    state,
    participant,
    reg.channel,
    reg.registration_status
  );
  if (ensured.mutated) saveState(state);

  const isRevoked =
    ensured.ticket.status === "REVOKED" ||
    reg.registration_status === "VOID" ||
    reg.registration_status === "REJECTED";

  if (isRevoked) {
    const isExpired = reg.booking_status === "EXPIRED";
    const canonical = isExpired ? "EXPIRED" : "CANCELLED";
    return {
      status: canonical,
      canonical_state: canonical,
      message_bn: isExpired
        ? "এই টিকিট বুকিংয়ের মেয়াদোত্তীর্ণ হয়েছে।"
        : "এই টিকিটটি বাতিল বা ভয়েড করা হয়েছে। প্রয়োজনে আয়োজক কমিটির সাথে যোগাযোগ করুন।",
      ticket_serial: participant.ticket_serial,
      ticket_code: cleanCode,
      public_ticket_id: cleanCode,
      name: participant.name,
      registration_status: reg.registration_status,
      payment_status: reg.payment_status,
      ticket_status: "REVOKED",
      already_checked_in: false,
      checked_in_at: null,
      qr_token: null,
    };
  }

  const gateCheck = state.eventCheckins.find(
    (c) => c.participant_id === participant.id && c.check_type === "GATE_ARRIVAL"
  );
  const effectiveQr =
    ensured.qrToken?.status === "ACTIVE" ? ensured.qrToken.token : null;
  const isPaid =
    reg.payment_status === "PAID" || reg.payment_status === "FREE";
  const canonical: "SOLD" | "BOOKED" | "PAYMENT_PENDING" = isPaid
    ? "SOLD"
    : classifyMockReservedState(state, reg);

  return {
    status: canonical === "SOLD" ? "ACTIVE" : canonical,
    canonical_state: canonical,
    can_book: false,
    requires_owner_verification: false,
    message_bn: isPaid
      ? "এই টিকিটটি ইতোমধ্যে বিক্রি হয়েছে।"
      : canonical === "PAYMENT_PENDING"
        ? "আপনার টিকিট বুক করা হয়েছে। অনুগ্রহ করে পেমেন্ট সম্পন্ন করুন।"
        : "এই টিকিটটি ইতোমধ্যে বুক করা হয়েছে।",
    participant_id: participant.id,
    public_ticket_id: cleanCode,
    ticket_serial: participant.ticket_serial,
    ticket_code: cleanCode,
    ticket_inventory_status: isPaid ? "SOLD" : "RESERVED",
    reserved_until: null,
    tracking_code: family.tracking_code,
    name: participant.name,
    age_category_label_bn: participant.age_category_label_bn,
    fee_snapshot: participant.fee_snapshot,
    food_preference: participant.food_preference,
    tshirt_size: participant.tshirt_size,
    channel: reg.channel,
    canonical_channel: normalizeCanonicalChannel(reg.channel),
    booking_status: deriveBookingStatus(state, reg),
    payment_deadline_at: reg.payment_deadline_at ?? null,
    expired_at: reg.expired_at ?? null,
    expiry_reason: reg.expiry_reason ?? "",
    registration_status: reg.registration_status,
    payment_status: reg.payment_status,
    due_amount: reg.due_amount,
    ticket_status: ensured.ticket.status,
    already_checked_in: Boolean(gateCheck),
    checked_in_at: gateCheck?.device_timestamp ?? null,
    qr_token: effectiveQr,
    photo_url:
      participant.photo_status === "APPROVED"
        ? participant.photo_url ?? null
        : null,
    photo_status: participant.photo_status ?? "NONE",
    photo_rejection_reason:
      participant.photo_status === "REJECTED"
        ? participant.photo_rejection_reason ?? ""
        : "",
  };
}

export function verifyMockParticipantForPhotoUpload(input: {
  participantId: string;
  phone: string;
  trackingCode?: string;
  qrToken?: string;
}): { participantId: string; participantName: string; trackingCode: string } {
  const state = loadState();
  const participant = state.participants.find((p) => p.id === input.participantId);
  if (!participant) {
    throw new MockStoreError("NOT_FOUND", "অংশগ্রহণকারী পাওয়া যায়নি।", 404);
  }
  const reg = state.registrations.find((r) => r.id === participant.registration_id);
  const family = state.families.find((f) => f.id === participant.family_id);
  if (!reg || !family) {
    throw new MockStoreError("NOT_FOUND", "নিবন্ধন পাওয়া যায়নি।", 404);
  }
  if (reg.registration_status === "VOID" || reg.registration_status === "REJECTED") {
    throw new MockStoreError(
      "REGISTRATION_INACTIVE",
      "বাতিল বা ভয়েডকৃত নিবন্ধনে ছবি জমা দেওয়া যাবে না।",
      403
    );
  }

  const normalizedInputPhone = normalizeBdPhone(input.phone);
  const phoneMatches =
    normalizeBdPhone(participant.phone) === normalizedInputPhone ||
    normalizeBdPhone(family.primary_phone) === normalizedInputPhone;

  if (!phoneMatches) {
    throw new MockStoreError(
      "PHONE_MISMATCH",
      "প্রদত্ত মোবাইল নম্বরটি এই অংশগ্রহণকারীর নিবন্ধিত নম্বরের সাথে মেলেনি।",
      403
    );
  }

  let ownershipVerified = false;
  if (input.trackingCode?.trim()) {
    if (
      family.tracking_code.toUpperCase() ===
      input.trackingCode.trim().toUpperCase()
    ) {
      ownershipVerified = true;
    }
  }
  if (!ownershipVerified && input.qrToken?.trim()) {
    const cleanToken = extractQrTokenFromInput(input.qrToken);
    if (cleanToken.length >= 16) {
      const tokenHash = hashQrToken(cleanToken);
      const qr = state.qrTokens.find(
        (q) =>
          q.participant_id === participant.id &&
          q.token_hash === tokenHash &&
          q.status === "ACTIVE"
      );
      if (qr) ownershipVerified = true;
    }
  }

  if (!ownershipVerified) {
    throw new MockStoreError(
      "OWNERSHIP_VERIFICATION_FAILED",
      "ট্র্যাকিং কোড বা টিকিট লিংক যাচাই করা যায়নি।",
      403
    );
  }

  return {
    participantId: participant.id,
    participantName: participant.name,
    trackingCode: family.tracking_code,
  };
}

export function submitMockParticipantPhoto(input: {
  participantId: string;
  phone: string;
  trackingCode?: string;
  qrToken?: string;
  photoUrl: string;
}): {
  participant_id: string;
  photo_status: ParticipantPhotoStatus;
  message_bn: string;
} {
  const verified = verifyMockParticipantForPhotoUpload(input);
  const state = loadState();
  const participant = state.participants.find(
    (p) => p.id === verified.participantId
  )!;
  const now = new Date().toISOString();

  participant.photo_url = input.photoUrl;
  participant.photo_status = "PENDING";
  participant.photo_rejection_reason = "";
  participant.photo_submitted_at = now;
  participant.photo_reviewed_at = null;
  participant.photo_reviewed_by = null;

  appendAudit(
    state,
    { type: "PARTICIPANT", id: participant.id, name: participant.name },
    "PARTICIPANT_PHOTO_SUBMITTED",
    "participants",
    participant.id,
    {
      tracking_code: verified.trackingCode,
      ticket_serial: participant.ticket_serial,
    }
  );
  saveState(state);

  return {
    participant_id: participant.id,
    photo_status: "PENDING",
    message_bn:
      "আপনার ছবি সফলভাবে জমা হয়েছে! অ্যাডমিন অনুমোদনের পর ডিজিটাল টিকিটে প্রদর্শিত হবে।",
  };
}

export function moderateMockParticipantPhoto(
  actor: AdminSessionUser,
  input: {
    participantId: string;
    action: "APPROVE" | "REJECT" | "REMOVE";
    reason?: string;
  }
): {
  participant_id: string;
  photo_url: string | null;
  photo_status: ParticipantPhotoStatus;
  photo_rejection_reason: string;
  photo_reviewed_at: string;
  photo_reviewed_by: string;
} {
  const state = loadState();
  const participant = state.participants.find((p) => p.id === input.participantId);
  if (!participant) {
    throw new MockStoreError("NOT_FOUND", "অংশগ্রহণকারী পাওয়া যায়নি।", 404);
  }
  const now = new Date().toISOString();
  const reviewer = actor.name_bn || actor.email;

  if (input.action === "APPROVE") {
    if (!participant.photo_url) {
      throw new MockStoreError(
        "NO_PHOTO",
        "অনুমোদনের জন্য কোনো ছবি জমা দেওয়া হয়নি।",
        400
      );
    }
    participant.photo_status = "APPROVED";
    participant.photo_rejection_reason = "";
    participant.photo_reviewed_at = now;
    participant.photo_reviewed_by = reviewer;
  } else if (input.action === "REJECT") {
    participant.photo_status = "REJECTED";
    participant.photo_rejection_reason =
      input.reason?.trim() || "স্পষ্ট মুখাবয়বসহ ছবি পুনরায় আপলোড করুন।";
    participant.photo_reviewed_at = now;
    participant.photo_reviewed_by = reviewer;
  } else {
    participant.photo_url = null;
    participant.photo_status = "NONE";
    participant.photo_rejection_reason = "";
    participant.photo_submitted_at = null;
    participant.photo_reviewed_at = now;
    participant.photo_reviewed_by = reviewer;
  }

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    `PARTICIPANT_PHOTO_${input.action}ED`,
    "participants",
    participant.id,
    {
      ticket_serial: participant.ticket_serial,
      reason: participant.photo_rejection_reason || undefined,
    }
  );
  saveState(state);

  return {
    participant_id: participant.id,
    photo_url: participant.photo_url ?? null,
    photo_status: participant.photo_status ?? "NONE",
    photo_rejection_reason: participant.photo_rejection_reason ?? "",
    photo_reviewed_at: now,
    photo_reviewed_by: reviewer,
  };
}

export function regenerateMockParticipantQrToken(
  actor: AdminSessionUser,
  participantId: string,
  reason: string
): { qr_token: string; ticket_serial: number; participant_id: string } {
  const state = loadState();
  const participant = state.participants.find((p) => p.id === participantId);
  if (!participant) {
    throw new MockStoreError("NOT_FOUND", "অংশগ্রহণকারী পাওয়া যায়নি।", 404);
  }
  const reg = state.registrations.find((r) => r.id === participant.registration_id);
  if (!reg) {
    throw new MockStoreError("NOT_FOUND", "নিবন্ধন পাওয়া যায়নি।", 404);
  }
  if (reg.registration_status === "VOID" || reg.registration_status === "REJECTED") {
    throw new MockStoreError(
      "TICKET_INACTIVE",
      "বাতিল বা ভয়েডকৃত নিবন্ধনের QR পুনরায় তৈরি করা যাবে না।",
      400
    );
  }

  const isLegacyUnmigrated =
    !participant.ticket_code && participant.ticket_serial > 500;
  if (isLegacyUnmigrated) {
    throw new MockStoreError(
      "PAPER_BOOK_NO_QR",
      "পেপার বুক টিকিটে ডিজিটাল QR কোড প্রযোজ্য নয়।",
      400
    );
  }

  const ensured = ensureTicketAndQrForParticipant(
    state,
    participant,
    reg.channel,
    reg.registration_status
  );
  if (ensured.ticket.status === "REVOKED") {
    throw new MockStoreError(
      "TICKET_REVOKED",
      "বাতিলকৃত টিকিটের QR কোড পুনরায় তৈরি করা যাবে না।",
      400
    );
  }

  const invRow = state.ticketInventory.find(
    (inv) => inv.participant_id === participant.id
  );
  let newSecret = "";
  let newHash = "";
  if (invRow) {
    invRow.qr_key_version = (invRow.qr_key_version ?? 1) + 1;
    newSecret = deriveUnifiedSlotQrToken(
      DEFAULT_EVENT.id,
      invRow.ticket_code,
      invRow.qr_key_version
    );
    newHash = hashQrToken(newSecret);
    invRow.qr_token_hash = newHash;
    invRow.updated_at = new Date().toISOString();
  } else {
    newSecret = `SSDP27.${crypto.randomBytes(24).toString("base64url")}`;
    newHash = hashQrToken(newSecret);
    while (state.qrTokens.some((q) => q.token_hash === newHash)) {
      newSecret = `SSDP27.${crypto.randomBytes(24).toString("base64url")}`;
      newHash = hashQrToken(newSecret);
    }
  }

  if (ensured.qrToken) {
    ensured.qrToken.token = newSecret;
    ensured.qrToken.token_hash = newHash;
    ensured.qrToken.status = "ACTIVE";
    ensured.qrToken.revoked_at = null;
  } else {
    state.qrTokens.push({
      id: crypto.randomUUID(),
      ticket_id: ensured.ticket.id,
      participant_id: participant.id,
      token: newSecret,
      token_hash: newHash,
      status: "ACTIVE",
      revoked_at: null,
      created_at: new Date().toISOString(),
    });
  }

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "TICKET_QR_REGENERATED",
    "qr_tokens",
    ensured.ticket.id,
    {
      participant_id: participant.id,
      ticket_serial: participant.ticket_serial,
      reason,
    }
  );
  saveState(state);

  return {
    qr_token: newSecret,
    ticket_serial: participant.ticket_serial,
    participant_id: participant.id,
  };
}

// ----------------------------------------------------------------------------
// BUILDING MANAGEMENT & BUILDING-WISE REPORT HELPERS
// ----------------------------------------------------------------------------

function resolveBuildingInput(
  state: MockDbState,
  buildingId: string | null,
  customBuildingName: string
): { building_id: string | null; custom_building_name: string } {
  const trimmedId = buildingId?.trim() || "";
  if (!trimmedId) {
    return {
      building_id: null,
      custom_building_name: customBuildingName.trim(),
    };
  }

  const building = state.buildings.find((b) => b.id === trimmedId);
  if (!building || !building.is_active) {
    throw new MockStoreError(
      "INVALID_BUILDING",
      "সঠিক বিল্ডিং / বাসার নাম নির্বাচন করুন।",
      400
    );
  }

  const cleanCustom = customBuildingName.trim();
  if (building.is_other) {
    if (cleanCustom.length < 2) {
      throw new MockStoreError(
        "CUSTOM_BUILDING_REQUIRED",
        "\"অন্যান্য\" নির্বাচন করলে বিল্ডিং / বাসার নাম লিখুন (কমপক্ষে ২ অক্ষর)।",
        400
      );
    }
    return { building_id: building.id, custom_building_name: cleanCustom };
  }

  return { building_id: building.id, custom_building_name: "" };
}

function resolveFamilyBuildingDisplay(
  state: MockDbState,
  family: MockFamily
): string {
  if (!family.building_id) {
    return family.custom_building_name?.trim()
      ? family.custom_building_name.trim()
      : "উল্লেখ নেই (Not Specified)";
  }
  const building = state.buildings.find((b) => b.id === family.building_id);
  if (!building) {
    return "উল্লেখ নেই (Not Specified)";
  }
  if (building.is_other) {
    const custom = family.custom_building_name?.trim();
    return custom ? `${building.name_bn} — ${custom}` : building.name_bn;
  }
  return building.name_bn;
}

export function listMockBuildings(includeInactive = false): BuildingOption[] {
  const state = loadState();
  return [...state.buildings]
    .filter((b) => includeInactive || b.is_active)
    .sort((a, b) => a.display_order - b.display_order);
}

export function createMockBuilding(
  actor: AdminSessionUser,
  input: { name_bn: string; display_order?: number; is_active?: boolean }
): BuildingOption {
  const state = loadState();
  const normalized = input.name_bn.trim().toLowerCase();
  const duplicate = state.buildings.some(
    (b) => b.name_bn.trim().toLowerCase() === normalized
  );
  if (duplicate) {
    throw new MockStoreError(
      "DUPLICATE_BUILDING",
      `"${input.name_bn.trim()}" নামের বিল্ডিং ইতিপূর্বে যুক্ত রয়েছে।`,
      409
    );
  }

  const now = new Date().toISOString();
  const building: BuildingOption = {
    id: `bld-${crypto.randomUUID().slice(0, 8)}`,
    event_id: DEFAULT_EVENT.id,
    name_bn: input.name_bn.trim(),
    is_other: false,
    is_active: input.is_active ?? true,
    display_order: input.display_order ?? state.buildings.length + 1,
    created_at: now,
    updated_at: now,
  };
  state.buildings.push(building);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "BUILDING_CREATED",
    "buildings",
    building.id,
    { name_bn: building.name_bn }
  );
  saveState(state);
  return building;
}

export function updateMockBuilding(
  actor: AdminSessionUser,
  id: string,
  patch: Partial<{ name_bn: string; display_order: number; is_active: boolean }>
): BuildingOption {
  const state = loadState();
  const building = state.buildings.find((b) => b.id === id);
  if (!building) {
    throw new MockStoreError("NOT_FOUND", "বিল্ডিংটি পাওয়া যায়নি।", 404);
  }

  if (patch.name_bn !== undefined) {
    const normalized = patch.name_bn.trim().toLowerCase();
    const duplicate = state.buildings.some(
      (b) => b.id !== id && b.name_bn.trim().toLowerCase() === normalized
    );
    if (duplicate) {
      throw new MockStoreError(
        "DUPLICATE_BUILDING",
        `"${patch.name_bn.trim()}" নামের বিল্ডিং ইতিপূর্বে রয়েছে।`,
        409
      );
    }
    building.name_bn = patch.name_bn.trim();
  }
  if (patch.display_order !== undefined) {
    building.display_order = patch.display_order;
  }
  if (patch.is_active !== undefined) {
    building.is_active = patch.is_active;
  }
  building.updated_at = new Date().toISOString();

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "BUILDING_UPDATED",
    "buildings",
    building.id,
    { name_bn: building.name_bn, patch }
  );
  saveState(state);
  return building;
}

export function getMockBuildingSummaryReport(): BuildingSummaryReportRow[] {
  const state = loadState();
  const sortedBuildings = [...state.buildings].sort(
    (a, b) => a.display_order - b.display_order
  );

  const activeRegs = state.registrations.filter(
    (r) =>
      r.registration_status !== "REJECTED" && r.registration_status !== "VOID"
  );

  const countsMap = new Map<
    string,
    {
      total_families: number;
      total_participants: number;
      paid_participants: number;
      pending_participants: number;
    }
  >();

  const ensureBucket = (key: string) => {
    let b = countsMap.get(key);
    if (!b) {
      b = {
        total_families: 0,
        total_participants: 0,
        paid_participants: 0,
        pending_participants: 0,
      };
      countsMap.set(key, b);
    }
    return b;
  };

  for (const reg of activeRegs) {
    const family = state.families.find((f) => f.id === reg.family_id);
    if (!family) continue;
    const key = family.building_id || "NOT_SPECIFIED";
    const bucket = ensureBucket(key);
    const memberCount = state.participants.filter(
      (p) => p.registration_id === reg.id
    ).length;

    bucket.total_families += 1;
    bucket.total_participants += memberCount;

    if (reg.payment_status === "PAID" || reg.payment_status === "FREE") {
      bucket.paid_participants += memberCount;
    } else if (
      reg.payment_status === "PENDING_VERIFICATION" ||
      reg.payment_status === "UNPAID" ||
      reg.payment_status === "PARTIAL"
    ) {
      bucket.pending_participants += memberCount;
    }
  }

  const rows: BuildingSummaryReportRow[] = sortedBuildings.map((b) => {
    const c = countsMap.get(b.id) ?? {
      total_families: 0,
      total_participants: 0,
      paid_participants: 0,
      pending_participants: 0,
    };
    return {
      filter_key: b.id,
      building_id: b.id,
      building_name_bn: b.name_bn,
      is_other: b.is_other,
      is_active: b.is_active,
      ...c,
    };
  });

  const legacyCounts = countsMap.get("NOT_SPECIFIED");
  if (legacyCounts && legacyCounts.total_families > 0) {
    rows.push({
      filter_key: "NOT_SPECIFIED",
      building_id: null,
      building_name_bn: "উল্লেখ নেই (Not Specified)",
      is_other: false,
      is_active: true,
      ...legacyCounts,
    });
  }

  return rows;
}

export function revokeMockParticipantTicket(
  actor: AdminSessionUser,
  participantId: string,
  reason: string
): void {
  if (actor.role === "HISHAB") {
    throw new MockStoreError(
      "FORBIDDEN",
      "হিসাব (Hishab) রোল থেকে টিকিট বাতিল করা নিষিদ্ধ।",
      403
    );
  }
  if (!canCancelTicket(actor)) {
    throw new MockStoreError(
      "FORBIDDEN",
      "টিকিট বাতিল করার অনুমতি আপনার নেই।",
      403
    );
  }
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) {
    throw new MockStoreError(
      "VALIDATION_ERROR",
      "বাতিলের কারণ কমপক্ষে ৩ অক্ষরে লিখুন।",
      400
    );
  }

  const state = loadState();
  const participant = state.participants.find((p) => p.id === participantId);
  if (!participant) {
    throw new MockStoreError("NOT_FOUND", "অংশগ্রহণকারী পাওয়া যায়নি।", 404);
  }
  const reg = state.registrations.find((r) => r.id === participant.registration_id);
  if (!reg) {
    throw new MockStoreError("NOT_FOUND", "নিবন্ধন পাওয়া যায়নি।", 404);
  }
  const ensured = ensureTicketAndQrForParticipant(
    state,
    participant,
    reg.channel,
    reg.registration_status
  );

  const now = new Date().toISOString();
  ensured.ticket.status = "REVOKED";
  ensured.ticket.revoked_reason = cleanReason;
  ensured.ticket.revoked_at = now;
  if (ensured.qrToken) {
    ensured.qrToken.status = "REVOKED";
    ensured.qrToken.revoked_at = now;
  }

  const slot = state.ticketInventory.find(
    (s) =>
      s.participant_id === participant.id ||
      (participant.ticket_code && s.ticket_code === participant.ticket_code)
  );
  if (slot && (slot.inventory_status === "RESERVED" || slot.inventory_status === "SOLD")) {
    const prevStatus = slot.inventory_status;
    slot.inventory_status = "CANCELLED";
    slot.cancelled_at = now;
    slot.cancel_reason = cleanReason;
    slot.reserved_until = null;
    slot.updated_at = now;

    state.ticketLifecycleLogs.unshift({
      id: crypto.randomUUID(),
      event_id: DEFAULT_EVENT.id,
      ticket_id: slot.id,
      ticket_code: slot.ticket_code,
      previous_status: prevStatus,
      new_status: "CANCELLED",
      actor_type: actor.role,
      actor_id: actor.id,
      actor_name: actor.name_bn,
      reason: `TICKET_REVOKED: ${cleanReason}`,
      metadata: {
        action_type: "TICKET_REVOKED",
        ticket_uuid: slot.id,
        ticket_number: slot.ticket_code,
        actor_user_id: actor.id,
        actor_role: actor.role,
        reason: cleanReason,
        participant_id: participant.id,
        registration_id: reg.id,
      },
      created_at: now,
    });
  }

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "TICKET_REVOKED",
    "tickets",
    slot?.id ?? ensured.ticket.id,
    {
      module: "TICKET",
      ticket_uuid: slot?.id ?? null,
      ticket_number: slot?.ticket_code ?? participant.ticket_code ?? null,
      previous_status: slot ? "RESERVED_OR_SOLD" : ensured.ticket.status,
      new_status: "CANCELLED",
      action_type: "TICKET_REVOKED",
      actor_user_id: actor.id,
      actor_role: actor.role,
      participant_id: participant.id,
      registration_id: reg.id,
      ticket_serial: participant.ticket_serial,
      reason: cleanReason,
    }
  );
  saveState(state);
  if (slot) {
    emitAdminRealtimePulse({
      type: "INVENTORY_CHANGED",
      ticket_code: slot.ticket_code,
    });
  }
}

export function listMockPrintableTickets(filters?: {
  serialFrom?: number;
  serialTo?: number;
  channel?: string;
  paymentStatus?: string;
}): PrintableTicketData[] {
  const state = loadState();
  let mutated = false;
  const rows: PrintableTicketData[] = [];

  for (const p of state.participants) {
    const reg = state.registrations.find((r) => r.id === p.registration_id);
    const family = state.families.find((f) => f.id === p.family_id);
    if (!reg || !family) continue;
    if (reg.registration_status === "VOID" || reg.registration_status === "REJECTED") {
      continue;
    }

    if (filters?.serialFrom && p.ticket_serial < filters.serialFrom) continue;
    if (filters?.serialTo && p.ticket_serial > filters.serialTo) continue;
    if (
      filters?.channel &&
      filters.channel !== "ALL" &&
      reg.channel !== filters.channel
    ) {
      continue;
    }
    if (
      filters?.paymentStatus &&
      filters.paymentStatus !== "ALL" &&
      reg.payment_status !== filters.paymentStatus
    ) {
      continue;
    }

    const ensured = ensureTicketAndQrForParticipant(
      state,
      p,
      reg.channel,
      reg.registration_status
    );
    if (ensured.mutated) mutated = true;

    const inv = state.ticketInventory.find((i) => i.participant_id === p.id);
    const ticketCode = p.ticket_code ?? inv?.ticket_code;
    const isPaperBook =
      !ticketCode && (reg.channel === "OFFLINE_BOOK" || p.ticket_serial > 500);

    rows.push({
      participant_id: p.id,
      registration_id: reg.id,
      tracking_code: family.tracking_code,
      ticket_serial: p.ticket_serial,
      ticket_code: ticketCode,
      ticket_inventory_status: inv?.inventory_status,
      channel: reg.channel,
      is_paper_book: isPaperBook,
      is_blank_template: false,
      registration_status: reg.registration_status,
      payment_status: reg.payment_status,
      due_amount: reg.due_amount,
      name: p.name,
      phone: p.phone,
      address: p.address,
      age_category_label_bn: p.age_category_label_bn,
      fee_snapshot: p.fee_snapshot,
      food_preference: p.food_preference,
      tshirt_size: p.tshirt_size,
      special_needs: p.special_needs,
      remarks: p.remarks,
      qr_token: isPaperBook ? null : ensured.qrToken?.token ?? null,
      ticket_status: ensured.ticket.status,
    });
  }

  if (mutated) saveState(state);
  return rows.sort((a, b) => a.ticket_serial - b.ticket_serial);
}

export function generateMockBlankPaperBookTickets(
  fromSerial: number,
  toSerial: number
): PrintableTicketData[] {
  if (
    fromSerial < 501 ||
    toSerial > 1000 ||
    fromSerial > toSerial ||
    toSerial - fromSerial + 1 > 500
  ) {
    throw new MockStoreError(
      "INVALID_PAPER_RANGE",
      "ব্ল্যাংক পেপার বুক প্রিন্টের জন্য ৫০১–১০০০ এর মধ্যে সঠিক রেঞ্জ দিন।",
      400
    );
  }

  const tickets: PrintableTicketData[] = [];
  for (let s = fromSerial; s <= toSerial; s++) {
    tickets.push({
      participant_id: `blank-${s}`,
      registration_id: `blank-reg-${s}`,
      tracking_code: "",
      ticket_serial: s,
      channel: "OFFLINE_BOOK",
      is_paper_book: true,
      is_blank_template: true,
      registration_status: "PENDING",
      payment_status: "UNPAID",
      due_amount: 0,
      name: "",
      phone: "",
      address: "",
      age_category_label_bn: "",
      fee_snapshot: 0,
      food_preference: "আমিষ",
      tshirt_size: "NONE",
      special_needs: "",
      remarks: "",
      qr_token: null, // Strictly NO QR code on Paper Book preprinted tickets
      ticket_status: "ACTIVE",
    });
  }
  return tickets;
}

export function listMockQrStickers(filters?: {
  seqFrom?: number;
  seqTo?: number;
  status?: string;
}): QrStickerItem[] {
  const state = loadState();
  const swept = sweepExpiredMockReservations(state);
  if (swept.releasedCount > 0) saveState(state);

  const partMap = new Map(state.participants.map((p) => [p.id, p]));
  const regMap = new Map(state.registrations.map((r) => [r.id, r]));
  const famMap = new Map(state.families.map((f) => [f.id, f]));
  const activeQrByPart = new Map<string, string>();
  for (const q of state.qrTokens) {
    if (q.status === "ACTIVE") {
      activeQrByPart.set(q.participant_id, q.token);
    }
  }

  return state.ticketInventory
    .filter((inv) => {
      if (filters?.seqFrom && inv.ticket_seq < filters.seqFrom) return false;
      if (filters?.seqTo && inv.ticket_seq > filters.seqTo) return false;
      if (
        filters?.status &&
        filters.status !== "ALL" &&
        inv.inventory_status !== filters.status
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => a.ticket_seq - b.ticket_seq)
    .map((inv) => {
      const part = inv.participant_id ? partMap.get(inv.participant_id) : null;
      const reg = inv.registration_id ? regMap.get(inv.registration_id) : null;
      const fam = reg ? famMap.get(reg.family_id) : null;
      const existingToken = inv.participant_id
        ? activeQrByPart.get(inv.participant_id)
        : undefined;
      const qrToken =
        existingToken ||
        deriveUnifiedSlotQrToken(
          DEFAULT_EVENT.id,
          inv.ticket_code,
          inv.qr_key_version ?? 1
        );

      return {
        ticket_seq: inv.ticket_seq,
        ticket_code: inv.ticket_code,
        inventory_status: inv.inventory_status,
        sales_channel: (inv.sales_channel as RegistrationChannel) ?? null,
        participant_name: part?.name ?? null,
        tracking_code: fam?.tracking_code ?? null,
        qr_token: qrToken,
        qr_key_version: inv.qr_key_version ?? 1,
        print_count: inv.print_count ?? 0,
        last_printed_at: inv.last_printed_at ?? null,
      };
    });
}

export function recordMockPrintBatch(
  actor: AdminSessionUser,
  input: {
    batch_type: "DIGITAL_BULK" | "PAPER_BOOK_BLANK" | "QR_STICKER_SHEET";
    serial_start: number | null;
    serial_end: number | null;
    filter_channel: string | null;
    filter_payment_status: string | null;
    ticket_count: number;
    notes?: string;
  }
): PrintBatchRecord {
  const state = loadState();
  const now = new Date().toISOString();
  const batch: PrintBatchRecord = {
    id: crypto.randomUUID(),
    batch_type: input.batch_type,
    serial_start: input.serial_start,
    serial_end: input.serial_end,
    filter_channel: input.filter_channel,
    filter_payment_status: input.filter_payment_status,
    ticket_count: input.ticket_count,
    printed_by_name: actor.name_bn,
    notes: input.notes || "",
    created_at: now,
  };
  state.printBatches.unshift(batch);

  if (
    (input.batch_type === "QR_STICKER_SHEET" ||
      input.batch_type === "DIGITAL_BULK") &&
    input.serial_start !== null &&
    input.serial_end !== null
  ) {
    for (const inv of state.ticketInventory) {
      if (
        inv.ticket_seq >= input.serial_start &&
        inv.ticket_seq <= input.serial_end
      ) {
        inv.print_count = (inv.print_count ?? 0) + 1;
        inv.last_printed_at = now;
        inv.updated_at = now;
      }
    }
  }

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    `PRINT_BATCH_${input.batch_type}`,
    "print_batches",
    batch.id,
    {
      serial_start: input.serial_start,
      serial_end: input.serial_end,
      ticket_count: input.ticket_count,
    }
  );
  saveState(state);
  return batch;
}

export function recordMockTicketReprint(
  actor: AdminSessionUser,
  participantId: string,
  reason: string
): { reprint: TicketReprintRecord; ticket: PrintableTicketData } {
  const state = loadState();
  const all = listMockPrintableTickets();
  const target = all.find((t) => t.participant_id === participantId);
  if (!target) {
    throw new MockStoreError("NOT_FOUND", "টিকিটটি পাওয়া যায়নি।", 404);
  }

  const now = new Date().toISOString();
  const invRow = state.ticketInventory.find(
    (inv) => inv.participant_id === target.participant_id
  );
  if (invRow) {
    invRow.print_count = (invRow.print_count ?? 0) + 1;
    invRow.last_printed_at = now;
    invRow.updated_at = now;
  }

  const reprint: TicketReprintRecord = {
    id: crypto.randomUUID(),
    participant_id: target.participant_id,
    participant_name: target.name,
    ticket_serial: target.ticket_serial,
    reason,
    reprinted_by_name: actor.name_bn,
    created_at: now,
  };

  state.ticketReprints.unshift(reprint);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "TICKET_REPRINTED",
    "ticket_reprints",
    reprint.id,
    {
      ticket_serial: target.ticket_serial,
      participant_name: target.name,
      reason,
    }
  );
  saveState(state);
  return { reprint, ticket: target };
}

export function listMockPrintHistory(): {
  batches: PrintBatchRecord[];
  reprints: TicketReprintRecord[];
} {
  const state = loadState();
  return {
    batches: state.printBatches,
    reprints: state.ticketReprints,
  };
}

// ============================================================================
// SUPER ADMIN LANDING MEDIA (HERO COVER & PREVIOUS PICNIC GALLERY)
// ============================================================================

export function getMockLandingMedia(): {
  hero_cover_url: string;
  gallery_items: GalleryItem[];
} {
  const state = loadState();
  return {
    hero_cover_url:
      state.landingMedia.heroCoverUrl || DEFAULT_SETTINGS.hero_cover_url,
    gallery_items:
      state.landingMedia.galleryItems ?? DEFAULT_SETTINGS.gallery_items,
  };
}

export function updateMockHeroCover(
  actor: AdminSessionUser,
  heroCoverUrl: string | null
): { hero_cover_url: string; gallery_items: GalleryItem[] } {
  const state = loadState();
  state.landingMedia.heroCoverUrl = heroCoverUrl;
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    heroCoverUrl ? "HERO_COVER_UPDATED" : "HERO_COVER_RESET",
    "event_settings",
    null,
    { hero_cover_url: heroCoverUrl || DEFAULT_SETTINGS.hero_cover_url }
  );
  saveState(state);
  return getMockLandingMedia();
}

export function addMockGalleryItem(
  actor: AdminSessionUser,
  input: { image_url: string; title_bn: string; caption_bn: string }
): { hero_cover_url: string; gallery_items: GalleryItem[] } {
  const state = loadState();
  const current =
    state.landingMedia.galleryItems ?? [...DEFAULT_SETTINGS.gallery_items];
  const item: GalleryItem = {
    id: `g-${crypto.randomBytes(4).toString("hex")}`,
    image_url: input.image_url,
    title_bn: input.title_bn,
    caption_bn: input.caption_bn,
  };
  state.landingMedia.galleryItems = [item, ...current];
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "GALLERY_ITEM_ADDED",
    "event_settings",
    null,
    { id: item.id, title_bn: item.title_bn, image_url: item.image_url }
  );
  saveState(state);
  return getMockLandingMedia();
}

export function removeMockGalleryItem(
  actor: AdminSessionUser,
  itemId: string
): { hero_cover_url: string; gallery_items: GalleryItem[] } {
  const state = loadState();
  const current =
    state.landingMedia.galleryItems ?? [...DEFAULT_SETTINGS.gallery_items];
  state.landingMedia.galleryItems = current.filter((g) => g.id !== itemId);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "GALLERY_ITEM_REMOVED",
    "event_settings",
    null,
    { id: itemId }
  );
  saveState(state);
  return getMockLandingMedia();
}

// ============================================================================
// DYNAMIC COMMITTEE SHOWCASE CRUD (LEVELS, MEMBERS, DEPARTMENTS, ASSIGNMENTS)
// ============================================================================

export function getMockPublicCommitteeShowcase(): PublicCommitteeShowcaseData {
  const state = loadState();
  return hydratePublicCommitteeShowcase(
    state.committee.groups,
    state.committee.members,
    state.committee.departments,
    state.committee.assignments,
    "mock"
  );
}

export function getMockAdminCommitteeData(): AdminCommitteeData {
  const state = loadState();
  return {
    groups: state.committee.groups
      .slice()
      .sort((a, b) => a.display_order - b.display_order),
    members: state.committee.members
      .slice()
      .sort((a, b) => a.display_order - b.display_order),
    departments: state.committee.departments
      .slice()
      .sort((a, b) => a.display_order - b.display_order),
    assignments: state.committee.assignments
      .slice()
      .sort((a, b) => a.display_order - b.display_order),
    source: "mock",
  };
}

export function createMockCommitteeGroup(
  actor: AdminSessionUser,
  input: {
    name_bn: string;
    subtitle_bn?: string;
    layout_type: CommitteeLayoutType;
    display_order: number;
    is_active?: boolean;
  }
): CommitteeGroup {
  const state = loadState();
  const now = new Date().toISOString();
  const group: CommitteeGroup = {
    id: crypto.randomUUID(),
    event_id: DEFAULT_EVENT.id,
    code: `LEVEL_${state.committee.groups.length + 1}_${crypto.randomBytes(2).toString("hex").toUpperCase()}`,
    name_bn: input.name_bn,
    subtitle_bn: input.subtitle_bn || "",
    layout_type: input.layout_type,
    display_order: input.display_order,
    is_active: input.is_active ?? true,
    created_at: now,
    updated_at: now,
  };
  state.committee.groups.push(group);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "COMMITTEE_GROUP_CREATED",
    "committee_groups",
    group.id,
    { name_bn: group.name_bn }
  );
  saveState(state);
  return group;
}

export function updateMockCommitteeGroup(
  actor: AdminSessionUser,
  id: string,
  patch: Partial<{
    name_bn: string;
    subtitle_bn: string;
    layout_type: CommitteeLayoutType;
    display_order: number;
    is_active: boolean;
  }>
): CommitteeGroup {
  const state = loadState();
  const group = state.committee.groups.find((g) => g.id === id);
  if (!group) {
    throw new MockStoreError("NOT_FOUND", "কমিটি স্তরটি পাওয়া যায়নি।", 404);
  }
  Object.assign(group, patch, { updated_at: new Date().toISOString() });
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "COMMITTEE_GROUP_UPDATED",
    "committee_groups",
    group.id,
    patch as Record<string, unknown>
  );
  saveState(state);
  return group;
}

export function createMockCommitteeMember(
  actor: AdminSessionUser,
  input: {
    group_id: string | null;
    name_bn: string;
    designation_bn: string;
    phone?: string | null;
    biography_bn?: string;
    responsibilities_bn?: string;
    photo_url?: string | null;
    display_order: number;
    is_active?: boolean;
    departments?: Array<{
      department_id: string;
      member_role: DepartmentMemberRole;
      role_label_bn?: string;
    }>;
  }
): CommitteeMember {
  const state = loadState();
  const now = new Date().toISOString();
  const member: CommitteeMember = {
    id: crypto.randomUUID(),
    event_id: DEFAULT_EVENT.id,
    group_id: input.group_id || null,
    name_bn: input.name_bn,
    designation_bn: input.designation_bn,
    phone: input.phone || "",
    biography_bn: input.biography_bn || "",
    responsibilities_bn: input.responsibilities_bn || "",
    photo_url: input.photo_url || null,
    display_order: input.display_order,
    is_active: input.is_active ?? true,
    created_at: now,
    updated_at: now,
  };
  state.committee.members.push(member);

  if (input.departments && input.departments.length > 0) {
    input.departments.forEach((d, idx) => {
      state.committee.assignments.push({
        id: crypto.randomUUID(),
        event_id: DEFAULT_EVENT.id,
        department_id: d.department_id,
        member_id: member.id,
        member_role: d.member_role,
        role_label_bn: d.role_label_bn || "",
        display_order: idx + 1,
        created_at: now,
      });
    });
  }

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "COMMITTEE_MEMBER_CREATED",
    "committee_members",
    member.id,
    { name_bn: member.name_bn, designation_bn: member.designation_bn }
  );
  saveState(state);
  return member;
}

export function updateMockCommitteeMember(
  actor: AdminSessionUser,
  id: string,
  patch: Partial<{
    group_id: string | null;
    name_bn: string;
    designation_bn: string;
    phone: string | null;
    biography_bn: string;
    responsibilities_bn: string;
    photo_url: string | null;
    display_order: number;
    is_active: boolean;
  }>,
  departments?: Array<{
    department_id: string;
    member_role: DepartmentMemberRole;
    role_label_bn?: string;
  }>
): CommitteeMember {
  const state = loadState();
  const member = state.committee.members.find((m) => m.id === id);
  if (!member) {
    throw new MockStoreError("NOT_FOUND", "কমিটি সদস্য পাওয়া যায়নি।", 404);
  }
  Object.assign(member, patch, { updated_at: new Date().toISOString() });

  if (departments !== undefined) {
    state.committee.assignments = state.committee.assignments.filter(
      (a) => a.member_id !== id
    );
    const now = new Date().toISOString();
    departments.forEach((d, idx) => {
      state.committee.assignments.push({
        id: crypto.randomUUID(),
        event_id: DEFAULT_EVENT.id,
        department_id: d.department_id,
        member_id: id,
        member_role: d.member_role,
        role_label_bn: d.role_label_bn || "",
        display_order: idx + 1,
        created_at: now,
      });
    });
  }

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "COMMITTEE_MEMBER_UPDATED",
    "committee_members",
    member.id,
    { name_bn: member.name_bn, updated_fields: Object.keys(patch) }
  );
  saveState(state);
  return member;
}

export function createMockCommitteeDepartment(
  actor: AdminSessionUser,
  input: {
    group_id: string;
    name_bn: string;
    icon_key: DepartmentIconKey;
    description_bn: string;
    responsibilities_bn: string;
    display_order: number;
    is_active?: boolean;
  }
): CommitteeDepartment {
  const state = loadState();
  const now = new Date().toISOString();
  const dept: CommitteeDepartment = {
    id: crypto.randomUUID(),
    event_id: DEFAULT_EVENT.id,
    group_id: input.group_id,
    name_bn: input.name_bn,
    icon_key: input.icon_key,
    description_bn: input.description_bn,
    responsibilities_bn: input.responsibilities_bn,
    display_order: input.display_order,
    is_active: input.is_active ?? true,
    created_at: now,
    updated_at: now,
  };
  state.committee.departments.push(dept);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "COMMITTEE_DEPARTMENT_CREATED",
    "committee_departments",
    dept.id,
    { name_bn: dept.name_bn }
  );
  saveState(state);
  return dept;
}

export function updateMockCommitteeDepartment(
  actor: AdminSessionUser,
  id: string,
  patch: Partial<{
    group_id: string;
    name_bn: string;
    icon_key: DepartmentIconKey;
    description_bn: string;
    responsibilities_bn: string;
    display_order: number;
    is_active: boolean;
  }>,
  assignments?: Array<{
    member_id: string;
    member_role: DepartmentMemberRole;
    role_label_bn?: string;
  }>
): CommitteeDepartment {
  const state = loadState();
  const dept = state.committee.departments.find((d) => d.id === id);
  if (!dept) {
    throw new MockStoreError("NOT_FOUND", "বিভাগটি পাওয়া যায়নি।", 404);
  }
  Object.assign(dept, patch, { updated_at: new Date().toISOString() });

  if (assignments !== undefined) {
    state.committee.assignments = state.committee.assignments.filter(
      (a) => a.department_id !== id
    );
    const now = new Date().toISOString();
    assignments.forEach((a, idx) => {
      state.committee.assignments.push({
        id: crypto.randomUUID(),
        event_id: DEFAULT_EVENT.id,
        department_id: id,
        member_id: a.member_id,
        member_role: a.member_role,
        role_label_bn: a.role_label_bn || "",
        display_order: idx + 1,
        created_at: now,
      });
    });
  }

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "COMMITTEE_DEPARTMENT_UPDATED",
    "committee_departments",
    dept.id,
    { name_bn: dept.name_bn, updated_fields: Object.keys(patch) }
  );
  saveState(state);
  return dept;
}

// ----------------------------------------------------------------------------
// FOOD MENU, SPORTS & GAMES, ENTERTAINMENT & EVENT SCHEDULE (MOCK STORE)
// ----------------------------------------------------------------------------

export function getMockPublicFoodActivities(): PublicFoodActivitiesData {
  const state = loadState();
  return hydratePublicFoodActivities(
    state.foodActivities.food_sections,
    state.foodActivities.food_items,
    state.foodActivities.games,
    state.foodActivities.activities,
    state.foodActivities.schedule,
    "mock"
  );
}

export function getMockAdminFoodActivities(): AdminFoodActivitiesData {
  const state = loadState();
  return {
    food_sections: [...state.foodActivities.food_sections].sort(
      (a, b) => a.display_order - b.display_order
    ),
    food_items: [...state.foodActivities.food_items].sort(
      (a, b) => a.display_order - b.display_order
    ),
    games: [...state.foodActivities.games].sort(
      (a, b) => a.display_order - b.display_order
    ),
    activities: [...state.foodActivities.activities].sort(
      (a, b) => a.display_order - b.display_order
    ),
    schedule: [...state.foodActivities.schedule].sort(
      (a, b) => a.display_order - b.display_order
    ),
    source: "mock",
  };
}

export function updateMockFoodSection(
  actor: AdminSessionUser,
  id: string,
  patch: Partial<{
    title_bn: string;
    subtitle_bn: string;
    approval_status: PublicationStatus;
    pending_note_bn: string;
  }>
): FoodMenuSection {
  const state = loadState();
  const sec = state.foodActivities.food_sections.find((s) => s.id === id);
  if (!sec) {
    throw new MockStoreError("NOT_FOUND", "মেনু সেকশনটি পাওয়া যায়নি।", 404);
  }
  Object.assign(sec, patch, { updated_at: new Date().toISOString() });
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "FOOD_SECTION_UPDATED",
    "food_menu_sections",
    sec.id,
    { section_key: sec.section_key, updated_fields: Object.keys(patch) }
  );
  saveState(state);
  return sec;
}

export function createMockFoodItem(
  actor: AdminSessionUser,
  input: {
    section_key: FoodSectionKey;
    name_bn: string;
    description_bn: string;
    image_url: string | null;
    publication_status: PublicationStatus;
    display_order: number;
    is_active: boolean;
  }
): FoodMenuItem {
  const state = loadState();
  const now = new Date().toISOString();
  const item: FoodMenuItem = {
    id: crypto.randomUUID(),
    event_id: DEFAULT_EVENT.id,
    section_key: input.section_key,
    name_bn: input.name_bn,
    description_bn: input.description_bn,
    image_url: input.image_url,
    publication_status: input.publication_status,
    display_order: input.display_order,
    is_active: input.is_active,
    created_at: now,
    updated_at: now,
  };
  state.foodActivities.food_items.push(item);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "FOOD_ITEM_CREATED",
    "food_menu_items",
    item.id,
    { name_bn: item.name_bn, section_key: item.section_key }
  );
  saveState(state);
  return item;
}

export function updateMockFoodItem(
  actor: AdminSessionUser,
  id: string,
  patch: Partial<{
    section_key: FoodSectionKey;
    name_bn: string;
    description_bn: string;
    image_url: string | null;
    publication_status: PublicationStatus;
    display_order: number;
    is_active: boolean;
  }>
): FoodMenuItem {
  const state = loadState();
  const item = state.foodActivities.food_items.find((f) => f.id === id);
  if (!item) {
    throw new MockStoreError("NOT_FOUND", "খাবারের আইটেম পাওয়া যায়নি।", 404);
  }
  Object.assign(item, patch, { updated_at: new Date().toISOString() });
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "FOOD_ITEM_UPDATED",
    "food_menu_items",
    item.id,
    { name_bn: item.name_bn, updated_fields: Object.keys(patch) }
  );
  saveState(state);
  return item;
}

export function deleteMockFoodItem(actor: AdminSessionUser, id: string): void {
  const state = loadState();
  const idx = state.foodActivities.food_items.findIndex((f) => f.id === id);
  if (idx === -1) {
    throw new MockStoreError("NOT_FOUND", "খাবারের আইটেম পাওয়া যায়নি।", 404);
  }
  const [removed] = state.foodActivities.food_items.splice(idx, 1);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "FOOD_ITEM_DELETED",
    "food_menu_items",
    removed.id,
    { name_bn: removed.name_bn }
  );
  saveState(state);
}

export function createMockPicnicGame(
  actor: AdminSessionUser,
  input: {
    category: GameCategory;
    name_bn: string;
    icon_key: ActivityIconKey;
    image_url: string | null;
    description_bn: string;
    age_category_bn: string;
    rules_bn: string;
    participant_limit: number | null;
    scheduled_time_bn: string;
    prize_info_bn: string;
    publication_status: PublicationStatus;
    display_order: number;
    is_active: boolean;
  }
): PicnicGame {
  const state = loadState();
  const now = new Date().toISOString();
  const game: PicnicGame = {
    id: crypto.randomUUID(),
    event_id: DEFAULT_EVENT.id,
    ...input,
    created_at: now,
    updated_at: now,
  };
  state.foodActivities.games.push(game);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "GAME_CREATED",
    "picnic_games",
    game.id,
    { name_bn: game.name_bn, category: game.category }
  );
  saveState(state);
  return game;
}

export function updateMockPicnicGame(
  actor: AdminSessionUser,
  id: string,
  patch: Partial<{
    category: GameCategory;
    name_bn: string;
    icon_key: ActivityIconKey;
    image_url: string | null;
    description_bn: string;
    age_category_bn: string;
    rules_bn: string;
    participant_limit: number | null;
    scheduled_time_bn: string;
    prize_info_bn: string;
    publication_status: PublicationStatus;
    display_order: number;
    is_active: boolean;
  }>
): PicnicGame {
  const state = loadState();
  const game = state.foodActivities.games.find((g) => g.id === id);
  if (!game) {
    throw new MockStoreError("NOT_FOUND", "খেলাটি পাওয়া যায়নি।", 404);
  }
  Object.assign(game, patch, { updated_at: new Date().toISOString() });
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "GAME_UPDATED",
    "picnic_games",
    game.id,
    { name_bn: game.name_bn, updated_fields: Object.keys(patch) }
  );
  saveState(state);
  return game;
}

export function deleteMockPicnicGame(actor: AdminSessionUser, id: string): void {
  const state = loadState();
  const idx = state.foodActivities.games.findIndex((g) => g.id === id);
  if (idx === -1) {
    throw new MockStoreError("NOT_FOUND", "খেলাটি পাওয়া যায়নি।", 404);
  }
  const [removed] = state.foodActivities.games.splice(idx, 1);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "GAME_DELETED",
    "picnic_games",
    removed.id,
    { name_bn: removed.name_bn }
  );
  saveState(state);
}

export function createMockEntertainmentActivity(
  actor: AdminSessionUser,
  input: {
    activity_type: ActivityType;
    title_bn: string;
    subtitle_bn: string;
    description_bn: string;
    highlights_bn: string[];
    icon_key: ActivityIconKey;
    image_url: string | null;
    scheduled_time_bn: string;
    config_json?: ActivityConfigJson;
    is_optional: boolean;
    publication_status: PublicationStatus;
    display_order: number;
    is_active: boolean;
  }
): EntertainmentActivity {
  const state = loadState();
  const now = new Date().toISOString();
  const activity: EntertainmentActivity = {
    id: crypto.randomUUID(),
    event_id: DEFAULT_EVENT.id,
    ...input,
    config_json: input.config_json ?? {},
    created_at: now,
    updated_at: now,
  };
  state.foodActivities.activities.push(activity);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "ACTIVITY_CREATED",
    "entertainment_activities",
    activity.id,
    { title_bn: activity.title_bn }
  );
  saveState(state);
  return activity;
}

export function updateMockEntertainmentActivity(
  actor: AdminSessionUser,
  id: string,
  patch: Partial<{
    activity_type: ActivityType;
    title_bn: string;
    subtitle_bn: string;
    description_bn: string;
    highlights_bn: string[];
    icon_key: ActivityIconKey;
    image_url: string | null;
    scheduled_time_bn: string;
    config_json: ActivityConfigJson;
    is_optional: boolean;
    publication_status: PublicationStatus;
    display_order: number;
    is_active: boolean;
  }>
): EntertainmentActivity {
  const state = loadState();
  const activity = state.foodActivities.activities.find((a) => a.id === id);
  if (!activity) {
    throw new MockStoreError("NOT_FOUND", "আয়োজনটি পাওয়া যায়নি।", 404);
  }
  Object.assign(activity, patch, { updated_at: new Date().toISOString() });
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "ACTIVITY_UPDATED",
    "entertainment_activities",
    activity.id,
    { title_bn: activity.title_bn, updated_fields: Object.keys(patch) }
  );
  saveState(state);
  return activity;
}

export function deleteMockEntertainmentActivity(
  actor: AdminSessionUser,
  id: string
): void {
  const state = loadState();
  const idx = state.foodActivities.activities.findIndex((a) => a.id === id);
  if (idx === -1) {
    throw new MockStoreError("NOT_FOUND", "আয়োজনটি পাওয়া যায়নি।", 404);
  }
  const [removed] = state.foodActivities.activities.splice(idx, 1);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "ACTIVITY_DELETED",
    "entertainment_activities",
    removed.id,
    { title_bn: removed.title_bn }
  );
  saveState(state);
}

export function createMockScheduleItem(
  actor: AdminSessionUser,
  input: {
    title_bn: string;
    start_time_label: string;
    end_time_label: string;
    time_range_display: string;
    description_bn: string;
    publication_status: PublicationStatus;
    display_order: number;
    is_active: boolean;
  }
): EventScheduleItem {
  const state = loadState();
  const now = new Date().toISOString();
  const rangeDisplay =
    input.time_range_display.trim() ||
    (input.end_time_label.trim()
      ? `${input.start_time_label.trim()}–${input.end_time_label.trim()}`
      : input.start_time_label.trim());

  const item: EventScheduleItem = {
    id: crypto.randomUUID(),
    event_id: DEFAULT_EVENT.id,
    title_bn: input.title_bn,
    start_time_label: input.start_time_label,
    end_time_label: input.end_time_label,
    time_range_display: rangeDisplay,
    description_bn: input.description_bn,
    publication_status: input.publication_status,
    display_order: input.display_order,
    is_active: input.is_active,
    created_at: now,
    updated_at: now,
  };
  state.foodActivities.schedule.push(item);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "SCHEDULE_CREATED",
    "event_schedule_items",
    item.id,
    { title_bn: item.title_bn, time_range_display: item.time_range_display }
  );
  saveState(state);
  return item;
}

export function updateMockScheduleItem(
  actor: AdminSessionUser,
  id: string,
  patch: Partial<{
    title_bn: string;
    start_time_label: string;
    end_time_label: string;
    time_range_display: string;
    description_bn: string;
    publication_status: PublicationStatus;
    display_order: number;
    is_active: boolean;
  }>
): EventScheduleItem {
  const state = loadState();
  const item = state.foodActivities.schedule.find((s) => s.id === id);
  if (!item) {
    throw new MockStoreError("NOT_FOUND", "সময়সূচিটি পাওয়া যায়নি।", 404);
  }
  Object.assign(item, patch, { updated_at: new Date().toISOString() });
  if (
    patch.start_time_label !== undefined ||
    patch.end_time_label !== undefined ||
    patch.time_range_display !== undefined
  ) {
    if (!patch.time_range_display?.trim()) {
      item.time_range_display = item.end_time_label.trim()
        ? `${item.start_time_label.trim()}–${item.end_time_label.trim()}`
        : item.start_time_label.trim();
    }
  }
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "SCHEDULE_UPDATED",
    "event_schedule_items",
    item.id,
    { title_bn: item.title_bn, updated_fields: Object.keys(patch) }
  );
  saveState(state);
  return item;
}

export function deleteMockScheduleItem(actor: AdminSessionUser, id: string): void {
  const state = loadState();
  const idx = state.foodActivities.schedule.findIndex((s) => s.id === id);
  if (idx === -1) {
    throw new MockStoreError("NOT_FOUND", "সময়সূচিটি পাওয়া যায়নি।", 404);
  }
  const [removed] = state.foodActivities.schedule.splice(idx, 1);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "SCHEDULE_DELETED",
    "event_schedule_items",
    removed.id,
    { title_bn: removed.title_bn }
  );
  saveState(state);
}

export function pickMockLuckyDrawWinner(
  actor: AdminSessionUser,
  activityId: string,
  prizeBn: string
): { activity: EntertainmentActivity; winner: LuckyDrawWinnerEntry } {
  const state = loadState();
  const activity = state.foodActivities.activities.find((a) => a.id === activityId);
  if (!activity) {
    throw new MockStoreError("NOT_FOUND", "র‍্যাফল ড্র আয়োজনটি পাওয়া যায়নি।", 404);
  }

  const existingWinners = activity.config_json?.winners ?? [];
  const alreadyWonSerials = new Set(existingWinners.map((w) => w.ticket_serial));

  const validRegIds = new Set(
    state.registrations
      .filter(
        (r) =>
          r.registration_status !== "REJECTED" &&
          r.registration_status !== "VOID"
      )
      .map((r) => r.id)
  );
  const regChannelMap = new Map<string, RegistrationChannel>();
  for (const r of state.registrations) {
    regChannelMap.set(r.id, r.channel);
  }

  const eligibleParticipants = state.participants.filter(
    (p) =>
      validRegIds.has(p.registration_id) &&
      p.ticket_serial > 0 &&
      !alreadyWonSerials.has(String(p.ticket_serial).padStart(3, "0"))
  );

  if (eligibleParticipants.length === 0) {
    throw new MockStoreError(
      "NO_ELIGIBLE_PARTICIPANTS",
      "র‍্যাফল ড্রয়ের জন্য এই মুহূর্তে কোনো অব্যবহৃত বৈধ নিবন্ধিত টিকিট পাওয়া যায়নি।",
      400
    );
  }

  const picked =
    eligibleParticipants[crypto.randomInt(0, eligibleParticipants.length)];
  const channel = regChannelMap.get(picked.registration_id);
  const ticketTypeBn =
    channel === "OFFLINE_BOOK" ? "পেপার বুক টিকিট" : "ডিজিটাল টিকিট";

  const winner: LuckyDrawWinnerEntry = {
    id: crypto.randomUUID(),
    prize_bn: prizeBn,
    ticket_serial: String(picked.ticket_serial).padStart(3, "0"),
    winner_name_bn: picked.name,
    ticket_type_bn: ticketTypeBn,
    drawn_at: new Date().toISOString(),
  };

  activity.config_json = {
    ...(activity.config_json ?? {}),
    winners: [...existingWinners, winner],
  };
  activity.updated_at = new Date().toISOString();

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "LUCKY_DRAW_WINNER_SELECTED",
    "entertainment_activities",
    activity.id,
    {
      prize_bn: winner.prize_bn,
      ticket_serial: winner.ticket_serial,
      winner_name_bn: winner.winner_name_bn,
    }
  );
  saveState(state);
  return { activity, winner };
}

// ----------------------------------------------------------------------------
// PHASE 4: TRANSPORT, FAMILY BUS ALLOCATION, OFFLINE CHECK-IN & REPORTS (MOCK)
// ----------------------------------------------------------------------------

const CHECK_TYPE_LABELS_BN: Record<CheckInType, string> = {
  GATE_ARRIVAL: "গেট আগমন",
  BUS_GOING: "বাস যাওয়া",
  BUS_RETURN: "বাস ফেরা",
  FOOD_BREAKFAST: "সকালের নাশতা",
  FOOD_LUNCH: "দুপুরের খাবার",
  FOOD_SNACKS: "বিকেলের নাশতা",
};

export function getMockTransportOverview(): TransportOverviewData {
  const state = loadState();
  const sortedBuses = [...state.buses].sort(
    (a, b) => a.display_order - b.display_order
  );

  const allocByParticipant = new Map<string, BusSeatAllocation>();
  for (const al of state.busAllocations) {
    allocByParticipant.set(al.participant_id, al);
  }

  const busMap = new Map<string, TransportBus>();
  for (const b of sortedBuses) busMap.set(b.id, b);

  const activeRegs = state.registrations.filter(
    (r) =>
      r.registration_status !== "REJECTED" && r.registration_status !== "VOID"
  );
  const activeRegMap = new Map(activeRegs.map((r) => [r.id, r]));

  const checkinSet = new Set(
    state.eventCheckins.map((c) => `${c.participant_id}:${c.check_type}`)
  );

  const buses: HydratedBusSummary[] = sortedBuses.map((bus) => {
    const busAllocs = state.busAllocations.filter((a) => a.bus_id === bus.id);
    const passengers = busAllocs
      .map((a) => {
        const p = state.participants.find((pt) => pt.id === a.participant_id);
        if (!p || !activeRegMap.has(p.registration_id)) return null;
        const family = state.families.find((f) => f.id === p.family_id);
        if (!family) return null;
        return {
          allocation_id: a.id,
          participant_id: p.id,
          family_id: family.id,
          tracking_code: family.tracking_code,
          building_name_bn: resolveFamilyBuildingDisplay(state, family),
          ticket_serial: p.ticket_serial,
          name: p.name,
          age_category_label_bn: p.age_category_label_bn,
          phone: p.phone,
          seat_label: a.seat_label,
          needs_special_assistance:
            a.needs_special_assistance || Boolean(p.special_needs.trim()),
          assistance_note: a.assistance_note || p.special_needs,
          special_needs: p.special_needs,
          going_checked: checkinSet.has(`${p.id}:BUS_GOING`),
          return_checked: checkinSet.has(`${p.id}:BUS_RETURN`),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => a.ticket_serial - b.ticket_serial);

    return {
      ...bus,
      assigned_count: passengers.length,
      remaining_seats: Math.max(0, bus.capacity - passengers.length),
      special_assistance_count: passengers.filter(
        (x) => x.needs_special_assistance
      ).length,
      going_count: passengers.filter((x) => x.going_checked).length,
      return_count: passengers.filter((x) => x.return_checked).length,
      passengers,
    };
  });

  const families: FamilyAllocationSummary[] = activeRegs
    .slice()
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((reg) => {
      const family = state.families.find((f) => f.id === reg.family_id)!;
      const members = state.participants
        .filter((p) => p.registration_id === reg.id)
        .sort((a, b) => a.member_order - b.member_order)
        .map((p) => {
          const al = allocByParticipant.get(p.id);
          const bus = al ? busMap.get(al.bus_id) : null;
          return {
            participant_id: p.id,
            name: p.name,
            ticket_serial: p.ticket_serial,
            age_category_label_bn: p.age_category_label_bn,
            special_needs: p.special_needs,
            bus_id: al?.bus_id ?? null,
            bus_number: bus?.bus_number ?? null,
            needs_special_assistance:
              Boolean(al?.needs_special_assistance) ||
              Boolean(p.special_needs.trim()),
            assistance_note: al?.assistance_note || p.special_needs,
          };
        });

      const busIdSet = new Set(
        members.map((m) => m.bus_id).filter((id): id is string => Boolean(id))
      );
      const busLabelSet = new Set(
        members
          .map((m) => m.bus_number)
          .filter((lbl): lbl is string => Boolean(lbl))
      );

      return {
        family_id: family.id,
        tracking_code: family.tracking_code,
        building_name_bn: resolveFamilyBuildingDisplay(state, family),
        primary_phone: family.primary_phone,
        registration_status: reg.registration_status,
        member_count: members.length,
        assigned_bus_ids: Array.from(busIdSet),
        assigned_bus_labels: Array.from(busLabelSet),
        has_special_needs: members.some((m) => m.needs_special_assistance),
        members,
      };
    });

  return { buses, families };
}

export function createMockTransportBus(
  actor: AdminSessionUser,
  input: {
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
  }
): TransportBus {
  const state = loadState();
  const normalized = input.bus_number.trim().toLowerCase();
  if (
    state.buses.some((b) => b.bus_number.trim().toLowerCase() === normalized)
  ) {
    throw new MockStoreError(
      "DUPLICATE_BUS",
      `"${input.bus_number.trim()}" নম্বর বাসটি ইতিপূর্বে যুক্ত রয়েছে।`,
      409
    );
  }

  const now = new Date().toISOString();
  const bus: TransportBus = {
    id: crypto.randomUUID(),
    event_id: DEFAULT_EVENT.id,
    ...input,
    bus_number: input.bus_number.trim(),
    created_at: now,
    updated_at: now,
  };
  state.buses.push(bus);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "BUS_CREATED",
    "transport_buses",
    bus.id,
    { bus_number: bus.bus_number, capacity: bus.capacity }
  );
  saveState(state);
  return bus;
}

export function updateMockTransportBus(
  actor: AdminSessionUser,
  id: string,
  patch: Partial<{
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
  }>
): TransportBus {
  const state = loadState();
  const bus = state.buses.find((b) => b.id === id);
  if (!bus) {
    throw new MockStoreError("NOT_FOUND", "বাসটি পাওয়া যায়নি।", 404);
  }
  if (patch.bus_number !== undefined) {
    const normalized = patch.bus_number.trim().toLowerCase();
    if (
      state.buses.some(
        (b) => b.id !== id && b.bus_number.trim().toLowerCase() === normalized
      )
    ) {
      throw new MockStoreError(
        "DUPLICATE_BUS",
        `"${patch.bus_number.trim()}" নম্বর বাসটি ইতিপূর্বে রয়েছে।`,
        409
      );
    }
  }
  if (patch.capacity !== undefined) {
    const currentAssigned = state.busAllocations.filter(
      (a) => a.bus_id === id
    ).length;
    if (patch.capacity < currentAssigned) {
      throw new MockStoreError(
        "CAPACITY_TOO_SMALL",
        `এই বাসে ইতিপূর্বে ${currentAssigned} জন যাত্রী বরাদ্দ আছেন; আসন সংখ্যা তার চেয়ে কম করা যাবে না।`,
        400
      );
    }
  }
  Object.assign(bus, patch, { updated_at: new Date().toISOString() });
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "BUS_UPDATED",
    "transport_buses",
    bus.id,
    { bus_number: bus.bus_number, patch }
  );
  saveState(state);
  return bus;
}

export function allocateFamilyToMockBus(
  actor: AdminSessionUser,
  input: {
    bus_id: string;
    family_id: string;
    participant_ids?: string[];
    needs_special_assistance?: boolean;
    assistance_note?: string;
  }
): { allocated_count: number; bus_number: string } {
  const state = loadState();
  const bus = state.buses.find((b) => b.id === input.bus_id);
  if (!bus || !bus.is_active) {
    throw new MockStoreError(
      "INVALID_BUS",
      "সঠিক ও সক্রিয় বাস নির্বাচন করুন।",
      400
    );
  }
  const family = state.families.find((f) => f.id === input.family_id);
  if (!family) {
    throw new MockStoreError("NOT_FOUND", "পরিবারটি পাওয়া যায়নি।", 404);
  }

  const validRegIds = new Set(
    state.registrations
      .filter(
        (r) =>
          r.registration_status !== "REJECTED" && r.registration_status !== "VOID"
      )
      .map((r) => r.id)
  );

  const familyParticipants = state.participants.filter(
    (p) =>
      p.family_id === input.family_id &&
      validRegIds.has(p.registration_id) &&
      (!input.participant_ids?.length || input.participant_ids.includes(p.id))
  );

  if (familyParticipants.length === 0) {
    throw new MockStoreError(
      "NO_MEMBERS",
      "বরাদ্দের জন্য কোনো বৈধ সদস্য পাওয়া যায়নি।",
      400
    );
  }

  const targetParticipantIds = new Set(familyParticipants.map((p) => p.id));
  // Seats currently occupied on this bus by OTHER participants
  const occupiedOnTargetBus = state.busAllocations.filter(
    (a) => a.bus_id === bus.id && !targetParticipantIds.has(a.participant_id)
  ).length;

  if (occupiedOnTargetBus + familyParticipants.length > bus.capacity) {
    const remaining = Math.max(0, bus.capacity - occupiedOnTargetBus);
    throw new MockStoreError(
      "BUS_CAPACITY_EXCEEDED",
      `${bus.bus_number} বাসে মাত্র ${remaining}টি আসন খালি আছে, কিন্তু ${familyParticipants.length} জন সদস্য বরাদ্দ করতে হবে।`,
      409
    );
  }

  // Remove any previous bus allocations for these participants and assign to target bus
  state.busAllocations = state.busAllocations.filter(
    (a) => !targetParticipantIds.has(a.participant_id)
  );

  const now = new Date().toISOString();
  for (const p of familyParticipants) {
    state.busAllocations.push({
      id: crypto.randomUUID(),
      event_id: DEFAULT_EVENT.id,
      bus_id: bus.id,
      family_id: family.id,
      participant_id: p.id,
      seat_label: "",
      needs_special_assistance:
        Boolean(input.needs_special_assistance) ||
        Boolean(p.special_needs.trim()),
      assistance_note: input.assistance_note || p.special_needs,
      allocated_by_name: actor.name_bn,
      created_at: now,
      updated_at: now,
    });
  }

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "BUS_SEATS_ALLOCATED",
    "bus_seat_allocations",
    bus.id,
    {
      bus_number: bus.bus_number,
      tracking_code: family.tracking_code,
      allocated_count: familyParticipants.length,
    }
  );
  saveState(state);

  return {
    allocated_count: familyParticipants.length,
    bus_number: bus.bus_number,
  };
}

export function unassignFromMockBus(
  actor: AdminSessionUser,
  input: { family_id?: string; participant_id?: string }
): void {
  const state = loadState();
  const before = state.busAllocations.length;
  if (input.participant_id) {
    state.busAllocations = state.busAllocations.filter(
      (a) => a.participant_id !== input.participant_id
    );
  } else if (input.family_id) {
    state.busAllocations = state.busAllocations.filter(
      (a) => a.family_id !== input.family_id
    );
  }
  const removed = before - state.busAllocations.length;
  if (removed > 0) {
    appendAudit(
      state,
      { type: actor.role, id: actor.id, name: actor.name_bn },
      "BUS_SEATS_UNASSIGNED",
      "bus_seat_allocations",
      input.participant_id || input.family_id || null,
      { removed }
    );
    saveState(state);
  }
}

export function getMockCheckinBootstrap(): CheckinBootstrapData {
  const state = loadState();
  let mutated = false;

  const busMap = new Map(state.buses.map((b) => [b.id, b]));
  const allocMap = new Map(
    state.busAllocations.map((a) => [a.participant_id, a])
  );

  const checksByParticipant = new Map<
    string,
    OperationalCheckinParticipant["checks"]
  >();
  for (const ck of state.eventCheckins) {
    const cur = checksByParticipant.get(ck.participant_id) ?? {};
    cur[ck.check_type] = {
      operator_name: ck.operator_name,
      device_timestamp: ck.device_timestamp,
      synced_at: ck.synced_at,
    };
    checksByParticipant.set(ck.participant_id, cur);
  }

  const participants: OperationalCheckinParticipant[] = [];
  for (const reg of state.registrations) {
    if (
      reg.registration_status === "REJECTED" ||
      reg.registration_status === "VOID"
    ) {
      continue;
    }
    const family = state.families.find((f) => f.id === reg.family_id);
    if (!family) continue;
    const buildingName = resolveFamilyBuildingDisplay(state, family);

    const regParticipants = state.participants
      .filter((p) => p.registration_id === reg.id)
      .sort((a, b) => a.member_order - b.member_order);

    for (const p of regParticipants) {
      const ensured = ensureTicketAndQrForParticipant(
        state,
        p,
        reg.channel,
        reg.registration_status
      );
      if (ensured.mutated) mutated = true;
      if (ensured.ticket.status === "REVOKED") continue;

      const isPaperBook =
        !p.ticket_code && (reg.channel === "OFFLINE_BOOK" || p.ticket_serial > 500);
      const alloc = allocMap.get(p.id);
      const bus = alloc ? busMap.get(alloc.bus_id) : null;

      participants.push({
        participant_id: p.id,
        family_id: family.id,
        tracking_code: family.tracking_code,
        building_name_bn: buildingName,
        ticket_serial: p.ticket_serial,
        ticket_code: p.ticket_code ?? undefined,
        name: p.name,
        age_category_label_bn: p.age_category_label_bn,
        food_preference: p.food_preference,
        tshirt_size: p.tshirt_size,
        phone_last4: p.phone.slice(-4),
        special_needs: p.special_needs,
        channel: reg.channel,
        is_paper_book: isPaperBook,
        qr_token_hash: isPaperBook ? null : ensured.qrToken?.token_hash ?? null,
        ticket_status: ensured.ticket.status,
        registration_status: reg.registration_status,
        bus_id: bus?.id ?? null,
        bus_number: bus?.bus_number ?? null,
        bus_name_bn: bus?.bus_name_bn ?? null,
        needs_special_assistance:
          Boolean(alloc?.needs_special_assistance) ||
          Boolean(p.special_needs.trim()),
        checks: checksByParticipant.get(p.id) ?? {},
      });
    }
  }

  if (mutated) saveState(state);

  const totalEligible = participants.length;
  const amishEligible = participants.filter(
    (p) => p.food_preference === "আমিষ"
  ).length;
  const vegEligible = participants.filter(
    (p) => p.food_preference === "নিরামিষ"
  ).length;

  const breakfastRedeemed = participants.filter(
    (p) => Boolean(p.checks.FOOD_BREAKFAST)
  ).length;
  const lunchAmishRedeemed = participants.filter(
    (p) => p.food_preference === "আমিষ" && Boolean(p.checks.FOOD_LUNCH)
  ).length;
  const lunchVegRedeemed = participants.filter(
    (p) => p.food_preference === "নিরামিষ" && Boolean(p.checks.FOOD_LUNCH)
  ).length;
  const snacksRedeemed = participants.filter(
    (p) => Boolean(p.checks.FOOD_SNACKS)
  ).length;

  const participantNameMap = new Map(
    state.participants.map((p) => [p.id, p])
  );
  const recent_redemptions = [...state.eventCheckins]
    .sort((a, b) => b.synced_at.localeCompare(a.synced_at))
    .slice(0, 25)
    .map((ck) => {
      const p = participantNameMap.get(ck.participant_id);
      return {
        id: ck.id,
        participant_name: p?.name || "অজানা",
        ticket_serial: p?.ticket_serial || 0,
        check_type: ck.check_type,
        operator_name: ck.operator_name,
        device_timestamp: ck.device_timestamp,
      };
    });

  return {
    participants: participants.sort((a, b) => a.ticket_serial - b.ticket_serial),
    buses: state.buses
      .filter((b) => b.is_active)
      .sort((a, b) => a.display_order - b.display_order)
      .map((b) => ({
        id: b.id,
        bus_number: b.bus_number,
        bus_name_bn: b.bus_name_bn,
        pickup_point_bn: b.pickup_point_bn,
        reporting_time_bn: b.reporting_time_bn,
        capacity: b.capacity,
      })),
    food_summary: {
      breakfast: {
        total_eligible: totalEligible,
        redeemed: breakfastRedeemed,
        remaining: Math.max(0, totalEligible - breakfastRedeemed),
      },
      lunch_amish: {
        total_eligible: amishEligible,
        redeemed: lunchAmishRedeemed,
        remaining: Math.max(0, amishEligible - lunchAmishRedeemed),
      },
      lunch_veg: {
        total_eligible: vegEligible,
        redeemed: lunchVegRedeemed,
        remaining: Math.max(0, vegEligible - lunchVegRedeemed),
      },
      snacks: {
        total_eligible: totalEligible,
        redeemed: snacksRedeemed,
        remaining: Math.max(0, totalEligible - snacksRedeemed),
      },
    },
    attendance_summary: {
      total_active_participants: totalEligible,
      gate_arrivals: participants.filter((p) => Boolean(p.checks.GATE_ARRIVAL))
        .length,
      bus_going: participants.filter((p) => Boolean(p.checks.BUS_GOING)).length,
      bus_return: participants.filter((p) => Boolean(p.checks.BUS_RETURN))
        .length,
    },
    recent_redemptions,
    synced_at: new Date().toISOString(),
  };
}

export function syncMockCheckinOperations(
  actor: AdminSessionUser,
  ops: OfflineSyncOperationInput[]
): OfflineSyncOperationResult[] {
  const state = loadState();
  const now = new Date().toISOString();
  const results: OfflineSyncOperationResult[] = [];
  let changed = false;

  for (const op of ops) {
    // 1. Idempotency check by unique client_op_id
    const byOpId = state.eventCheckins.find(
      (c) => c.client_op_id === op.client_op_id
    );
    if (byOpId) {
      results.push({
        client_op_id: op.client_op_id,
        participant_id: op.participant_id,
        check_type: op.check_type,
        outcome: "IDEMPOTENT_REPLAY",
        message_bn: `${CHECK_TYPE_LABELS_BN[op.check_type]} ইতিপূর্বে সিঙ্ক হয়েছে।`,
        existing_operator: byOpId.operator_name,
        existing_timestamp: byOpId.device_timestamp,
      });
      continue;
    }

    // 2. Validate active non-revoked participant
    const participant = state.participants.find(
      (p) => p.id === op.participant_id
    );
    const reg = participant
      ? state.registrations.find((r) => r.id === participant.registration_id)
      : null;
    const ticket = participant
      ? state.tickets.find((t) => t.participant_id === participant.id)
      : null;

    if (
      !participant ||
      !reg ||
      reg.registration_status === "REJECTED" ||
      reg.registration_status === "VOID" ||
      ticket?.status === "REVOKED"
    ) {
      results.push({
        client_op_id: op.client_op_id,
        participant_id: op.participant_id,
        check_type: op.check_type,
        outcome: "INVALID_PARTICIPANT",
        message_bn: "টিকিটটি বৈধ নয় বা বাতিল করা হয়েছে।",
      });
      continue;
    }

    // 3. Conflict / Duplicate Prevention across multiple offline devices
    const duplicateCheck = state.eventCheckins.find(
      (c) =>
        c.participant_id === op.participant_id && c.check_type === op.check_type
    );
    if (duplicateCheck) {
      results.push({
        client_op_id: op.client_op_id,
        participant_id: op.participant_id,
        check_type: op.check_type,
        outcome: "DUPLICATE_CONFLICT",
        message_bn: `ডুপ্লিকেট রোধ: ${CHECK_TYPE_LABELS_BN[op.check_type]} ইতিপূর্বে ${duplicateCheck.operator_name} কর্তৃক সম্পন্ন হয়েছে।`,
        existing_operator: duplicateCheck.operator_name,
        existing_timestamp: duplicateCheck.device_timestamp,
      });
      continue;
    }

    // 4. Record new operation
    const alloc = state.busAllocations.find(
      (a) => a.participant_id === participant.id
    );
    const record: EventCheckinRecord = {
      id: crypto.randomUUID(),
      event_id: DEFAULT_EVENT.id,
      participant_id: participant.id,
      check_type: op.check_type,
      client_op_id: op.client_op_id,
      bus_id: op.bus_id ?? alloc?.bus_id ?? null,
      food_preference_snapshot: op.check_type.startsWith("FOOD_")
        ? participant.food_preference
        : "",
      operator_user_id: actor.id,
      operator_name: actor.name_bn,
      device_timestamp: op.device_timestamp || now,
      synced_at: now,
    };
    state.eventCheckins.push(record);
    changed = true;

    appendAudit(
      state,
      { type: actor.role, id: actor.id, name: actor.name_bn },
      `CHECKIN_${op.check_type}`,
      "event_checkins",
      record.id,
      {
        participant_name: participant.name,
        ticket_serial: participant.ticket_serial,
        client_op_id: op.client_op_id,
      }
    );

    results.push({
      client_op_id: op.client_op_id,
      participant_id: op.participant_id,
      check_type: op.check_type,
      outcome: "SYNCED_NEW",
      message_bn: `${CHECK_TYPE_LABELS_BN[op.check_type]} সফলভাবে রেকর্ড হয়েছে।`,
    });
  }

  if (changed) {
    saveState(state);
  }
  return results;
}

export function generateMockReport(
  actor: AdminSessionUser,
  key: AdminReportKey
): GeneratedReportResult {
  const canFinance = hasFinancialAccess(actor);
  const financeOnlyKeys: AdminReportKey[] = [
    "payments",
    "dues",
    "collector_ledger",
    "cash_handovers",
    "donations",
    "expenses",
  ];
  if (financeOnlyKeys.includes(key) && !canFinance) {
    throw new MockStoreError(
      "FORBIDDEN_FINANCE",
      "আর্থিক রিপোর্ট দেখার বা এক্সপোর্ট করার অনুমতি আপনার নেই।",
      403
    );
  }

  const state = loadState();
  const activeRegs = state.registrations.filter(
    (r) =>
      r.registration_status !== "REJECTED" && r.registration_status !== "VOID"
  );
  const activeRegMap = new Map(activeRegs.map((r) => [r.id, r]));
  const activeParticipants = state.participants.filter((p) =>
    activeRegMap.has(p.registration_id)
  );

  if (key === "families") {
    const regs = listMockAdminRegistrations({ includeFinance: canFinance });
    return {
      key,
      title_bn: "পরিবার নিবন্ধন রিপোর্ট",
      columns: canFinance
        ? [
            "ট্র্যাকিং কোড",
            "বিল্ডিং / বাসা",
            "ফোন",
            "সদস্য সংখ্যা",
            "চ্যানেল",
            "নিবন্ধন অবস্থা",
            "পেমেন্ট অবস্থা",
            "মোট ফি",
            "জমা",
            "বকেয়া",
          ]
        : [
            "ট্র্যাকিং কোড",
            "বিল্ডিং / বাসা",
            "ফোন",
            "সদস্য সংখ্যা",
            "চ্যানেল",
            "নিবন্ধন অবস্থা",
          ],
      rows: regs.map((r) =>
        canFinance
          ? [
              r.tracking_code,
              r.building_name_bn,
              r.primary_phone,
              r.participants.length,
              r.channel,
              getRegistrationStatusLabelBn(r.registration_status),
              getPaymentStatusLabelBn(r.payment_status),
              r.total_amount,
              r.paid_amount,
              r.due_amount,
            ]
          : [
              r.tracking_code,
              r.building_name_bn,
              r.primary_phone,
              r.participants.length,
              r.channel,
              getRegistrationStatusLabelBn(r.registration_status),
            ]
      ),
    };
  }

  if (key === "participants") {
    return {
      key,
      title_bn: "সকল অংশগ্রহণকারীর তালিকা",
      columns: [
        "সিরিয়াল",
        "নাম",
        "ট্র্যাকিং কোড",
        "বিল্ডিং",
        "বয়স ক্যাটাগরি",
        "খাবার",
        "টি-শার্ট",
        "ফোন",
        "বিশেষ প্রয়োজন",
      ],
      rows: [...activeParticipants]
        .sort((a, b) => a.ticket_serial - b.ticket_serial)
        .map((p) => {
          const fam = state.families.find((f) => f.id === p.family_id);
          return [
            String(p.ticket_serial).padStart(3, "0"),
            p.name,
            fam?.tracking_code || "",
            fam ? resolveFamilyBuildingDisplay(state, fam) : "উল্লেখ নেই",
            p.age_category_label_bn,
            p.food_preference,
            p.tshirt_size === "NONE" ? "—" : p.tshirt_size,
            p.phone,
            p.special_needs || "—",
          ];
        }),
    };
  }

  if (key === "age_breakdown") {
    const counts = new Map<string, { label: string; count: number; fee: number }>();
    for (const t of DEFAULT_FEE_TIERS) {
      counts.set(t.code, { label: t.label_bn, count: 0, fee: 0 });
    }
    for (const p of activeParticipants) {
      const cur = counts.get(p.age_category_code) || {
        label: p.age_category_label_bn,
        count: 0,
        fee: 0,
      };
      cur.count += 1;
      cur.fee += p.fee_snapshot;
      counts.set(p.age_category_code, cur);
    }
    return {
      key,
      title_bn: "বয়স ক্যাটাগরি ভিত্তিক রিপোর্ট",
      columns: canFinance
        ? ["ক্যাটাগরি কোড", "বয়স ক্যাটাগরি", "অংশগ্রহণকারী সংখ্যা", "মোট নির্ধারিত ফি"]
        : ["ক্যাটাগরি কোড", "বয়স ক্যাটাগরি", "অংশগ্রহণকারী সংখ্যা"],
      rows: Array.from(counts.entries()).map(([code, v]) =>
        canFinance ? [code, v.label, v.count, v.fee] : [code, v.label, v.count]
      ),
    };
  }

  if (key === "food_breakdown") {
    const amish = activeParticipants.filter((p) => p.food_preference === "আমিষ").length;
    const veg = activeParticipants.filter((p) => p.food_preference === "নিরামিষ").length;
    return {
      key,
      title_bn: "খাবার পছন্দ (আমিষ / নিরামিষ) রিপোর্ট",
      columns: ["খাবারের ধরন", "মোট সংখ্যা"],
      rows: [
        ["আমিষ", amish],
        ["নিরামিষ", veg],
        ["সর্বমোট", amish + veg],
      ],
    };
  }

  if (key === "tshirt_breakdown") {
    const sizes: Array<"S" | "M" | "L" | "XL" | "XXL" | "NONE"> = [
      "S",
      "M",
      "L",
      "XL",
      "XXL",
      "NONE",
    ];
    return {
      key,
      title_bn: "টি-শার্ট সাইজ ভিত্তিক রিপোর্ট",
      columns: ["সাইজ", "সংখ্যা"],
      rows: sizes.map((sz) => [
        sz === "NONE" ? "নির্বাচিত নয়" : sz,
        activeParticipants.filter((p) => p.tshirt_size === sz).length,
      ]),
    };
  }

  if (key === "payments") {
    const pays = listMockPayments("ALL");
    return {
      key,
      title_bn: "সকল পেমেন্ট রিপোর্ট",
      columns: [
        "ট্র্যাকিং কোড",
        "প্রধান নাম",
        "মাধ্যম",
        "টাকা",
        "TrxID",
        "অবস্থা",
        "সংগ্রহকারী",
        "যাচাইকারী",
        "তারিখ",
      ],
      rows: pays.map((p) => [
        p.tracking_code,
        p.primary_name,
        getPaymentMethodLabelBn(p.method),
        p.amount,
        p.trx_id || "—",
        p.status,
        p.collected_by_name || "অনলাইন",
        p.verified_by_name || "—",
        p.created_at,
      ]),
    };
  }

  if (key === "dues") {
    const dueRegs = listMockAdminRegistrations({ includeFinance: true }).filter(
      (r) =>
        r.registration_status !== "REJECTED" &&
        r.registration_status !== "VOID" &&
        r.due_amount > 0
    );
    return {
      key,
      title_bn: "বকেয়া (Due) পেমেন্ট রিপোর্ট",
      columns: [
        "ট্র্যাকিং কোড",
        "বিল্ডিং",
        "প্রধান নাম",
        "ফোন",
        "মোট ফি",
        "পরিশোধিত",
        "বকেয়া",
        "পেমেন্ট অবস্থা",
      ],
      rows: dueRegs.map((r) => [
        r.tracking_code,
        r.building_name_bn,
        r.participants[0]?.name || "",
        r.primary_phone,
        r.total_amount,
        r.paid_amount,
        r.due_amount,
        getPaymentStatusLabelBn(r.payment_status),
      ]),
    };
  }

  if (key === "collector_ledger") {
    const data = getMockCashLedgerData();
    return {
      key,
      title_bn: "সংগ্রহকারী ভিত্তিক ক্যাশ লেজার রিপোর্ট",
      columns: [
        "সংগ্রহকারীর নাম",
        "মোট নগদ সংগ্রহ",
        "অনুমোদিত হ্যান্ডওভার",
        "অপেক্ষমাণ হ্যান্ডওভার",
        "হাতে জমা (Cash in Hand)",
      ],
      rows: data.collectorBalances.map((b) => [
        b.collector_name_bn,
        b.total_collected,
        b.total_handed_over_confirmed,
        b.pending_handover,
        b.cash_in_hand,
      ]),
    };
  }

  if (key === "cash_handovers") {
    const data = getMockCashLedgerData();
    return {
      key,
      title_bn: "ক্যাশ হ্যান্ডওভার রিপোর্ট",
      columns: [
        "প্রেরক",
        "গ্রহণকারী",
        "টাকা",
        "অবস্থা",
        "অনুমোদনকারী",
        "তারিখ",
      ],
      rows: data.handovers.map((h) => [
        h.from_name_bn,
        h.to_name_bn,
        h.amount,
        h.status,
        h.confirmed_by_name || "—",
        h.created_at,
      ]),
    };
  }

  if (key === "donations") {
    return {
      key,
      title_bn: "অনুদান ও স্পন্সরশিপ রিপোর্ট",
      columns: ["দাতার নাম", "ধরন", "মাধ্যম", "টাকা", "রেফারেন্স", "অবস্থা", "তারিখ"],
      rows: state.donations.map((d) => [
        d.donor_name,
        d.category,
        getPaymentMethodLabelBn(d.method),
        d.amount,
        d.reference || "—",
        d.status,
        d.created_at,
      ]),
    };
  }

  if (key === "expenses") {
    return {
      key,
      title_bn: "খরচ (Expense) রিপোর্ট",
      columns: ["ক্যাটাগরি", "শিরোনাম", "টাকা", "পরিশোধকারী", "ভাউচার", "অবস্থা", "তারিখ"],
      rows: state.expenses.map((e) => [
        e.category,
        e.title_bn,
        e.amount,
        e.paid_by,
        e.voucher_no || "—",
        e.status,
        e.created_at,
      ]),
    };
  }

  if (key === "bus_manifest") {
    const overview = getMockTransportOverview();
    const rows: Array<Array<string | number>> = [];
    for (const bus of overview.buses) {
      for (const p of bus.passengers) {
        rows.push([
          bus.bus_number,
          bus.bus_name_bn,
          bus.pickup_point_bn,
          bus.reporting_time_bn,
          String(p.ticket_serial).padStart(3, "0"),
          p.name,
          p.tracking_code,
          p.building_name_bn,
          p.phone,
          p.needs_special_assistance ? `হ্যাঁ (${p.assistance_note})` : "না",
          p.going_checked ? "উপস্থিত" : "বাকি",
          p.return_checked ? "উপস্থিত" : "বাকি",
        ]);
      }
    }
    return {
      key,
      title_bn: "বাস-ভিত্তিক যাত্রী তালিকা (Bus Passenger Manifest)",
      columns: [
        "বাস নম্বর",
        "বাসের নাম",
        "পিকআপ",
        "রিপোর্টিং",
        "সিরিয়াল",
        "যাত্রীর নাম",
        "ট্র্যাকিং",
        "বিল্ডিং",
        "জরুরি ফোন",
        "বিশেষ সহায়তা",
        "যাওয়া উপস্থিতি",
        "ফেরা উপস্থিতি",
      ],
      rows,
    };
  }

  if (key === "attendance") {
    const boot = getMockCheckinBootstrap();
    return {
      key,
      title_bn: "উপস্থিতি (Attendance) রিপোর্ট",
      columns: [
        "সিরিয়াল",
        "নাম",
        "ট্র্যাকিং",
        "বাস",
        "গেট আগমন",
        "বাস যাওয়া",
        "বাস ফেরা",
      ],
      rows: boot.participants.map((p) => [
        String(p.ticket_serial).padStart(3, "0"),
        p.name,
        p.tracking_code,
        p.bus_number || "অবরাদ্দকৃত নয়",
        p.checks.GATE_ARRIVAL ? `হ্যাঁ (${p.checks.GATE_ARRIVAL.operator_name})` : "না",
        p.checks.BUS_GOING ? `হ্যাঁ (${p.checks.BUS_GOING.operator_name})` : "না",
        p.checks.BUS_RETURN ? `হ্যাঁ (${p.checks.BUS_RETURN.operator_name})` : "না",
      ]),
    };
  }

  if (key === "food_distribution") {
    const boot = getMockCheckinBootstrap();
    const f = boot.food_summary;
    return {
      key,
      title_bn: "খাবার বিতরণ ও টোকেন রিপোর্ট",
      columns: ["খাবারের পর্ব", "মোট বরাদ্দ", "বিতরণ সম্পন্ন", "অবশিষ্ট (Remaining)"],
      rows: [
        [
          "সকালের নাশতা",
          f.breakfast.total_eligible,
          f.breakfast.redeemed,
          f.breakfast.remaining,
        ],
        [
          "দুপুরের খাবার (আমিষ)",
          f.lunch_amish.total_eligible,
          f.lunch_amish.redeemed,
          f.lunch_amish.remaining,
        ],
        [
          "দুপুরের খাবার (নিরামিষ)",
          f.lunch_veg.total_eligible,
          f.lunch_veg.redeemed,
          f.lunch_veg.remaining,
        ],
        [
          "বিকেলের নাশতা",
          f.snacks.total_eligible,
          f.snacks.redeemed,
          f.snacks.remaining,
        ],
      ],
    };
  }

  if (key === "raffle_winners") {
    const lucky = state.foodActivities.activities.find(
      (a) => a.activity_type === "LUCKY_DRAW"
    );
    const winners = lucky?.config_json?.winners ?? [];
    return {
      key,
      title_bn: "র‍্যাফল ড্র বিজয়ী তালিকা রিপোর্ট",
      columns: ["পুরস্কার", "সিরিয়াল নং", "বিজয়ীর নাম", "টিকিটের ধরন", "নির্বাচনের সময়"],
      rows: winners.map((w) => [
        w.prize_bn,
        w.ticket_serial,
        w.winner_name_bn,
        w.ticket_type_bn,
        w.drawn_at,
      ]),
    };
  }

  // paper_book
  const pb = getMockPaperBookOverview();
  return {
    key: "paper_book",
    title_bn: "পেপার বুক রিকনসিলিয়েশন রিপোর্ট (৫০১–১০০০ — ব্যবহৃত/ভয়েড)",
    columns: ["সিরিয়াল নং", "অবস্থা", "অংশগ্রহণকারী", "ট্র্যাকিং কোড", "ভয়েড কারণ"],
    rows: pb.usedOrVoidedSerials.map((s) => [
      String(s.serial_number).padStart(3, "0"),
      s.status,
      s.participant_name || "—",
      s.tracking_code || "—",
      s.void_reason || "—",
    ]),
  };
}

export function getMockTicketInventoryOverview(includeFinance = false): {
  summary: {
    total: number;
    available: number;
    reserved: number;
    booked: number;
    pending_approval: number;
    sold: number;
    cancelled: number;
    reservation_ttl_minutes: number;
  };
  items: Array<
    TicketInventoryRecord & {
      participant_name: string | null;
      participant_phone: string | null;
      tracking_code: string | null;
      booking_status: string | null;
      payment_deadline_at: string | null;
      payment_status: PaymentStatus | null;
      created_by_name: string | null;
    }
  >;
  recent_logs: TicketLifecycleLogRecord[];
} {
  const state = loadState();
  const swept = sweepExpiredMockReservations(state);
  if (swept.releasedCount > 0) saveState(state);

  const partMap = new Map(state.participants.map((p) => [p.id, p]));
  const regMap = new Map(state.registrations.map((r) => [r.id, r]));
  const famMap = new Map(state.families.map((f) => [f.id, f]));

  const items = state.ticketInventory.map((inv) => {
    const p = inv.participant_id ? partMap.get(inv.participant_id) : null;
    const reg = inv.registration_id ? regMap.get(inv.registration_id) : null;
    const fam = reg ? famMap.get(reg.family_id) : null;
    const bStatus = reg ? deriveBookingStatus(state, reg) : null;
    return {
      ...inv,
      participant_name: p?.name ?? null,
      participant_phone: includeFinance && p ? p.phone : null,
      tracking_code: fam?.tracking_code ?? null,
      booking_status: bStatus,
      payment_deadline_at: reg?.payment_deadline_at ?? inv.reserved_until ?? null,
      payment_status: includeFinance && reg ? reg.payment_status : null,
      created_by_name: reg?.created_by_name ?? null,
    };
  });

  const reservedItems = items.filter((i) => i.inventory_status === "RESERVED");
  const pendingApproval = reservedItems.filter(
    (i) =>
      i.booking_status === "PENDING_VERIFICATION" ||
      i.payment_status === "PENDING_VERIFICATION" ||
      i.payment_status === "PARTIAL"
  ).length;

  return {
    summary: {
      total: items.length,
      available: items.filter((i) => i.inventory_status === "AVAILABLE").length,
      reserved: reservedItems.length,
      booked: Math.max(0, reservedItems.length - pendingApproval),
      pending_approval: pendingApproval,
      sold: items.filter((i) => i.inventory_status === "SOLD").length,
      cancelled: items.filter((i) => i.inventory_status === "CANCELLED").length,
      reservation_ttl_minutes: state.reservationTtlMinutes ?? 2880,
    },
    items,
    recent_logs: state.ticketLifecycleLogs.slice(0, 50),
  };
}

export function scanMockTicketInventory(
  actor: AdminSessionUser,
  rawInput: string,
  includeFinance: boolean
): InventoryScanResult {
  const state = loadState();
  const now = new Date().toISOString();
  const swept = sweepExpiredMockReservations(state, now);
  if (swept.releasedCount > 0) saveState(state);

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      found: false,
      scan_state: "INVALID",
      can_sell: false,
      message_bn: "QR টোকেন অথবা Ticket ID লিখুন / স্ক্যান করুন।",
    };
  }

  let slot: TicketInventoryRecord | undefined;
  const extractedToken = extractQrTokenFromInput(trimmed);
  if (extractedToken.startsWith("SSDP27.") || trimmed.includes("/ticket/")) {
    const tokenHash = sharedHashQrToken(extractedToken);
    slot = findMockSlotByQrTokenHash(state, tokenHash);
    if (!slot) {
      const qr = state.qrTokens.find((q) => q.token_hash === tokenHash);
      if (qr) {
        if (qr.status === "REVOKED") {
          appendAudit(
            state,
            { type: actor.role, id: actor.id, name: actor.name_bn },
            "REVOKED_QR_SCAN_ATTEMPT",
            "qr_tokens",
            qr.id,
            { input: extractedToken.slice(0, 14) }
          );
          saveState(state);
          return {
            found: true,
            scan_state: "REVOKED",
            can_sell: false,
            message_bn: "সতর্কতা: এই QR স্টিকারটি বাতিল (REVOKED) করা হয়েছে!",
          };
        }
        slot = state.ticketInventory.find(
          (t) => t.participant_id === qr.participant_id
        );
      }
    }
  } else if (isValidTicketNumber(trimmed)) {
    const cleanCode = normalizeTicketNumber(trimmed);
    slot = state.ticketInventory.find((t) => t.ticket_code === cleanCode);
  }

  if (!slot) {
    return {
      found: false,
      scan_state: "INVALID",
      can_sell: false,
      message_bn: "অবৈধ QR অথবা ভুল টিকিট নম্বর! শুধুমাত্র ৩ ডিজিটের বৈধ নম্বর (001–500) বা অফিসিয়াল QR স্ক্যান করুন।",
    };
  }

  const p = slot.participant_id
    ? state.participants.find((pt) => pt.id === slot!.participant_id)
    : null;
  const reg = slot.registration_id
    ? state.registrations.find((r) => r.id === slot!.registration_id)
    : null;
  const fam = reg ? state.families.find((f) => f.id === reg.family_id) : null;
  const bStatus = reg ? deriveBookingStatus(state, reg) : null;

  let scanState: AdminScanState = "AVAILABLE";
  let msg = `${slot.ticket_code} বিক্রয়ের জন্য খালি আছে — পেপার বুক নিবন্ধন শুরু করুন।`;

  if (slot.inventory_status === "SOLD") {
    scanState = "SOLD";
    msg = `${slot.ticket_code} ইতিমধ্যেই বিক্রিত (SOLD)! নতুন করে বিক্রি করা যাবে না।`;
  } else if (slot.inventory_status === "CANCELLED") {
    scanState = "CANCELLED";
    msg = `${slot.ticket_code} বর্তমানে বাতিল (CANCELLED) অবস্থায় রয়েছে।`;
  } else if (slot.inventory_status === "RESERVED") {
    if (
      bStatus === "PENDING_VERIFICATION" ||
      reg?.payment_status === "PENDING_VERIFICATION" ||
      reg?.payment_status === "PARTIAL"
    ) {
      scanState = "PAYMENT_PENDING";
      msg = `${slot.ticket_code}-এর পেমেন্ট অনুমোদনের অপেক্ষায় — ডুপ্লিকেট বিক্রি নিষিদ্ধ!`;
    } else {
      scanState = "BOOKED";
      msg = `${slot.ticket_code} ইতিমধ্যে সংরক্ষিত (BOOKED) — বর্তমানে বিক্রি করা যাবে না।`;
    }
  }

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "QR_SCAN_CHECKED",
    "ticket_inventory",
    slot.id,
    { ticket_code: slot.ticket_code, scan_state: scanState }
  );
  saveState(state);

  return {
    found: true,
    scan_state: scanState,
    can_sell: scanState === "AVAILABLE",
    message_bn: msg,
    ticket_code: slot.ticket_code,
    ticket_seq: slot.ticket_seq,
    inventory_status: slot.inventory_status,
    qr_key_version: slot.qr_key_version,
    sales_channel: slot.sales_channel,
    reserved_at: slot.reserved_at,
    reserved_until: reg?.payment_deadline_at ?? slot.reserved_until,
    sold_at: slot.sold_at,
    registration_id: reg?.id ?? null,
    tracking_code: fam?.tracking_code ?? null,
    booking_status: bStatus,
    payment_status: includeFinance && reg ? reg.payment_status : null,
    total_amount: includeFinance && reg ? reg.total_amount : null,
    paid_amount: includeFinance && reg ? reg.paid_amount : null,
    due_amount: includeFinance && reg ? reg.due_amount : null,
    participant_name: p?.name ?? null,
    participant_phone: includeFinance && p ? p.phone : null,
  };
}

export function getMockTicketSlotDetail(
  rawTicketCode: string,
  includeFinance: boolean
): TicketSlotDetail | null {
  const state = loadState();
  const cleanCode = normalizeTicketNumber(rawTicketCode);
  if (!isValidTicketNumber(cleanCode)) return null;
  const slot = state.ticketInventory.find((t) => t.ticket_code === cleanCode);
  if (!slot) return null;

  const p = slot.participant_id
    ? state.participants.find((pt) => pt.id === slot.participant_id)
    : null;
  const reg = slot.registration_id
    ? state.registrations.find((r) => r.id === slot.registration_id)
    : null;
  const fam = reg ? state.families.find((f) => f.id === reg.family_id) : null;
  const payments =
    includeFinance && reg
      ? state.payments
          .filter((pm) => pm.registration_id === reg.id)
          .map((pm) => ({
            id: pm.id,
            method: pm.method,
            amount: pm.amount,
            status: pm.status,
            trx_id: pm.trx_id || null,
            submitted_by_name: pm.submitted_by_name ?? null,
            verified_by_name: pm.verified_by_name ?? null,
            created_at: pm.created_at,
          }))
      : [];

  return {
    slot: {
      ...slot,
      booking_status: reg ? deriveBookingStatus(state, reg) : null,
      payment_deadline_at: reg?.payment_deadline_at ?? slot.reserved_until ?? null,
      tracking_code: fam?.tracking_code ?? null,
      participant_name: p?.name ?? null,
      participant_phone: includeFinance && p ? p.phone : null,
      participant_age_label: p?.age_category_label_bn ?? null,
      food_preference: p?.food_preference ?? null,
      building_name_bn: fam ? resolveFamilyBuildingDisplay(state, fam) : null,
      created_by_name: reg?.created_by_name ?? null,
      payment_status: includeFinance && reg ? reg.payment_status : null,
      total_amount: includeFinance && reg ? reg.total_amount : null,
      paid_amount: includeFinance && reg ? reg.paid_amount : null,
      due_amount: includeFinance && reg ? reg.due_amount : null,
    },
    payments,
    lifecycle_logs: state.ticketLifecycleLogs.filter(
      (l) => l.ticket_code === slot.ticket_code
    ),
  };
}

export function releaseMockTicketSlot(
  actor: AdminSessionUser,
  rawTicketCode: string,
  reason: string
): {
  released: boolean;
  ticket_code: string;
  previous_status: TicketInventoryStatus;
  new_status: TicketInventoryStatus;
  tracking_code: string | null;
  preserved_payment_count: number;
} {
  if (actor.role !== "SUPER_ADMIN") {
    throw new MockStoreError(
      "FORBIDDEN",
      "টিকিট রিলিজ করার অনুমতি শুধুমাত্র সুপার অ্যাডমিনের রয়েছে।",
      403
    );
  }
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) {
    throw new MockStoreError(
      "VALIDATION_ERROR",
      "টিকিট রিলিজ করার সুনির্দিষ্ট কারণ (কমপক্ষে ৩ অক্ষর) লিখুন।",
      400
    );
  }

  const state = loadState();
  const cleanCode = normalizeTicketNumber(rawTicketCode);
  const slot = isValidTicketNumber(cleanCode)
    ? state.ticketInventory.find((t) => t.ticket_code === cleanCode)
    : undefined;

  if (!slot) {
    throw new MockStoreError("NOT_FOUND", "টিকিটটি খুঁজে পাওয়া যায়নি।", 404);
  }
  if (slot.inventory_status === "SOLD") {
    throw new MockStoreError(
      "TICKET_ALREADY_SOLD",
      "বিক্রিত (SOLD) টিকিট রিলিজ করা যাবে না।",
      409
    );
  }
  if (slot.inventory_status === "AVAILABLE") {
    throw new MockStoreError(
      "TICKET_ALREADY_AVAILABLE",
      "এই টিকিটটি ইতিমধ্যেই খালি (AVAILABLE) রয়েছে।",
      409
    );
  }
  if (slot.inventory_status !== "RESERVED") {
    throw new MockStoreError(
      "TICKET_NOT_RELEASABLE",
      `বর্তমান অবস্থা (${slot.inventory_status}) রিলিজের জন্য উপযুক্ত নয়।`,
      409
    );
  }

  const reg = slot.registration_id
    ? state.registrations.find((r) => r.id === slot.registration_id)
    : undefined;
  const fam = reg
    ? state.families.find((f) => f.id === reg.family_id)
    : undefined;

  if (
    reg &&
    (reg.payment_status === "PAID" ||
      reg.payment_status === "FREE" ||
      reg.paid_amount > 0)
  ) {
    throw new MockStoreError(
      "TICKET_ALREADY_PAID",
      "পরিশোধিত (PAID) নিবন্ধনের টিকিট সরাসরি রিলিজ করা যাবে না।",
      409
    );
  }

  const prevStatus = slot.inventory_status;
  const prevRegId = slot.registration_id;
  const prevParticipantId = slot.participant_id;
  const now = new Date().toISOString();

  // Preserve historical participant & payment rows; clear unique active ticket bindings
  if (prevParticipantId) {
    const part = state.participants.find((p) => p.id === prevParticipantId);
    if (part) {
      part.legacy_ticket_serial = part.legacy_ticket_serial ?? part.ticket_serial;
      part.ticket_code = null;
    }
    for (const t of state.tickets) {
      if (t.participant_id === prevParticipantId) {
        t.status = "REVOKED";
        t.revoked_reason = `ADMIN_RELEASED: ${cleanReason}`;
        t.revoked_at = now;
      }
    }
    for (const q of state.qrTokens) {
      if (q.participant_id === prevParticipantId) {
        q.status = "REVOKED";
        q.token_hash = `RETIRED:${q.id}`;
        q.revoked_at = now;
      }
    }
  }

  // Return central inventory slot back to AVAILABLE, keeping original QR identity intact
  slot.inventory_status = "AVAILABLE";
  slot.sales_channel = null;
  slot.registration_id = null;
  slot.participant_id = null;
  slot.reserved_at = null;
  slot.reserved_until = null;
  slot.sold_at = null;
  slot.cancelled_at = null;
  slot.cancel_reason = "";
  slot.updated_at = now;

  if (reg) {
    const stillHoldsAny = state.ticketInventory.some(
      (t) =>
        t.registration_id === reg.id &&
        (t.inventory_status === "RESERVED" || t.inventory_status === "SOLD")
    );
    if (!stillHoldsAny) {
      reg.booking_status = "CANCELLED";
      reg.registration_status = "REJECTED";
      reg.void_reason = `ADMIN_RELEASED: ${cleanReason}`;
    }
  }

  // Preserve payments untouched (never approve/reject/delete), only add reconciliation flag on pending rows
  const relatedPayments = prevRegId
    ? state.payments.filter((pm) => pm.registration_id === prevRegId)
    : [];
  for (const pm of relatedPayments) {
    if (pm.status === "PENDING_VERIFICATION") {
      pm.needs_reconciliation = true;
      pm.reconciliation_note = `সম্পৃক্ত টিকিট (${slot.ticket_code}) সুপার অ্যাডমিন কর্তৃক রিলিজ করা হয়েছে: ${cleanReason}`;
    }
  }

  state.ticketLifecycleLogs.unshift({
    id: crypto.randomUUID(),
    event_id: DEFAULT_EVENT.id,
    ticket_id: slot.id,
    ticket_code: slot.ticket_code,
    previous_status: prevStatus,
    new_status: "AVAILABLE",
    actor_type: "SUPER_ADMIN",
    actor_id: actor.id,
    actor_name: actor.name_bn,
    reason: `ADMIN_MANUAL_RELEASE: ${cleanReason}`,
    metadata: {
      previous_registration_id: prevRegId,
      previous_participant_id: prevParticipantId,
      tracking_code: fam?.tracking_code ?? null,
      previous_payment_status: reg?.payment_status ?? null,
      related_payment_ids: relatedPayments.map((pm) => pm.id),
      release_reason: cleanReason,
    },
    created_at: now,
  });

  appendAudit(
    state,
    { type: "SUPER_ADMIN", id: actor.id, name: actor.name_bn },
    "TICKET_RELEASED_BY_ADMIN",
    "ticket_inventory",
    slot.id,
    {
      module: "TICKET",
      ticket_code: slot.ticket_code,
      previous_status: prevStatus,
      new_status: "AVAILABLE",
      tracking_code: fam?.tracking_code ?? null,
      previous_registration_id: prevRegId,
      previous_payment_status: reg?.payment_status ?? null,
      related_payment_ids: relatedPayments.map((pm) => pm.id),
      reason: cleanReason,
    }
  );

  dispatchMockNotification(state, {
    event_type: "TICKET_CANCELLED",
    title_bn: `টিকিট রিলিজ করা হয়েছে (${slot.ticket_code})`,
    message_bn: `${slot.ticket_code} পুনরায় AVAILABLE হয়েছে (${actor.name_bn} — ${cleanReason})।`,
    related_ticket_code: slot.ticket_code,
    related_registration_id: prevRegId,
    related_payment_id: relatedPayments[0]?.id ?? null,
    target_url: `/admin/inventory?ticket=${encodeURIComponent(slot.ticket_code)}`,
    event_key: `release:${slot.ticket_code}:${now}`,
    audience: "BOTH",
  });

  saveState(state);
  emitAdminRealtimePulse({
    type: "INVENTORY_CHANGED",
    ticket_code: slot.ticket_code,
  });

  return {
    released: true,
    ticket_code: slot.ticket_code,
    previous_status: prevStatus,
    new_status: "AVAILABLE",
    tracking_code: fam?.tracking_code ?? null,
    preserved_payment_count: relatedPayments.length,
  };
}

export function reactivateMockTicketSlot(
  actor: AdminSessionUser,
  rawTicketCode: string,
  reason: string,
  idempotencyKey?: string
): {
  reactivated: boolean;
  idempotent_replay: boolean;
  ticket_uuid: string;
  ticket_number: string;
  ticket_code: string;
  previous_status: TicketInventoryStatus;
  new_status: TicketInventoryStatus;
  tracking_code: string | null;
  preserved_payment_count: number;
} {
  if (actor.role === "HISHAB") {
    throw new MockStoreError(
      "FORBIDDEN",
      "হিসাব (Hishab) রোল থেকে বাতিল টিকিট পুনরায় সক্রিয় করা কঠোরভাবে নিষিদ্ধ।",
      403
    );
  }
  if (!canReactivateTicket(actor)) {
    throw new MockStoreError(
      "FORBIDDEN",
      "বাতিল টিকিট পুনরায় সক্রিয় করার অনুমতি শুধুমাত্র সুপার অ্যাডমিন বা অনুমোদিত রোলের রয়েছে।",
      403
    );
  }

  const cleanReason = reason.trim();
  if (cleanReason.length < 3) {
    throw new MockStoreError(
      "VALIDATION_ERROR",
      "পুনরায় সক্রিয় করার সুনির্দিষ্ট কারণ (কমপক্ষে ৩ অক্ষর) লিখুন।",
      400
    );
  }

  const cleanIdem = idempotencyKey?.trim() || "";
  const cleanCode = normalizeTicketNumber(rawTicketCode);
  if (!isValidTicketNumber(cleanCode)) {
    throw new MockStoreError(
      "VALIDATION_ERROR",
      "সঠিক ৩ ডিজিটের টিকিট নম্বর (001–500) দিন।",
      400
    );
  }

  const state = loadState();
  if (cleanIdem) {
    const existingLog = state.ticketLifecycleLogs.find(
      (log) =>
        log.ticket_code === cleanCode &&
        (log.metadata as Record<string, unknown> | undefined)?.action_type ===
          "TICKET_REACTIVATED" &&
        (log.metadata as Record<string, unknown> | undefined)?.idempotency_key ===
          cleanIdem
    );
    if (existingLog) {
      return {
        reactivated: true,
        idempotent_replay: true,
        ticket_uuid: existingLog.ticket_id,
        ticket_number: existingLog.ticket_code,
        ticket_code: existingLog.ticket_code,
        previous_status: existingLog.previous_status as TicketInventoryStatus,
        new_status: existingLog.new_status as TicketInventoryStatus,
        tracking_code:
          ((existingLog.metadata as Record<string, unknown> | undefined)
            ?.tracking_code as string | null) ?? null,
        preserved_payment_count: Array.isArray(
          (existingLog.metadata as Record<string, unknown> | undefined)
            ?.related_payment_ids
        )
          ? (
              (existingLog.metadata as Record<string, unknown>)
                .related_payment_ids as unknown[]
            ).length
          : 0,
      };
    }
  }

  const slot = state.ticketInventory.find((t) => t.ticket_code === cleanCode);
  if (!slot) {
    throw new MockStoreError("NOT_FOUND", "টিকিটটি খুঁজে পাওয়া যায়নি।", 404);
  }

  if (slot.inventory_status === "AVAILABLE") {
    throw new MockStoreError(
      "TICKET_ALREADY_AVAILABLE",
      "এই টিকিটটি ইতিমধ্যেই সক্রিয় ও খালি (AVAILABLE) রয়েছে।",
      409
    );
  }
  if (slot.inventory_status === "SOLD") {
    throw new MockStoreError(
      "TICKET_SOLD_CANNOT_REACTIVATE",
      "বিক্রিত (SOLD) টিকিট পুনরায় সক্রিয় করা যাবে না। কেবল CANCELLED টিকিটই সক্রিয় করা যায়।",
      409
    );
  }
  if (slot.inventory_status !== "CANCELLED") {
    throw new MockStoreError(
      "TICKET_NOT_CANCELLED",
      `টিকিটটি বর্তমানে ${slot.inventory_status} অবস্থায় রয়েছে। কেবল CANCELLED টিকিটই পুনরায় সক্রিয় করা যাবে।`,
      409
    );
  }

  // Check duplicate slot conflict in inventory
  const dupConflict = state.ticketInventory.some(
    (other) =>
      other.id !== slot.id &&
      (other.ticket_code === slot.ticket_code || other.ticket_seq === slot.ticket_seq)
  );
  if (dupConflict) {
    throw new MockStoreError(
      "INVENTORY_SLOT_CONFLICT",
      "ইনভেন্টরিতে ডুপ্লিকেট টিকিট স্লট পাওয়া গেছে। সমন্বয় না করে সক্রিয় করা যাবে না।",
      409
    );
  }

  const prevRegId = slot.registration_id;
  const prevParticipantId = slot.participant_id;
  const prevCancelReason = slot.cancel_reason;
  const reg = prevRegId
    ? state.registrations.find((r) => r.id === prevRegId)
    : undefined;
  const fam = reg
    ? state.families.find((f) => f.id === reg.family_id)
    : undefined;
  const relatedPayments = reg
    ? state.payments.filter((pm) => pm.registration_id === reg.id)
    : [];

  if (reg) {
    if (reg.registration_status !== "REJECTED" && reg.registration_status !== "VOID") {
      throw new MockStoreError(
        "ACTIVE_REGISTRATION_CONFLICT",
        "এই টিকিটের সাথে এখনো একটি সক্রিয় নিবন্ধন যুক্ত রয়েছে। আগে সংশ্লিষ্ট নিবন্ধন বাতিল করুন।",
        409
      );
    }

    const hasUnreconciledPayment =
      reg.paid_amount > 0 ||
      reg.payment_status === "PAID" ||
      reg.payment_status === "PARTIAL" ||
      reg.payment_status === "REFUND_PENDING" ||
      relatedPayments.some(
        (pm) =>
          pm.status === "VERIFIED" ||
          pm.status === "PENDING_VERIFICATION" ||
          pm.status === "REFUNDED" ||
          Boolean(pm.needs_reconciliation)
      );

    if (hasUnreconciledPayment) {
      throw new MockStoreError(
        "PAYMENT_RECONCILIATION_REQUIRED",
        "এই বাতিল টিকিটের সাথে যাচাইকৃত বা অপেক্ষমাণ পেমেন্ট/অর্থের ইতিহাস রয়েছে। পেমেন্ট সমন্বয় (Reconciliation) ছাড়া সরাসরি AVAILABLE করা যাবে না।",
        409
      );
    }
  }

  // Ensure no active registration participant still points to this ticket_code
  const lingeringActiveParticipant = state.participants.some((p) => {
    if (p.ticket_code !== slot.ticket_code) return false;
    const pReg = state.registrations.find((r) => r.id === p.registration_id);
    if (!pReg) return false;
    return (
      (pReg.registration_status !== "REJECTED" &&
        pReg.registration_status !== "VOID") ||
      pReg.paid_amount > 0 ||
      pReg.payment_status === "PAID" ||
      pReg.payment_status === "PARTIAL" ||
      pReg.payment_status === "REFUND_PENDING"
    );
  });
  if (lingeringActiveParticipant) {
    throw new MockStoreError(
      "ACTIVE_REGISTRATION_CONFLICT",
      "এই টিকিট নম্বরে একটি সক্রিয় অংশগ্রহণকারী রেকর্ড রয়েছে। পুনঃসক্রিয় করা সম্ভব নয়।",
      409
    );
  }

  // Preserve historical participant, registration, and payment records untouched;
  // only unbind active ticket_code from the cancelled historical participant row.
  if (prevParticipantId) {
    const part = state.participants.find((p) => p.id === prevParticipantId);
    if (part) {
      part.legacy_ticket_serial = part.legacy_ticket_serial ?? part.ticket_serial;
      part.ticket_code = null;
    }
  }

  const now = new Date().toISOString();
  // Reuse the same slot UUID, 3-digit ticket number, and pre-generated QR identity
  slot.inventory_status = "AVAILABLE";
  slot.sales_channel = null;
  slot.registration_id = null;
  slot.participant_id = null;
  slot.reserved_at = null;
  slot.reserved_until = null;
  slot.sold_at = null;
  slot.cancelled_at = null;
  slot.cancel_reason = "";
  slot.updated_at = now;

  state.ticketLifecycleLogs.unshift({
    id: crypto.randomUUID(),
    event_id: DEFAULT_EVENT.id,
    ticket_id: slot.id,
    ticket_code: slot.ticket_code,
    previous_status: "CANCELLED",
    new_status: "AVAILABLE",
    actor_type: actor.role,
    actor_id: actor.id,
    actor_name: actor.name_bn,
    reason: `TICKET_REACTIVATED: ${cleanReason}`,
    metadata: {
      action_type: "TICKET_REACTIVATED",
      ticket_uuid: slot.id,
      ticket_number: slot.ticket_code,
      actor_user_id: actor.id,
      actor_role: actor.role,
      reason: cleanReason,
      idempotency_key: cleanIdem || null,
      previous_registration_id: prevRegId,
      previous_participant_id: prevParticipantId,
      previous_cancel_reason: prevCancelReason,
      tracking_code: fam?.tracking_code ?? null,
      related_payment_ids: relatedPayments.map((pm) => pm.id),
    },
    created_at: now,
  });

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "TICKET_REACTIVATED",
    "ticket_inventory",
    slot.id,
    {
      module: "TICKET",
      ticket_uuid: slot.id,
      ticket_number: slot.ticket_code,
      ticket_code: slot.ticket_code,
      previous_status: "CANCELLED",
      new_status: "AVAILABLE",
      action_type: "TICKET_REACTIVATED",
      actor_user_id: actor.id,
      actor_role: actor.role,
      actor_name: actor.name_bn,
      reason: cleanReason,
      tracking_code: fam?.tracking_code ?? null,
      previous_registration_id: prevRegId,
      related_payment_ids: relatedPayments.map((pm) => pm.id),
    }
  );

  dispatchMockNotification(state, {
    event_type: "TICKET_REACTIVATED",
    title_bn: `টিকিট পুনরায় সক্রিয় হয়েছে (${slot.ticket_code})`,
    message_bn: `বাতিল থাকা টিকিট ${slot.ticket_code} পুনরায় AVAILABLE করা হয়েছে (${actor.name_bn} — ${cleanReason})।`,
    related_ticket_code: slot.ticket_code,
    related_registration_id: prevRegId,
    related_payment_id: relatedPayments[0]?.id ?? null,
    target_url: `/admin/inventory?ticket=${encodeURIComponent(slot.ticket_code)}`,
    event_key: `reactivate:${slot.ticket_code}:${now}`,
    audience: "BOTH",
  });

  saveState(state);
  emitAdminRealtimePulse({
    type: "INVENTORY_CHANGED",
    ticket_code: slot.ticket_code,
  });

  return {
    reactivated: true,
    idempotent_replay: false,
    ticket_uuid: slot.id,
    ticket_number: slot.ticket_code,
    ticket_code: slot.ticket_code,
    previous_status: "CANCELLED",
    new_status: "AVAILABLE",
    tracking_code: fam?.tracking_code ?? null,
    preserved_payment_count: relatedPayments.length,
  };
}

export function cancelMockTicketSlot(
  actor: AdminSessionUser,
  rawTicketCode: string,
  reason: string
): {
  cancelled: boolean;
  ticket_uuid: string;
  ticket_number: string;
  ticket_code: string;
  previous_status: TicketInventoryStatus;
  new_status: TicketInventoryStatus;
  tracking_code: string | null;
  preserved_payment_count: number;
} {
  if (actor.role === "HISHAB") {
    throw new MockStoreError(
      "FORBIDDEN",
      "হিসাব (Hishab) রোল থেকে কোনো টিকিট বাতিল করা কঠোরভাবে নিষিদ্ধ।",
      403
    );
  }
  if (!canCancelTicket(actor)) {
    throw new MockStoreError(
      "FORBIDDEN",
      "টিকিট বাতিল করার অনুমতি আপনার নেই।",
      403
    );
  }
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) {
    throw new MockStoreError(
      "VALIDATION_ERROR",
      "টিকিট বাতিলের কারণ কমপক্ষে ৩ অক্ষরে লিখুন।",
      400
    );
  }

  const cleanCode = normalizeTicketNumber(rawTicketCode);
  if (!isValidTicketNumber(cleanCode)) {
    throw new MockStoreError(
      "VALIDATION_ERROR",
      "সঠিক ৩ ডিজিটের টিকিট নম্বর (001–500) দিন।",
      400
    );
  }

  const state = loadState();
  const slot = state.ticketInventory.find((t) => t.ticket_code === cleanCode);
  if (!slot) {
    throw new MockStoreError("NOT_FOUND", "টিকিটটি খুঁজে পাওয়া যায়নি।", 404);
  }
  if (slot.inventory_status === "CANCELLED") {
    throw new MockStoreError(
      "TICKET_ALREADY_CANCELLED",
      "এই টিকিটটি ইতিমধ্যেই বাতিল (CANCELLED) অবস্থায় রয়েছে।",
      409
    );
  }
  if (slot.inventory_status === "AVAILABLE") {
    throw new MockStoreError(
      "TICKET_ALREADY_AVAILABLE",
      "খালি (AVAILABLE) টিকিট বাতিল করার প্রয়োজন নেই।",
      409
    );
  }

  const prevStatus = slot.inventory_status;
  const prevRegId = slot.registration_id;
  const prevParticipantId = slot.participant_id;
  const reg = prevRegId
    ? state.registrations.find((r) => r.id === prevRegId)
    : undefined;
  const fam = reg
    ? state.families.find((f) => f.id === reg.family_id)
    : undefined;
  const relatedPayments = prevRegId
    ? state.payments.filter((pm) => pm.registration_id === prevRegId)
    : [];
  const now = new Date().toISOString();

  if (prevParticipantId) {
    const part = state.participants.find((p) => p.id === prevParticipantId);
    if (part) {
      part.legacy_ticket_serial = part.legacy_ticket_serial ?? part.ticket_serial;
      part.ticket_code = null;
    }
    for (const t of state.tickets) {
      if (t.participant_id === prevParticipantId) {
        t.status = "REVOKED";
        t.revoked_reason = `TICKET_CANCELLED: ${cleanReason}`;
        t.revoked_at = now;
      }
    }
    for (const q of state.qrTokens) {
      if (q.participant_id === prevParticipantId) {
        q.status = "REVOKED";
        q.token_hash = `RETIRED:${q.id}`;
        q.token = "";
        q.revoked_at = now;
      }
    }
  }

  slot.inventory_status = "CANCELLED";
  slot.cancelled_at = now;
  slot.cancel_reason = cleanReason;
  slot.reserved_until = null;
  slot.updated_at = now;

  if (reg) {
    const stillHoldsAny = state.ticketInventory.some(
      (t) =>
        t.registration_id === reg.id &&
        (t.inventory_status === "RESERVED" || t.inventory_status === "SOLD")
    );
    if (!stillHoldsAny) {
      reg.booking_status = "CANCELLED";
      reg.registration_status = "REJECTED";
      reg.void_reason = `TICKET_CANCELLED: ${cleanReason}`;
    }
  }

  state.ticketLifecycleLogs.unshift({
    id: crypto.randomUUID(),
    event_id: DEFAULT_EVENT.id,
    ticket_id: slot.id,
    ticket_code: slot.ticket_code,
    previous_status: prevStatus,
    new_status: "CANCELLED",
    actor_type: actor.role,
    actor_id: actor.id,
    actor_name: actor.name_bn,
    reason: `TICKET_CANCELLED: ${cleanReason}`,
    metadata: {
      action_type: "TICKET_CANCELLED",
      ticket_uuid: slot.id,
      ticket_number: slot.ticket_code,
      actor_user_id: actor.id,
      actor_role: actor.role,
      reason: cleanReason,
      previous_registration_id: prevRegId,
      previous_participant_id: prevParticipantId,
      tracking_code: fam?.tracking_code ?? null,
      related_payment_ids: relatedPayments.map((pm) => pm.id),
    },
    created_at: now,
  });

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "TICKET_CANCELLED",
    "ticket_inventory",
    slot.id,
    {
      module: "TICKET",
      ticket_uuid: slot.id,
      ticket_number: slot.ticket_code,
      ticket_code: slot.ticket_code,
      previous_status: prevStatus,
      new_status: "CANCELLED",
      action_type: "TICKET_CANCELLED",
      actor_user_id: actor.id,
      actor_role: actor.role,
      actor_name: actor.name_bn,
      reason: cleanReason,
      tracking_code: fam?.tracking_code ?? null,
      previous_registration_id: prevRegId,
      related_payment_ids: relatedPayments.map((pm) => pm.id),
    }
  );

  dispatchMockNotification(state, {
    event_type: "TICKET_CANCELLED",
    title_bn: `টিকিট বাতিল করা হয়েছে (${slot.ticket_code})`,
    message_bn: `${slot.ticket_code} বাতিল (CANCELLED) করা হয়েছে (${actor.name_bn} — ${cleanReason})।`,
    related_ticket_code: slot.ticket_code,
    related_registration_id: prevRegId,
    related_payment_id: relatedPayments[0]?.id ?? null,
    target_url: `/admin/inventory?ticket=${encodeURIComponent(slot.ticket_code)}`,
    event_key: `cancel:${slot.ticket_code}:${now}`,
    audience: "BOTH",
  });

  saveState(state);
  emitAdminRealtimePulse({
    type: "INVENTORY_CHANGED",
    ticket_code: slot.ticket_code,
  });

  return {
    cancelled: true,
    ticket_uuid: slot.id,
    ticket_number: slot.ticket_code,
    ticket_code: slot.ticket_code,
    previous_status: prevStatus,
    new_status: "CANCELLED",
    tracking_code: fam?.tracking_code ?? null,
    preserved_payment_count: relatedPayments.length,
  };
}

export function listMockAdminNotifications(
  user: AdminSessionUser,
  limit = 40
): { notifications: AdminNotificationRecord[]; unread_count: number } {
  const state = loadState();
  const mine = (state.notifications || []).filter(
    (n) => n.recipient_user_id === user.id
  );
  return {
    notifications: mine.slice(0, limit),
    unread_count: mine.filter((n) => !n.read_at).length,
  };
}

export function markMockAdminNotificationsRead(
  user: AdminSessionUser,
  ids: string[] | "ALL"
): { updated_count: number; unread_count: number } {
  const state = loadState();
  const now = new Date().toISOString();
  let updated = 0;
  for (const n of state.notifications || []) {
    if (n.recipient_user_id !== user.id || n.read_at) continue;
    if (ids === "ALL" || ids.includes(n.id)) {
      n.read_at = now;
      updated++;
    }
  }
  if (updated > 0) saveState(state);
  const unread = (state.notifications || []).filter(
    (n) => n.recipient_user_id === user.id && !n.read_at
  ).length;
  return { updated_count: updated, unread_count: unread };
}

export function sweepExpiredMockReservationsPublic(actor: AdminSessionUser): {
  released_count: number;
  expired_registration_ids: string[];
} {
  const state = loadState();
  const res = sweepExpiredMockReservations(state);
  if (res.releasedCount > 0) {
    appendAudit(
      state,
      { type: actor.role, id: actor.id, name: actor.name_bn },
      "RESERVATIONS_SWEPT",
      "ticket_inventory",
      null,
      res
    );
    saveState(state);
  }
  return {
    released_count: res.releasedCount,
    expired_registration_ids: res.expiredRegistrationIds,
  };
}

export function updateMockReservationTtl(
  actor: AdminSessionUser,
  ttlMinutes: number
): number {
  if (!Number.isInteger(ttlMinutes) || ttlMinutes < 1 || ttlMinutes > 1440) {
    throw new MockStoreError(
      "INVALID_TTL",
      "রিজার্ভেশন সময় ১ থেকে ১৪৪০ মিনিটের মধ্যে হতে হবে।",
      400
    );
  }
  const state = loadState();
  state.reservationTtlMinutes = ttlMinutes;
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "RESERVATION_TTL_UPDATED",
    "event_settings",
    null,
    { reservation_ttl_minutes: ttlMinutes }
  );
  saveState(state);
  return ttlMinutes;
}

// ----------------------------------------------------------------------------
// PHASE E: CRYPTOGRAPHIC RAFFLE / LUCKY DRAW ENGINE (MODES 1, 2 & 3)
// ----------------------------------------------------------------------------

function computeEligibleMockRafflePool(
  state: MockDbState,
  config: RafflePoolConfig
): RaffleEligibleParticipant[] {
  const regMap = new Map(state.registrations.map((r) => [r.id, r]));
  const famMap = new Map(state.families.map((f) => [f.id, f]));
  const partMap = new Map(state.participants.map((p) => [p.id, p]));
  const currentLockedDraw = (state.raffleDraws ?? []).find(
    (d) => d.status === "LOCKED"
  );
  const activeWinnerIds = new Set(
    (state.raffleWinners ?? [])
      .filter(
        (w) =>
          w.status === "ACTIVE" ||
          (currentLockedDraw &&
            w.draw_id === currentLockedDraw.id &&
            w.status === "REDRAWN_VOID")
      )
      .map((w) => w.participant_id)
  );
  const committeeNames = new Set(
    state.committee.members.map((m) => m.name_bn.trim().toLowerCase())
  );

  const eligible: RaffleEligibleParticipant[] = [];
  for (const inv of state.ticketInventory) {
    if (!inv.participant_id || !inv.registration_id) continue;
    if (inv.inventory_status === "CANCELLED" || inv.inventory_status === "AVAILABLE") {
      continue;
    }
    const p = partMap.get(inv.participant_id);
    const reg = regMap.get(inv.registration_id);
    if (!p || !reg) continue;
    if (reg.registration_status === "VOID" || reg.registration_status === "REJECTED") {
      continue;
    }
    if (!config.include_unpaid) {
      if (inv.inventory_status !== "SOLD") continue;
      if (reg.payment_status !== "PAID" && reg.payment_status !== "FREE") continue;
    }
    if (!config.include_under_3 && p.age_category_code === "UNDER_3") {
      continue;
    }
    if (
      !config.include_committee &&
      committeeNames.has(p.name.trim().toLowerCase())
    ) {
      continue;
    }
    if (activeWinnerIds.has(p.id)) {
      continue;
    }
    const fam = famMap.get(p.family_id);
    eligible.push({
      participant_id: p.id,
      ticket_inventory_id: inv.id,
      ticket_code: inv.ticket_code,
      ticket_serial: inv.ticket_seq,
      name: p.name,
      tracking_code: fam?.tracking_code || "",
      age_category_code: p.age_category_code,
      age_category_label_bn: p.age_category_label_bn,
      channel: reg.channel,
      payment_status: reg.payment_status,
      inventory_status: inv.inventory_status,
    });
  }

  return eligible.sort((a, b) => a.ticket_serial - b.ticket_serial);
}

function syncRaffleWinnersToLuckyDrawActivity(state: MockDbState): void {
  const lucky = state.foodActivities.activities.find(
    (a) => a.activity_type === "LUCKY_DRAW"
  );
  if (!lucky) return;

  const activeWinners = (state.raffleWinners ?? [])
    .filter((w) => w.status === "ACTIVE")
    .sort((a, b) => a.prize_rank - b.prize_rank);

  lucky.config_json = {
    ...lucky.config_json,
    winners: activeWinners.map((w) => ({
      id: w.id,
      prize_bn: w.prize_title_bn,
      ticket_serial: w.ticket_code,
      winner_name_bn: w.winner_name_bn,
      ticket_type_bn: w.ticket_type_bn,
      drawn_at: w.drawn_at,
    })),
  };
  lucky.updated_at = new Date().toISOString();
}

export function getMockRaffleOverview(
  overrideConfig?: Partial<RafflePoolConfig>
): RaffleOverviewData {
  const state = loadState();
  const lucky = state.foodActivities.activities.find(
    (a) => a.activity_type === "LUCKY_DRAW"
  );
  const prizeCategories = lucky?.config_json?.prize_categories?.length
    ? lucky.config_json.prize_categories
    : [
        "প্রথম মেগা পুরস্কার",
        "দ্বিতীয় পুরস্কার",
        "তৃতীয় পুরস্কার",
        "বিশেষ সান্ত্বনা পুরস্কার",
      ];

  const activeDraw =
    (state.raffleDraws ?? []).find((d) => d.status === "LOCKED") ?? null;

  const config: RafflePoolConfig = {
    include_under_3:
      overrideConfig?.include_under_3 ??
      activeDraw?.config.include_under_3 ??
      false,
    include_committee:
      overrideConfig?.include_committee ??
      activeDraw?.config.include_committee ??
      true,
    include_unpaid:
      overrideConfig?.include_unpaid ??
      activeDraw?.config.include_unpaid ??
      false,
  };

  const pool = computeEligibleMockRafflePool(state, config);
  const allWinners = (state.raffleWinners ?? []).filter(
    (w) => !activeDraw || w.draw_id === activeDraw.id
  );
  const activeWinners = allWinners
    .filter((w) => w.status === "ACTIVE")
    .sort((a, b) => a.prize_rank - b.prize_rank);
  const voidedWinners = allWinners
    .filter((w) => w.status === "REDRAWN_VOID")
    .sort((a, b) => b.drawn_at.localeCompare(a.drawn_at));

  return {
    prize_categories: prizeCategories,
    active_draw: activeDraw,
    eligible_preview: {
      total_eligible: pool.length,
      pool_hash_sha256: computeRafflePoolHash(pool),
      sample: pool.slice(0, 50),
    },
    winners: activeWinners,
    voided_winners: voidedWinners,
    whatsapp_announcement_text: buildRaffleWhatsappAnnouncement(
      DEFAULT_EVENT.title_bn,
      activeWinners
    ),
  };
}

export function lockMockRafflePool(
  actor: AdminSessionUser,
  drawMode: RaffleDrawMode,
  config: RafflePoolConfig
): RaffleOverviewData {
  const state = loadState();
  state.raffleDraws = state.raffleDraws ?? [];
  state.raffleWinners = state.raffleWinners ?? [];

  for (const d of state.raffleDraws) {
    if (d.status === "LOCKED") {
      d.status = "COMPLETED";
    }
  }

  const pool = computeEligibleMockRafflePool(state, config);
  if (pool.length === 0) {
    throw new MockStoreError(
      "EMPTY_RAFFLE_POOL",
      "বর্তমান শর্তে র‍্যাফল ড্রয়ের জন্য কোনো যোগ্য টিকিট পাওয়া যায়নি।",
      400
    );
  }

  const draw: RaffleDrawRecord = {
    id: crypto.randomUUID(),
    event_id: DEFAULT_EVENT.id,
    draw_mode: drawMode,
    config,
    pool_hash_sha256: computeRafflePoolHash(pool),
    eligible_count: pool.length,
    status: "LOCKED",
    created_by_name: actor.name_bn,
    created_at: new Date().toISOString(),
  };

  state.raffleDraws.unshift(draw);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "RAFFLE_POOL_LOCKED",
    "raffle_draws",
    draw.id,
    {
      draw_mode: drawMode,
      eligible_count: pool.length,
      pool_hash_sha256: draw.pool_hash_sha256,
      config,
    }
  );
  saveState(state);
  return getMockRaffleOverview(config);
}

export function runMockRaffleDraw(
  actor: AdminSessionUser,
  input: {
    prize_title_bn?: string;
    count?: number;
    draw_mode?: RaffleDrawMode;
  }
): { newly_drawn: RaffleWinnerRecord[]; overview: RaffleOverviewData } {
  const state = loadState();
  state.raffleDraws = state.raffleDraws ?? [];
  state.raffleWinners = state.raffleWinners ?? [];

  const activeDraw = state.raffleDraws.find((d) => d.status === "LOCKED");
  if (!activeDraw) {
    throw new MockStoreError(
      "NO_LOCKED_POOL",
      "ড্র শুরু করার আগে অনুগ্রহ করে যোগ্য টিকিট পুল লক করুন।",
      400
    );
  }

  const mode = input.draw_mode ?? activeDraw.draw_mode;
  const lucky = state.foodActivities.activities.find(
    (a) => a.activity_type === "LUCKY_DRAW"
  );
  const prizeList = lucky?.config_json?.prize_categories?.length
    ? lucky.config_json.prize_categories
    : [
        "প্রথম মেগা পুরস্কার",
        "দ্বিতীয় পুরস্কার",
        "তৃতীয় পুরস্কার",
        "বিশেষ সান্ত্বনা পুরস্কার",
      ];

  const pool = computeEligibleMockRafflePool(state, activeDraw.config);
  if (pool.length === 0) {
    throw new MockStoreError(
      "POOL_EXHAUSTED",
      "যোগ্য পুলের সকল টিকিট ইতিমধ্যেই বিজয়ী হয়েছে বা আর অবশিষ্ট নেই।",
      409
    );
  }

  const shuffled = cryptographicShuffle(pool);
  const now = new Date().toISOString();
  const existingCount = state.raffleWinners.filter(
    (w) => w.draw_id === activeDraw.id && w.status === "ACTIVE"
  ).length;
  const newlyDrawn: RaffleWinnerRecord[] = [];

  if (mode === "TIER_ALL") {
    const existingPrizes = new Set(
      state.raffleWinners
        .filter((w) => w.draw_id === activeDraw.id && w.status === "ACTIVE")
        .map((w) => w.prize_title_bn)
    );
    const pendingPrizes = prizeList.filter((pr) => !existingPrizes.has(pr));
    const targets = pendingPrizes.length > 0 ? pendingPrizes : prizeList;
    const drawN = Math.min(targets.length, shuffled.length);

    for (let i = 0; i < drawN; i++) {
      const winnerPart = shuffled[i];
      const rec: RaffleWinnerRecord = {
        id: crypto.randomUUID(),
        draw_id: activeDraw.id,
        prize_rank: existingCount + i + 1,
        prize_title_bn: targets[i],
        participant_id: winnerPart.participant_id,
        ticket_inventory_id: winnerPart.ticket_inventory_id,
        ticket_code: winnerPart.ticket_code,
        ticket_serial: winnerPart.ticket_serial,
        winner_name_bn: winnerPart.name,
        tracking_code: winnerPart.tracking_code,
        ticket_type_bn:
          winnerPart.channel === "OFFLINE_PREPRINTED" ||
          winnerPart.channel === "OFFLINE_BOOK"
            ? "ফিজিক্যাল/প্রি-প্রিন্টেড"
            : "ডিজিটাল",
        status: "ACTIVE",
        redraw_reason: "",
        drawn_by_name: actor.name_bn,
        drawn_at: now,
      };
      state.raffleWinners.push(rec);
      newlyDrawn.push(rec);
    }
  } else {
    const reqCount = mode === "BATCH_CATEGORY" ? Math.max(1, input.count ?? 1) : 1;
    if (shuffled.length < reqCount) {
      throw new MockStoreError(
        "POOL_TOO_SMALL",
        `যোগ্য পুলে মাত্র ${shuffled.length}টি টিকিট বাকি আছে।`,
        409
      );
    }
    const prizeTitle = input.prize_title_bn?.trim() || prizeList[0];
    for (let i = 0; i < reqCount; i++) {
      const winnerPart = shuffled[i];
      const rec: RaffleWinnerRecord = {
        id: crypto.randomUUID(),
        draw_id: activeDraw.id,
        prize_rank: existingCount + i + 1,
        prize_title_bn:
          reqCount > 1 ? `${prizeTitle} (#${i + 1})` : prizeTitle,
        participant_id: winnerPart.participant_id,
        ticket_inventory_id: winnerPart.ticket_inventory_id,
        ticket_code: winnerPart.ticket_code,
        ticket_serial: winnerPart.ticket_serial,
        winner_name_bn: winnerPart.name,
        tracking_code: winnerPart.tracking_code,
        ticket_type_bn:
          winnerPart.channel === "OFFLINE_PREPRINTED" ||
          winnerPart.channel === "OFFLINE_BOOK"
            ? "ফিজিক্যাল/প্রি-প্রিন্টেড"
            : "ডিজিটাল",
        status: "ACTIVE",
        redraw_reason: "",
        drawn_by_name: actor.name_bn,
        drawn_at: now,
      };
      state.raffleWinners.push(rec);
      newlyDrawn.push(rec);
    }
  }

  syncRaffleWinnersToLuckyDrawActivity(state);
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "RAFFLE_DRAW_EXECUTED",
    "raffle_winners",
    activeDraw.id,
    {
      mode,
      winners: newlyDrawn.map((w) => ({
        prize: w.prize_title_bn,
        ticket_code: w.ticket_code,
        winner: w.winner_name_bn,
      })),
    }
  );
  saveState(state);

  return {
    newly_drawn: newlyDrawn,
    overview: getMockRaffleOverview(activeDraw.config),
  };
}

export function redrawMockRaffleWinner(
  actor: AdminSessionUser,
  winnerId: string,
  reason: string
): { replacement: RaffleWinnerRecord; overview: RaffleOverviewData } {
  const state = loadState();
  state.raffleDraws = state.raffleDraws ?? [];
  state.raffleWinners = state.raffleWinners ?? [];

  const target = state.raffleWinners.find(
    (w) => w.id === winnerId && w.status === "ACTIVE"
  );
  if (!target) {
    throw new MockStoreError(
      "NOT_FOUND",
      "সক্রিয় বিজয়ী রেকর্ডটি পাওয়া যায়নি।",
      404
    );
  }

  const draw = state.raffleDraws.find((d) => d.id === target.draw_id);
  if (!draw) {
    throw new MockStoreError("DRAW_NOT_FOUND", "ড্র সেশন পাওয়া যায়নি।", 404);
  }

  target.status = "REDRAWN_VOID";
  target.redraw_reason = reason;

  // Exclude both active winners AND voided winners from immediate replacement draw
  const excludedIds = new Set(
    state.raffleWinners
      .filter((w) => w.draw_id === draw.id)
      .map((w) => w.participant_id)
  );
  const candidates = computeEligibleMockRafflePool(state, draw.config).filter(
    (p) => !excludedIds.has(p.participant_id)
  );

  if (candidates.length === 0) {
    throw new MockStoreError(
      "POOL_EXHAUSTED",
      "পুনঃড্র করার মতো আর কোনো যোগ্য টিকিট অবশিষ্ট নেই।",
      409
    );
  }

  const chosen = cryptographicShuffle(candidates)[0];
  const now = new Date().toISOString();
  const replacement: RaffleWinnerRecord = {
    id: crypto.randomUUID(),
    draw_id: draw.id,
    prize_rank: target.prize_rank,
    prize_title_bn: target.prize_title_bn,
    participant_id: chosen.participant_id,
    ticket_inventory_id: chosen.ticket_inventory_id,
    ticket_code: chosen.ticket_code,
    ticket_serial: chosen.ticket_serial,
    winner_name_bn: chosen.name,
    tracking_code: chosen.tracking_code,
    ticket_type_bn:
      chosen.channel === "OFFLINE_PREPRINTED" ||
      chosen.channel === "OFFLINE_BOOK"
        ? "ফিজিক্যাল/প্রি-প্রিন্টেড"
        : "ডিজিটাল",
    status: "ACTIVE",
    redraw_reason: "",
    drawn_by_name: actor.name_bn,
    drawn_at: now,
  };

  state.raffleWinners.push(replacement);
  syncRaffleWinnersToLuckyDrawActivity(state);

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "RAFFLE_REDRAWN",
    "raffle_winners",
    replacement.id,
    {
      voided_winner: target.winner_name_bn,
      voided_ticket_code: target.ticket_code,
      replacement_winner: replacement.winner_name_bn,
      replacement_ticket_code: replacement.ticket_code,
      reason,
    }
  );
  saveState(state);

  return {
    replacement,
    overview: getMockRaffleOverview(draw.config),
  };
}

export function resetMockRaffleSession(
  actor: AdminSessionUser,
  reason: string
): RaffleOverviewData {
  const state = loadState();
  state.raffleDraws = state.raffleDraws ?? [];
  for (const d of state.raffleDraws) {
    if (d.status === "LOCKED") {
      d.status = "CANCELLED";
    }
  }
  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "RAFFLE_SESSION_RESET",
    "raffle_draws",
    null,
    { reason }
  );
  saveState(state);
  return getMockRaffleOverview();
}

// ============================================================================
// RBAC ROLES, PERMISSIONS & USER ACCOUNT MANAGEMENT (LOCAL MOCK MODE)
// ============================================================================

function computeEffectivePermissionsForMock(
  state: MockDbState,
  user: MockUserRecord
): AdminPermission[] {
  if (user.role_code === "SUPER_ADMIN") {
    return [...ALL_PERMISSIONS];
  }
  if (user.permission_mode === "CUSTOM") {
    return sanitizePermissionList(user.permissions, user.role_code);
  }
  const tpl = state.rolePermissions?.[user.role_code];
  return tpl
    ? sanitizePermissionList(tpl.permissions, user.role_code)
    : sanitizePermissionList([...DEFAULT_ROLE_PERMISSIONS[user.role_code]], user.role_code);
}

function toPublicMockUserRecord(
  state: MockDbState,
  user: MockUserRecord
): AdminUserAccountRecord {
  return {
    id: user.id,
    auth_user_id: user.auth_user_id,
    email: user.email,
    phone: user.phone,
    full_name_bn: user.full_name_bn,
    role_code: user.role_code,
    permission_mode: user.permission_mode,
    permissions: sanitizePermissionList(user.permissions),
    effective_permissions: computeEffectivePermissionsForMock(state, user),
    is_active: user.is_active,
    must_change_password: user.must_change_password,
    last_login_at: user.last_login_at,
    created_at: user.created_at,
    updated_at: user.updated_at,
    is_env_seeded: user.is_env_seeded,
  };
}

export function authenticateMockCredentials(
  identifier: string,
  password: string
): AdminSessionUser | null {
  const state = loadState();
  const trimmed = identifier.trim();
  const normalizedEmail = trimmed.toLowerCase();
  const normalizedPhone = normalizeBdPhone(trimmed);
  const phoneLookup = isValidBdPhone(normalizedPhone) ? normalizedPhone : null;

  const user = (state.users || []).find((u) => {
    if (!u.is_active) return false;
    const emailMatch = u.email && u.email.toLowerCase() === normalizedEmail;
    const phoneMatch = phoneLookup && u.phone && u.phone === phoneLookup;
    return Boolean(emailMatch || phoneMatch);
  });

  if (!user || !verifyMockPassword(password, user.password_hash)) {
    return null;
  }

  user.last_login_at = new Date().toISOString();
  saveState(state);

  return {
    id: user.id,
    email: user.email || user.phone || "",
    phone: user.phone,
    name_bn: user.full_name_bn,
    role: user.role_code,
    permission_mode: user.permission_mode,
    permissions: computeEffectivePermissionsForMock(state, user),
  };
}

export function resolveMockSessionUserById(
  userId: string
): AdminSessionUser | null {
  const state = loadState();
  const user = (state.users || []).find((u) => u.id === userId);
  if (!user || !user.is_active) return null;

  return {
    id: user.id,
    email: user.email || user.phone || "",
    phone: user.phone,
    name_bn: user.full_name_bn,
    role: user.role_code,
    permission_mode: user.permission_mode,
    permissions: computeEffectivePermissionsForMock(state, user),
  };
}

export function changeMockOwnPassword(
  actor: AdminSessionUser,
  currentPassword: string,
  newPassword: string
): void {
  const state = loadState();
  const user = (state.users || []).find((u) => u.id === actor.id);
  if (!user || !user.is_active) {
    throw new MockStoreError("USER_NOT_FOUND", "অ্যাকাউন্ট পাওয়া যায়নি।", 404);
  }
  if (!verifyMockPassword(currentPassword, user.password_hash)) {
    throw new MockStoreError(
      "INVALID_CURRENT_PASSWORD",
      "বর্তমান পাসওয়ার্ড সঠিক নয়।",
      400
    );
  }

  user.password_hash = hashMockPassword(newPassword);
  user.must_change_password = false;
  user.updated_at = new Date().toISOString();

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "USER_OWN_PASSWORD_CHANGED",
    "users",
    user.id,
    { email: user.email, phone: user.phone }
  );
  saveState(state);
}

export function getMockRbacOverview(): {
  roles: RolePermissionTemplateRecord[];
  users: AdminUserAccountRecord[];
} {
  const state = loadState();
  const order: UserRole[] = [
    "SUPER_ADMIN",
    "HISHAB",
    "TICKET_ASSISTANT",
    "COMMITTEE",
    "VOLUNTEER",
  ];
  const roles: RolePermissionTemplateRecord[] = order.map((code) => {
    const rec = state.rolePermissions![code];
    return {
      role_code: code,
      label_bn: ROLE_META[code].label_bn,
      description_bn: ROLE_META[code].description_bn,
      permissions:
        code === "SUPER_ADMIN"
          ? [...ALL_PERMISSIONS]
          : sanitizePermissionList(rec.permissions, code),
      updated_by_name: rec.updated_by_name,
      updated_at: rec.updated_at,
    };
  });

  const users = (state.users || []).map((u) => toPublicMockUserRecord(state, u));
  return { roles, users };
}

export function updateMockRolePermissions(
  actor: AdminSessionUser,
  roleCode: Exclude<UserRole, "SUPER_ADMIN">,
  permissions: string[]
): RolePermissionTemplateRecord {
  if (roleCode === "HISHAB" && findForbiddenHishabPermissions(permissions).length > 0) {
    throw new MockStoreError(
      "HISHAB_FORBIDDEN_PERMISSIONS",
      "হিসাব (Hishab) রোলে টিকিট বাতিল, পুনঃসক্রিয়করণ, ইনভেন্টরি পরিবর্তন বা ইউজার-রোল ব্যবস্থাপনার অনুমতি দেওয়া যাবে না।",
      403
    );
  }

  const state = loadState();
  const now = new Date().toISOString();
  const sanitized = sanitizePermissionList(permissions, roleCode);
  const previous = state.rolePermissions?.[roleCode]?.permissions ?? [];

  state.rolePermissions![roleCode] = {
    role_code: roleCode,
    permissions: sanitized,
    updated_by_name: actor.name_bn,
    updated_at: now,
  };

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "ROLE_PERMISSIONS_UPDATED",
    "role_permissions",
    roleCode,
    {
      role_code: roleCode,
      previous_permissions: previous,
      new_permissions: sanitized,
    }
  );
  saveState(state);

  return {
    role_code: roleCode,
    label_bn: ROLE_META[roleCode].label_bn,
    description_bn: ROLE_META[roleCode].description_bn,
    permissions: sanitized,
    updated_by_name: actor.name_bn,
    updated_at: now,
  };
}

export function createMockRbacUser(
  actor: AdminSessionUser,
  input: {
    full_name_bn: string;
    email?: string;
    phone?: string;
    password: string;
    role_code: UserRole;
    permission_mode: PermissionMode;
    permissions: string[];
    is_active: boolean;
  }
): AdminUserAccountRecord {
  const state = loadState();
  const cleanEmail = input.email ? input.email.trim().toLowerCase() : null;
  const cleanPhone = input.phone ? normalizeBdPhone(input.phone) : null;

  if (
    cleanEmail &&
    (state.users || []).some(
      (u) => u.email && u.email.toLowerCase() === cleanEmail
    )
  ) {
    throw new MockStoreError(
      "DUPLICATE_EMAIL",
      `"${cleanEmail}" ইমেইল দিয়ে ইতিমধ্যেই একটি অ্যাকাউন্ট আছে।`,
      409
    );
  }
  if (
    cleanPhone &&
    (state.users || []).some((u) => u.phone && u.phone === cleanPhone)
  ) {
    throw new MockStoreError(
      "DUPLICATE_PHONE",
      `"${cleanPhone}" মোবাইল নম্বর দিয়ে ইতিমধ্যেই একটি অ্যাকাউন্ট আছে।`,
      409
    );
  }

  const now = new Date().toISOString();
  const mode: PermissionMode =
    input.role_code === "SUPER_ADMIN" ? "ROLE_DEFAULT" : input.permission_mode;
  if (
    input.role_code === "HISHAB" &&
    mode === "CUSTOM" &&
    findForbiddenHishabPermissions(input.permissions).length > 0
  ) {
    throw new MockStoreError(
      "HISHAB_FORBIDDEN_PERMISSIONS",
      "হিসাব (Hishab) অ্যাকাউন্টে টিকিট বাতিল, পুনঃসক্রিয়করণ, ইনভেন্টরি পরিবর্তন বা ইউজার-রোল ব্যবস্থাপনার অনুমতি দেওয়া যাবে না।",
      403
    );
  }
  const perms =
    mode === "CUSTOM"
      ? sanitizePermissionList(input.permissions, input.role_code)
      : [...(state.rolePermissions?.[input.role_code]?.permissions || [])];

  const user: MockUserRecord = {
    id: crypto.randomUUID(),
    auth_user_id: null,
    email: cleanEmail,
    phone: cleanPhone,
    full_name_bn: input.full_name_bn.trim(),
    password_hash: hashMockPassword(input.password),
    role_code: input.role_code,
    permission_mode: mode,
    permissions: perms,
    is_active: input.is_active,
    must_change_password: false,
    last_login_at: null,
    created_at: now,
    updated_at: now,
  };

  state.users = state.users || [];
  state.users.push(user);

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "RBAC_USER_CREATED",
    "users",
    user.id,
    {
      full_name_bn: user.full_name_bn,
      email: user.email,
      phone: user.phone,
      role_code: user.role_code,
      permission_mode: user.permission_mode,
      permissions: user.permissions,
    }
  );
  saveState(state);

  return toPublicMockUserRecord(state, user);
}

export function updateMockRbacUser(
  actor: AdminSessionUser,
  userId: string,
  input: {
    full_name_bn?: string;
    email?: string;
    phone?: string;
    role_code?: UserRole;
    permission_mode?: PermissionMode;
    permissions?: string[];
    is_active?: boolean;
    new_password?: string;
  }
): AdminUserAccountRecord {
  const state = loadState();
  const user = (state.users || []).find((u) => u.id === userId);
  if (!user) {
    throw new MockStoreError("USER_NOT_FOUND", "ইউজার পাওয়া যায়নি।", 404);
  }

  // Self-lockout protection: Super Admin cannot demote or deactivate themselves
  if (user.id === actor.id) {
    if (input.is_active === false) {
      throw new MockStoreError(
        "SELF_DEACTIVATION_FORBIDDEN",
        "নিজের সুপার অ্যাডমিন অ্যাকাউন্ট নিষ্ক্রিয় করা যাবে না।",
        400
      );
    }
    if (input.role_code && input.role_code !== "SUPER_ADMIN") {
      throw new MockStoreError(
        "SELF_DEMOTION_FORBIDDEN",
        "নিজের সুপার অ্যাডমিন রোল পরিবর্তন করা যাবে না।",
        400
      );
    }
    if (
      (input.permission_mode && input.permission_mode !== user.permission_mode) ||
      input.permissions !== undefined
    ) {
      throw new MockStoreError(
        "SELF_PERMISSION_MODIFICATION_FORBIDDEN",
        "নিজের অ্যাকাউন্টের পারমিশন নিজে পরিবর্তন করা অনুমোদিত নয়।",
        403
      );
    }
  }

  const prevSnapshot = {
    role_code: user.role_code,
    permission_mode: user.permission_mode,
    permissions: [...user.permissions],
    is_active: user.is_active,
  };

  if (input.email !== undefined) {
    const cleanEmail = input.email ? input.email.trim().toLowerCase() : null;
    if (
      cleanEmail &&
      (state.users || []).some(
        (u) => u.id !== user.id && u.email && u.email.toLowerCase() === cleanEmail
      )
    ) {
      throw new MockStoreError(
        "DUPLICATE_EMAIL",
        `"${cleanEmail}" ইমেইল ইতিমধ্যেই ব্যবহৃত হচ্ছে।`,
        409
      );
    }
    user.email = cleanEmail;
  }

  if (input.phone !== undefined) {
    const cleanPhone = input.phone ? normalizeBdPhone(input.phone) : null;
    if (
      cleanPhone &&
      (state.users || []).some(
        (u) => u.id !== user.id && u.phone && u.phone === cleanPhone
      )
    ) {
      throw new MockStoreError(
        "DUPLICATE_PHONE",
        `"${cleanPhone}" মোবাইল নম্বর ইতিমধ্যেই ব্যবহৃত হচ্ছে।`,
        409
      );
    }
    user.phone = cleanPhone;
  }

  if (!user.email && !user.phone) {
    throw new MockStoreError(
      "LOGIN_ID_REQUIRED",
      "ইমেইল বা মোবাইল নম্বর — অন্তত একটি থাকতে হবে।",
      400
    );
  }

  const targetRole = input.role_code !== undefined ? input.role_code : user.role_code;
  const targetMode =
    targetRole === "SUPER_ADMIN"
      ? "ROLE_DEFAULT"
      : input.permission_mode !== undefined
        ? input.permission_mode
        : user.permission_mode;
  if (
    targetRole === "HISHAB" &&
    targetMode === "CUSTOM" &&
    input.permissions !== undefined &&
    findForbiddenHishabPermissions(input.permissions).length > 0
  ) {
    throw new MockStoreError(
      "HISHAB_FORBIDDEN_PERMISSIONS",
      "হিসাব (Hishab) অ্যাকাউন্টে টিকিট বাতিল, পুনঃসক্রিয়করণ, ইনভেন্টরি পরিবর্তন বা ইউজার-রোল ব্যবস্থাপনার অনুমতি দেওয়া যাবে না।",
      403
    );
  }
  if (input.full_name_bn !== undefined) {
    user.full_name_bn = input.full_name_bn.trim();
  }
  if (input.role_code !== undefined) {
    user.role_code = input.role_code;
  }
  if (input.permission_mode !== undefined) {
    user.permission_mode =
      user.role_code === "SUPER_ADMIN" ? "ROLE_DEFAULT" : input.permission_mode;
  }
  if (input.permissions !== undefined) {
    user.permissions = sanitizePermissionList(input.permissions, user.role_code);
  } else if (user.role_code === "HISHAB") {
    user.permissions = sanitizePermissionList(user.permissions, "HISHAB");
  }
  if (input.is_active !== undefined) {
    user.is_active = input.is_active;
  }
  if (input.new_password && input.new_password.trim().length >= 6) {
    user.password_hash = hashMockPassword(input.new_password);
    user.must_change_password = false;
  }

  user.updated_at = new Date().toISOString();

  appendAudit(
    state,
    { type: actor.role, id: actor.id, name: actor.name_bn },
    "RBAC_USER_UPDATED",
    "users",
    user.id,
    {
      previous: prevSnapshot,
      next: {
        role_code: user.role_code,
        permission_mode: user.permission_mode,
        permissions: user.permissions,
        is_active: user.is_active,
        password_reset: Boolean(input.new_password),
      },
    }
  );
  saveState(state);

  return toPublicMockUserRecord(state, user);
}
