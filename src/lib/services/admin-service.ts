import { NextResponse } from "next/server";
import {
  canViewDashboardFinance,
  canViewDashboardOps,
  hasFinancialAccess,
  hasPermission,
  isSuperAdmin,
} from "@/lib/auth/rbac";
import {
  addMockGalleryItem,
  addMockSponsorshipPayment,
  createMockCashAdjustment,
  createMockCashHandover,
  createMockDonation,
  createMockExpense,
  createMockOtherIncome,
  createMockPaymentMethod,
  createMockSponsorship,
  createMockTicketBook,
  decideMockCashHandover,
  decideMockExpense,
  getMockAdminDashboard,
  getMockCashLedgerData,
  getMockFinancialSettings,
  getMockLandingMedia,
  getMockPaperBookOverview,
  listMockAdminRegistrations,
  listMockAuditLogs,
  listMockDonations,
  listMockExpenseCategories,
  listMockExpenses,
  listMockOtherIncomes,
  listMockPaymentMethods,
  listMockPayments,
  listMockSponsorships,
  MockStoreError,
  recordMockAuditEvent,
  recordMockPaymentOnRegistration,
  registerMockCommitteeFamily,
  removeMockGalleryItem,
  reverseOrVoidMockPayment,
  sweepMockExpiredBookings,
  updateMockFinancialSettings,
  updateMockHeroCover,
  updateMockPaymentMethod,
  updateMockRegistrationStatus,
  upsertMockExpenseCategory,
  verifyMockDonation,
  verifyMockOtherIncome,
  verifyMockPayment,
  verifyMockSponsorshipPayment,
  voidMockDonation,
  voidMockExpense,
  voidMockOtherIncome,
  voidMockPaperSerial,
  voidMockSponsorship,
} from "@/lib/mock/store";
import { normalizeCanonicalChannel } from "@/lib/bengali";
import {
  sbAddGalleryItem,
  sbAddSponsorshipPayment,
  sbCreateCashAdjustment,
  sbCreateCashHandover,
  sbCreateDonation,
  sbCreateExpense,
  sbCreateOtherIncome,
  sbCreateSponsorship,
  sbCreateTicketBook,
  sbDecideCashHandover,
  sbDecideExpense,
  sbGetAdminDashboard,
  sbGetCashLedgerData,
  sbGetFinancialSettings,
  sbGetLandingMedia,
  sbGetPaperBookOverview,
  sbListAdminRegistrations,
  sbListAuditLogs,
  sbListDonations,
  sbListExpenseCategories,
  sbListExpenses,
  sbListOtherIncomes,
  sbListPayments,
  sbListSponsorships,
  sbRecordPaymentOnRegistration,
  sbRegisterCommitteeFamily,
  sbRemoveGalleryItem,
  sbReverseOrVoidPayment,
  sbUpdateFinancialSettings,
  sbUpdateHeroCover,
  sbUpdateRegistrationStatus,
  sbUpsertExpenseCategory,
  sbVerifyDonation,
  sbVerifyOtherIncome,
  sbVerifyPayment,
  sbVerifySponsorshipPayment,
  sbVoidDonation,
  sbVoidExpense,
  sbVoidOtherIncome,
  sbVoidPaperSerial,
  sbVoidSponsorship,
} from "@/lib/services/supabase-admin";
import {
  extractErrorMessage,
  getActiveEventIdFromSupabase,
} from "@/lib/services/supabase-helpers";
import { getPaymentMethodLabelBn } from "@/lib/bengali";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type {
  AdminSessionUser,
  ConsolidatedIncomeRecord,
  FinanceAnalyticsData,
  FinancialSettingsRecord,
} from "@/types/admin";
import type { PaymentMethod } from "@/types/picnic";

export function handleAdminApiError(err: unknown): NextResponse {
  if (err instanceof MockStoreError) {
    return NextResponse.json(
      { error: err.code, message_bn: err.message },
      { status: err.status }
    );
  }
  const msg = extractErrorMessage(err);
  if (msg.includes("DUPLICATE_TRX_ID") || msg.includes("idx_payments_unique_trx")) {
    return NextResponse.json(
      {
        error: "DUPLICATE_TRX_ID",
        message_bn: "এই ট্রানজেকশন আইডি (TrxID) ইতিপূর্বে ব্যবহৃত হয়েছে।",
      },
      { status: 409 }
    );
  }
  if (msg.includes("INVENTORY_EXHAUSTED_MANUAL_REFUND")) {
    return NextResponse.json(
      {
        error: "INVENTORY_EXHAUSTED_MANUAL_REFUND",
        message_bn:
          "রিজার্ভেশন মেয়াদ উত্তীর্ণ হয়েছে এবং ৫০০-টিকিটের কোটা পূর্ণ। অনুগ্রহ করে ম্যানুয়ালি রিফান্ড করুন।",
      },
      { status: 409 }
    );
  }
  if (msg.includes("TICKET_UNAVAILABLE")) {
    return NextResponse.json(
      {
        error: "TICKET_UNAVAILABLE",
        message_bn: "নির্বাচিত টিকিট নম্বরটি খালি নেই বা ইতিমধ্যে বরাদ্দ হয়েছে।",
      },
      { status: 409 }
    );
  }
  if (msg.includes("INVENTORY_EXHAUSTED")) {
    return NextResponse.json(
      {
        error: "INVENTORY_EXHAUSTED",
        message_bn: "দুঃখিত! নির্ধারিত ৫০০টি টিকিটের কোটা পূর্ণ হয়ে গেছে।",
      },
      { status: 409 }
    );
  }
  if (msg.includes("SELF_APPROVAL_FORBIDDEN")) {
    return NextResponse.json(
      {
        error: "SELF_APPROVAL_FORBIDDEN",
        message_bn: "নিজের তৈরি করা খরচ নিজে অনুমোদন বা বাতিল করা যাবে না।",
      },
      { status: 403 }
    );
  }
  if (msg.includes("BILL_REQUIRED")) {
    return NextResponse.json(
      {
        error: "BILL_REQUIRED",
        message_bn: "নির্ধারিত সীমার বেশি খরচে বিল/ভাউচারের ছবি আপলোড বাধ্যতামূলক।",
      },
      { status: 400 }
    );
  }
  console.error("Admin API error:", err);
  return NextResponse.json(
    {
      error: "INTERNAL_ERROR",
      message_bn: "সার্ভারে একটি ত্রুটি হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।",
    },
    { status: 500 }
  );
}

export async function getAdminDashboardSummary(user: AdminSessionUser) {
  const canFinance = canViewDashboardFinance(user);
  const canOps = canViewDashboardOps(user);
  const supabase = getSupabaseServerClient();
  if (!supabase) return getMockAdminDashboard(canFinance, canOps);
  return sbGetAdminDashboard(supabase, canFinance, canOps);
}

export async function listAdminRegistrations(
  user: AdminSessionUser,
  filters: {
    query?: string;
    channel?: string;
    status?: string;
    paymentStatus?: string;
    buildingId?: string;
    photoStatus?: string;
  }
) {
  const includeFinance = hasFinancialAccess(user);
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return listMockAdminRegistrations({ ...filters, includeFinance });
  }
  return sbListAdminRegistrations(supabase, { ...filters, includeFinance });
}

export async function registerCommitteeFamily(
  actor: AdminSessionUser,
  input: Parameters<typeof registerMockCommitteeFamily>[1]
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return registerMockCommitteeFamily(actor, input);
  return sbRegisterCommitteeFamily(supabase, actor, input);
}

export async function updateRegistrationStatus(
  actor: AdminSessionUser,
  registrationId: string,
  status: Parameters<typeof updateMockRegistrationStatus>[2],
  reason: string
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return updateMockRegistrationStatus(actor, registrationId, status, reason);
  }
  return sbUpdateRegistrationStatus(supabase, actor, registrationId, status, reason);
}

export async function recordPaymentOnRegistration(
  actor: AdminSessionUser,
  input: Parameters<typeof recordMockPaymentOnRegistration>[1]
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return recordMockPaymentOnRegistration(actor, input);
  return sbRecordPaymentOnRegistration(supabase, actor, input);
}

export async function listPayments(filters?: {
  status?: string;
  method?: string;
  q?: string;
  from?: string;
  to?: string;
}) {
  const supabase = getSupabaseServerClient();
  const rows = !supabase
    ? listMockPayments(filters?.status || "ALL")
    : await sbListPayments(supabase, filters?.status || "ALL");

  const method = filters?.method && filters.method !== "ALL" ? filters.method : null;
  const q = filters?.q?.trim().toLowerCase() || "";
  const from = filters?.from?.trim() || "";
  const to = filters?.to?.trim() || "";

  return rows.filter((p) => {
    if (method && p.method !== method) return false;
    const payDate = p.payment_date || p.created_at.slice(0, 10);
    if (from && payDate < from) return false;
    if (to && payDate > to) return false;
    if (q) {
      const matchCode = p.tracking_code.toLowerCase().includes(q);
      const matchReceipt = (p.receipt_no || "").toLowerCase().includes(q);
      const matchTrx = (p.trx_id || "").toLowerCase().includes(q);
      const matchPhone =
        (p.sender_phone || "").includes(q) || (p.primary_phone || "").includes(q);
      const matchName =
        p.primary_name.toLowerCase().includes(q) ||
        (p.linked_tickets || []).some(
          (t) =>
            t.participant_name.toLowerCase().includes(q) ||
            (t.ticket_code || "").toLowerCase().includes(q) ||
            String(t.ticket_serial).padStart(3, "0").includes(q)
        );
      if (!matchCode && !matchReceipt && !matchTrx && !matchPhone && !matchName) {
        return false;
      }
    }
    return true;
  });
}

export async function verifyPayment(
  actor: AdminSessionUser,
  paymentId: string,
  decision: "VERIFIED" | "REJECTED",
  reason: string,
  checklist?: Parameters<typeof verifyMockPayment>[4]
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return verifyMockPayment(actor, paymentId, decision, reason, checklist);
  }
  return sbVerifyPayment(supabase, actor, paymentId, decision, reason, checklist);
}

export async function reverseOrVoidPayment(
  actor: AdminSessionUser,
  paymentId: string,
  actionType: "VOID" | "REFUNDED",
  reason: string
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return reverseOrVoidMockPayment(actor, paymentId, actionType, reason);
  }
  return sbReverseOrVoidPayment(supabase, actor, paymentId, actionType, reason);
}

export function canViewAllCashLedgers(user: AdminSessionUser): boolean {
  return (
    isSuperAdmin(user) ||
    hasPermission(user, "CASH_HANDOVER") ||
    hasPermission(user, "FINANCE_DASHBOARD") ||
    hasPermission(user, "PAYMENT_VERIFY") ||
    hasPermission(user, "REPORTS")
  );
}

export async function getCashLedgerData(user?: AdminSessionUser) {
  const scopeCollectorId =
    user && !canViewAllCashLedgers(user) ? user.id : undefined;
  const supabase = getSupabaseServerClient();
  if (!supabase) return getMockCashLedgerData(scopeCollectorId);
  return sbGetCashLedgerData(supabase, scopeCollectorId);
}

export async function createCashAdjustment(
  actor: AdminSessionUser,
  input: Parameters<typeof createMockCashAdjustment>[1]
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return createMockCashAdjustment(actor, input);
  return sbCreateCashAdjustment(supabase, actor, input);
}

export async function createCashHandover(
  actor: AdminSessionUser,
  input: Parameters<typeof createMockCashHandover>[1]
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return createMockCashHandover(actor, input);
  return sbCreateCashHandover(supabase, actor, input);
}

export async function decideCashHandover(
  actor: AdminSessionUser,
  handoverId: string,
  decision: "CONFIRMED" | "REJECTED",
  notes?: string
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return decideMockCashHandover(actor, handoverId, decision, notes);
  return sbDecideCashHandover(supabase, actor, handoverId, decision, notes);
}

export async function listDonations() {
  const supabase = getSupabaseServerClient();
  if (!supabase) return listMockDonations();
  return sbListDonations(supabase);
}

export async function createDonation(
  actor: AdminSessionUser,
  input: Parameters<typeof createMockDonation>[1]
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return createMockDonation(actor, input);
  return sbCreateDonation(supabase, actor, input);
}

export async function voidDonation(
  actor: AdminSessionUser,
  id: string,
  reason: string
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return voidMockDonation(actor, id, reason);
  return sbVoidDonation(supabase, actor, id, reason);
}

export async function verifyDonation(
  actor: AdminSessionUser,
  id: string,
  decision: "VERIFIED" | "REJECTED",
  reason = ""
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return verifyMockDonation(actor, id, decision, reason);
  return sbVerifyDonation(supabase, actor, id, decision, reason);
}

export async function listSponsorships() {
  const supabase = getSupabaseServerClient();
  if (!supabase) return listMockSponsorships();
  return sbListSponsorships(supabase);
}

export async function createSponsorship(
  actor: AdminSessionUser,
  input: Parameters<typeof createMockSponsorship>[1]
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return createMockSponsorship(actor, input);
  return sbCreateSponsorship(supabase, actor, input);
}

export async function addSponsorshipPayment(
  actor: AdminSessionUser,
  sponsorshipId: string,
  input: Parameters<typeof addMockSponsorshipPayment>[2]
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return addMockSponsorshipPayment(actor, sponsorshipId, input);
  return sbAddSponsorshipPayment(supabase, actor, sponsorshipId, input);
}

export async function verifySponsorshipPayment(
  actor: AdminSessionUser,
  paymentId: string,
  decision: "VERIFIED" | "REJECTED",
  reason = ""
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return verifyMockSponsorshipPayment(actor, paymentId, decision, reason);
  return sbVerifySponsorshipPayment(supabase, actor, paymentId, decision, reason);
}

export async function voidSponsorship(
  actor: AdminSessionUser,
  id: string,
  reason: string
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return voidMockSponsorship(actor, id, reason);
  return sbVoidSponsorship(supabase, actor, id, reason);
}

export async function listExpenseCategories() {
  const supabase = getSupabaseServerClient();
  if (!supabase) return listMockExpenseCategories();
  return sbListExpenseCategories(supabase);
}

export async function upsertExpenseCategory(
  actor: AdminSessionUser,
  input: Parameters<typeof upsertMockExpenseCategory>[1]
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return upsertMockExpenseCategory(actor, input);
  return sbUpsertExpenseCategory(supabase, actor, input);
}

export async function listExpenses() {
  const supabase = getSupabaseServerClient();
  if (!supabase) return listMockExpenses();
  return sbListExpenses(supabase);
}

export async function createExpense(
  actor: AdminSessionUser,
  input: Parameters<typeof createMockExpense>[1]
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return createMockExpense(actor, input);
  return sbCreateExpense(supabase, actor, input);
}

export async function decideExpense(
  actor: AdminSessionUser,
  id: string,
  decision: "APPROVED" | "REJECTED" | "PAID",
  reason = ""
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return decideMockExpense(actor, id, decision, reason);
  return sbDecideExpense(supabase, actor, id, decision, reason);
}

export async function voidExpense(
  actor: AdminSessionUser,
  id: string,
  reason: string
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return voidMockExpense(actor, id, reason);
  return sbVoidExpense(supabase, actor, id, reason);
}

export async function listOtherIncomes() {
  const supabase = getSupabaseServerClient();
  if (!supabase) return listMockOtherIncomes();
  return sbListOtherIncomes(supabase);
}

export async function createOtherIncome(
  actor: AdminSessionUser,
  input: Parameters<typeof createMockOtherIncome>[1]
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return createMockOtherIncome(actor, input);
  return sbCreateOtherIncome(supabase, actor, input);
}

export async function verifyOtherIncome(
  actor: AdminSessionUser,
  id: string,
  decision: "VERIFIED" | "REJECTED",
  reason?: string
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return verifyMockOtherIncome(actor, id, decision, reason);
  return sbVerifyOtherIncome(supabase, actor, id, decision, reason);
}

export async function voidOtherIncome(
  actor: AdminSessionUser,
  id: string,
  reason: string
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return voidMockOtherIncome(actor, id, reason);
  return sbVoidOtherIncome(supabase, actor, id, reason);
}

export async function getConsolidatedIncomes(): Promise<{
  items: ConsolidatedIncomeRecord[];
  summary: {
    ticket_sales: number;
    donations: number;
    sponsorships: number;
    other_income: number;
    total_gross_income: number;
  };
}> {
  const [payments, donations, sponsorships, otherIncomes] = await Promise.all([
    listPayments({ status: "VERIFIED" }),
    listDonations(),
    listSponsorships(),
    listOtherIncomes(),
  ]);

  const items: ConsolidatedIncomeRecord[] = [];
  let ticketSales = 0;
  let donationsTotal = 0;
  let sponsorshipsTotal = 0;
  let otherIncomeTotal = 0;

  for (const p of payments) {
    if (p.status !== "VERIFIED") continue;
    const amt = Number(p.amount || 0);
    ticketSales += amt;
    items.push({
      id: `ticket-${p.id}`,
      income_source: "TICKET_SALE",
      source_label_bn: "টিকিট বিক্রয়",
      source_reference_id: p.registration_id || p.id,
      receipt_or_code: p.receipt_no || p.tracking_code,
      title_or_party_bn: `${p.primary_name} (${p.tracking_code})`,
      amount: amt,
      method: p.method,
      trx_reference: p.trx_id || "",
      received_date: (p.verified_at || p.created_at).slice(0, 10),
      verification_status: "VERIFIED",
      created_by: p.collected_by_name || p.primary_name || "অনলাইন/বুট",
      verified_by: p.verified_by_name || "-",
    });
  }

  for (const d of donations) {
    if (d.status !== "ACTIVE" || (d.verification_status ?? "VERIFIED") !== "VERIFIED") continue;
    const amt = Number(d.amount || 0);
    const isSponsor = d.category === "SPONSORSHIP";
    if (isSponsor) sponsorshipsTotal += amt;
    else donationsTotal += amt;
    items.push({
      id: `don-${d.id}`,
      income_source: isSponsor ? "SPONSORSHIP" : "DONATION",
      source_label_bn: isSponsor ? "স্পন্সরশিপ (পূর্বতন)" : "অনুদান",
      source_reference_id: d.id,
      receipt_or_code: d.receipt_no || d.reference || d.id.slice(0, 8),
      title_or_party_bn: d.donor_name,
      amount: amt,
      method: d.method,
      trx_reference: d.reference || "",
      received_date: d.donation_date || d.created_at.slice(0, 10),
      verification_status: "VERIFIED",
      created_by: d.recorded_by_name || "-",
      verified_by: d.verified_by_name || d.recorded_by_name || "-",
    });
  }

  for (const sp of sponsorships) {
    if (sp.status !== "ACTIVE") continue;
    for (const p of sp.payments || []) {
      if (p.verification_status !== "VERIFIED") continue;
      const amt = Number(p.amount || 0);
      sponsorshipsTotal += amt;
      items.push({
        id: `sppay-${p.id}`,
        income_source: "SPONSORSHIP",
        source_label_bn: "স্পন্সরশিপ",
        source_reference_id: sp.id,
        receipt_or_code: p.receipt_no || sp.sponsorship_code || sp.id.slice(0, 8),
        title_or_party_bn: `${sp.sponsor_name} (${sp.sponsorship_category})`,
        amount: amt,
        method: p.method,
        trx_reference: p.trx_reference || "",
        received_date: p.payment_date || p.created_at.slice(0, 10),
        verification_status: "VERIFIED",
        created_by: p.received_by_name || sp.recorded_by_name || "-",
        verified_by: p.verified_by_name || p.received_by_name || "-",
      });
    }
  }

  for (const o of otherIncomes) {
    if (o.status !== "ACTIVE" || o.verification_status !== "VERIFIED") continue;
    const amt = Number(o.amount || 0);
    otherIncomeTotal += amt;
    items.push({
      id: `inc-${o.id}`,
      income_source: "OTHER",
      source_label_bn: "অন্যান্য আয়",
      source_reference_id: o.id,
      receipt_or_code: o.income_code || o.id.slice(0, 8),
      title_or_party_bn: o.title_bn,
      amount: amt,
      method: o.method,
      trx_reference: o.trx_reference || "",
      received_date: o.received_date || o.created_at.slice(0, 10),
      verification_status: "VERIFIED",
      created_by: o.created_by_name || "-",
      verified_by: o.verified_by_name || o.created_by_name || "-",
    });
  }

  items.sort((a, b) => b.received_date.localeCompare(a.received_date));

  return {
    items,
    summary: {
      ticket_sales: ticketSales,
      donations: donationsTotal,
      sponsorships: sponsorshipsTotal,
      other_income: otherIncomeTotal,
      total_gross_income: ticketSales + donationsTotal + sponsorshipsTotal + otherIncomeTotal,
    },
  };
}

export async function getFinancialSettings(): Promise<FinancialSettingsRecord> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return getMockFinancialSettings();
  return sbGetFinancialSettings(supabase);
}

export async function updateFinancialSettings(
  actor: AdminSessionUser,
  patch: Partial<FinancialSettingsRecord>
): Promise<FinancialSettingsRecord> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return updateMockFinancialSettings(actor, patch);
  return sbUpdateFinancialSettings(supabase, actor, patch);
}

export async function listAuditLogs(limit = 100) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return listMockAuditLogs(limit);
  return sbListAuditLogs(supabase, limit);
}

export async function getPaperBookOverview() {
  const supabase = getSupabaseServerClient();
  if (!supabase) return getMockPaperBookOverview();
  return sbGetPaperBookOverview(supabase);
}

export async function createTicketBook(
  actor: AdminSessionUser,
  input: Parameters<typeof createMockTicketBook>[1]
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return createMockTicketBook(actor, input);
  return sbCreateTicketBook(supabase, actor, input);
}

export async function voidPaperSerial(
  actor: AdminSessionUser,
  serialNumber: number,
  reason: string
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return voidMockPaperSerial(actor, serialNumber, reason);
  await sbVoidPaperSerial(supabase, actor, serialNumber, reason);
  return { ok: true };
}

export async function getLandingMedia() {
  const supabase = getSupabaseServerClient();
  if (!supabase) return getMockLandingMedia();
  return sbGetLandingMedia(supabase);
}

export async function updateHeroCover(
  actor: AdminSessionUser,
  heroCoverUrl: string | null
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return updateMockHeroCover(actor, heroCoverUrl);
  return sbUpdateHeroCover(supabase, actor, heroCoverUrl);
}

export async function addGalleryItem(
  actor: AdminSessionUser,
  item: { image_url: string; title_bn: string; caption_bn: string }
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return addMockGalleryItem(actor, item);
  return sbAddGalleryItem(supabase, actor, item);
}

export async function removeGalleryItem(
  actor: AdminSessionUser,
  itemId: string
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return removeMockGalleryItem(actor, itemId);
  return sbRemoveGalleryItem(supabase, actor, itemId);
}

const CHANNEL_LABEL_BN: Record<string, string> = {
  ONLINE: "অনলাইন (Online)",
  COMMITTEE_BOOTH: "কমিটি বুথ (Booth)",
  PAPERBOOK: "পেপার বুক (Paperbook)",
  ONLINE_SELF: "অনলাইন (Online)",
  BOOTH_DIGITAL: "কমিটি বুথ (Booth)",
  WALK_IN: "কমিটি বুথ (Booth)",
  OFFLINE_PREPRINTED: "পেপার বুক (Paperbook)",
  OFFLINE_BOOK: "পেপার বুক (Paperbook)",
};

export async function getFinanceAnalytics(
  user: AdminSessionUser,
  rawFilters: {
    from?: string;
    to?: string;
    method?: string;
    category?: string;
  }
): Promise<FinanceAnalyticsData> {
  const from = (rawFilters.from || "").trim();
  const to = (rawFilters.to || "").trim();
  const method = (rawFilters.method || "ALL").trim() || "ALL";
  const categoryRaw = (rawFilters.category || "ALL").trim() || "ALL";
  const category =
    categoryRaw === "OTHER_INCOME" ? "OTHER" : categoryRaw;

  const inRange = (dateStr: string) => {
    const d = (dateStr || "").slice(0, 10);
    if (!d) return true;
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  };

  const [
    dashboard,
    consolidated,
    expenses,
    expenseCategories,
    sponsorships,
    regs,
    cashLedger,
    payments,
  ] = await Promise.all([
    getAdminDashboardSummary(user),
    getConsolidatedIncomes(),
    listExpenses(),
    listExpenseCategories(),
    listSponsorships(),
    listAdminRegistrations(user, {}),
    getCashLedgerData(user),
    listPayments({ status: "PENDING_VERIFICATION" }),
  ]);

  // Filtered income items
  const filteredIncomeItems = consolidated.items.filter((it) => {
    if (!inRange(it.received_date)) return false;
    if (method !== "ALL" && it.method !== method) return false;
    if (category !== "ALL") {
      if (category === "EXPENSE") return false;
      if (it.income_source !== category) return false;
    }
    return true;
  });

  // Filtered expenses
  const activeExpenses = expenses.filter(
    (e) =>
      e.status === "ACTIVE" &&
      inRange(e.expense_date || e.created_at) &&
      (method === "ALL" || (e.payment_method || "CASH") === method) &&
      (category === "ALL" || category === "EXPENSE")
  );
  const approvedExpenses = activeExpenses.filter(
    (e) =>
      e.approval_status === "APPROVED" ||
      e.approval_status === "PAID" ||
      !e.approval_status
  );
  const pendingExpenses = activeExpenses.filter(
    (e) => e.approval_status === "PENDING"
  );

  // Payment method distribution from verified income
  const methodMap = new Map<string, { amount: number; count: number }>();
  let bkashCollected = 0;
  let nagadCollected = 0;
  let cashCollected = 0;
  let bankOtherCollected = 0;

  let filteredTicketCollected = 0;
  let filteredDonations = 0;
  let filteredSponsorshipReceived = 0;
  let filteredOtherIncome = 0;

  for (const it of filteredIncomeItems) {
    const amt = Number(it.amount || 0);
    if (it.method === "BKASH" || it.method === "BKASH_PRA") bkashCollected += amt;
    else if (it.method === "NAGAD") nagadCollected += amt;
    else if (it.method === "CASH") cashCollected += amt;
    else bankOtherCollected += amt;

    const cur = methodMap.get(it.method) || { amount: 0, count: 0 };
    cur.amount += amt;
    cur.count += 1;
    methodMap.set(it.method, cur);

    if (it.income_source === "TICKET_SALE") filteredTicketCollected += amt;
    else if (it.income_source === "DONATION") filteredDonations += amt;
    else if (it.income_source === "SPONSORSHIP") filteredSponsorshipReceived += amt;
    else filteredOtherIncome += amt;
  }

  const totalGrossIncome =
    filteredTicketCollected +
    filteredDonations +
    filteredSponsorshipReceived +
    filteredOtherIncome;
  const totalApprovedExpenses = approvedExpenses.reduce(
    (s, e) => s + Number(e.amount || 0),
    0
  );
  const totalPendingExpensesAmt = pendingExpenses.reduce(
    (s, e) => s + Number(e.amount || 0),
    0
  );

  const methodDistribution = Array.from(methodMap.entries())
    .map(([m, v]) => ({
      method: m,
      label_bn: getPaymentMethodLabelBn(m as PaymentMethod),
      amount: v.amount,
      count: v.count,
      percent:
        totalGrossIncome > 0
          ? Math.round((v.amount / totalGrossIncome) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  // Category-wise Expense Distribution
  const catNameMap = new Map(expenseCategories.map((c) => [c.code, c.name_bn]));
  const expCatMap = new Map<string, { amount: number; count: number; label: string }>();
  for (const ex of approvedExpenses) {
    const code = ex.category || "MISC";
    const cur = expCatMap.get(code) || {
      amount: 0,
      count: 0,
      label: ex.category_name_bn || catNameMap.get(code) || code,
    };
    cur.amount += Number(ex.amount || 0);
    cur.count += 1;
    expCatMap.set(code, cur);
  }
  const expenseByCategory = Array.from(expCatMap.entries())
    .map(([code, v]) => ({
      category: code,
      label_bn: v.label,
      amount: v.amount,
      count: v.count,
      percent:
        totalApprovedExpenses > 0
          ? Math.round((v.amount / totalApprovedExpenses) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  // Daily Income vs Expense Trend
  const dailyMap = new Map<string, { income: number; expense: number }>();
  for (const it of filteredIncomeItems) {
    const d = (it.received_date || "").slice(0, 10);
    if (!d) continue;
    const cur = dailyMap.get(d) || { income: 0, expense: 0 };
    cur.income += Number(it.amount || 0);
    dailyMap.set(d, cur);
  }
  for (const ex of approvedExpenses) {
    const d = (ex.expense_date || ex.created_at || "").slice(0, 10);
    if (!d) continue;
    const cur = dailyMap.get(d) || { income: 0, expense: 0 };
    cur.expense += Number(ex.amount || 0);
    dailyMap.set(d, cur);
  }
  const dailyTrend = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({ date, income: v.income, expense: v.expense }));

  // Channel-wise Ticket Sales Breakdown
  const activeRegs = regs.filter(
    (r) =>
      r.registration_status !== "REJECTED" &&
      r.registration_status !== "VOID" &&
      inRange(r.created_at)
  );
  const chanMap = new Map<
    string,
    {
      ticket_count: number;
      family_count: number;
      expected_amount: number;
      collected_amount: number;
      due_amount: number;
    }
  >();
  for (const r of activeRegs) {
    const ch = normalizeCanonicalChannel(r.channel);
    const cur = chanMap.get(ch) || {
      ticket_count: 0,
      family_count: 0,
      expected_amount: 0,
      collected_amount: 0,
      due_amount: 0,
    };
    cur.family_count += 1;
    cur.ticket_count += r.participants.length;
    cur.expected_amount += Number(r.total_amount || 0);
    cur.collected_amount += Number(r.paid_amount || 0);
    cur.due_amount += Number(r.due_amount || 0);
    chanMap.set(ch, cur);
  }
  const channelRevenue = Array.from(chanMap.entries()).map(([ch, v]) => ({
    channel: ch,
    label_bn: CHANNEL_LABEL_BN[ch] || ch,
    ...v,
  }));

  // Sponsorship commitments (date filtered)
  const activeSpon = sponsorships.filter(
    (sp) => sp.status === "ACTIVE" && inRange(sp.sponsorship_date)
  );
  const totalSponCommitted = activeSpon.reduce(
    (s, sp) => s + Number(sp.committed_amount || 0),
    0
  );
  const totalSponOutstanding = activeSpon.reduce(
    (s, sp) => s + Number(sp.outstanding_amount || 0),
    0
  );

  // Digital MFS / Bank estimated balance
  const digitalExpenses = approvedExpenses
    .filter((e) => (e.payment_method || "CASH") !== "CASH")
    .reduce((s, e) => s + Number(e.amount || 0), 0);
  const mfsBankBalance =
    bkashCollected + nagadCollected + bankOtherCollected - digitalExpenses;

  const fin = dashboard.financial_summary;
  const collectorSummary = cashLedger.collectorBalances.map((b) => ({
    collector_user_id: b.collector_user_id,
    collector_name_bn: b.collector_name_bn,
    total_collected: b.total_collected,
    handed_over: b.total_handed_over_confirmed,
    pending_handover: b.pending_handover,
    cash_in_hand: b.cash_in_hand,
  }));
  const totalCashInHand = collectorSummary.reduce(
    (s, b) => s + b.cash_in_hand,
    0
  );
  const totalCashAwaitingHandover = collectorSummary.reduce(
    (s, b) => s + b.pending_handover,
    0
  );

  const pendingPays = payments.filter((p) =>
    inRange(p.payment_date || p.created_at)
  );

  return {
    filters: { from, to, method, category },
    kpis: {
      total_booked_amount: fin?.total_booked_amount ?? fin?.total_ticket_expected ?? 0,
      total_ticket_expected: fin?.total_ticket_expected || 0,
      total_ticket_collected: filteredTicketCollected,
      total_ticket_due: fin?.total_ticket_due || 0,
      expired_booking_amount: fin?.total_expired_amount || 0,
      bkash_collected: bkashCollected,
      nagad_collected: nagadCollected,
      cash_collected: cashCollected,
      bank_other_collected: bankOtherCollected,
      total_donations: filteredDonations,
      total_sponsorship_committed: totalSponCommitted,
      total_sponsorship_received: filteredSponsorshipReceived,
      total_sponsorship_outstanding: totalSponOutstanding,
      total_other_income: filteredOtherIncome,
      total_gross_income: totalGrossIncome,
      total_approved_expenses: totalApprovedExpenses,
      total_pending_expenses_amount: totalPendingExpensesAmt,
      total_pending_expenses_count: pendingExpenses.length,
      pending_payments_amount: pendingPays.reduce(
        (s, p) => s + Number(p.amount || 0),
        0
      ),
      pending_payments_count: pendingPays.length,
      overdue_verification_count: fin?.overdue_verification_count || 0,
      cash_in_hand: totalCashInHand,
      cash_awaiting_handover: totalCashAwaitingHandover,
      mfs_bank_balance: mfsBankBalance,
      net_surplus: totalGrossIncome - totalApprovedExpenses,
    },
    daily_trend: dailyTrend,
    method_distribution: methodDistribution,
    expense_by_category: expenseByCategory,
    channel_revenue: channelRevenue,
    collector_summary: collectorSummary,
  };
}

export async function recordSystemAuditEvent(
  actor: { type: string; id: string | null; name: string | null },
  action: string,
  entityType: string,
  entityId: string | null,
  details: Record<string, unknown>
): Promise<void> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    recordMockAuditEvent(actor, action, entityType, entityId, details);
    return;
  }
  const eventId = await getActiveEventIdFromSupabase(supabase);
  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.type,
    actor_id: actor.id,
    action,
    entity_type: entityType,
    entity_id: entityId,
    details: { ...details, actor_name: actor.name || actor.type },
  });
}

export async function sweepExpiredBookings(): Promise<{
  released_count: number;
  expired_registration_ids: string[];
}> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return sweepMockExpiredBookings();
  }
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const { data, error } = await supabase.rpc(
    "sweep_expired_ticket_reservations",
    { p_event_id: eventId }
  );
  if (error) throw error;
  return {
    released_count: Number(data || 0),
    expired_registration_ids: [],
  };
}

export async function listPaymentMethods(includeInactive = false) {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return listMockPaymentMethods(includeInactive);
  }
  const eventId = await getActiveEventIdFromSupabase(supabase);
  let q = supabase
    .from("payment_methods")
    .select("*")
    .eq("event_id", eventId)
    .order("display_order", { ascending: true });
  if (!includeInactive) {
    q = q.eq("is_active", true);
  }
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}

export async function createPaymentMethod(
  actor: AdminSessionUser,
  input: Parameters<typeof createMockPaymentMethod>[1]
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return createMockPaymentMethod(actor, input);
  }
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const { data, error } = await supabase
    .from("payment_methods")
    .insert({
      event_id: eventId,
      code: input.code.trim().toUpperCase(),
      name_bn: input.name_bn.trim(),
      payment_type: input.payment_type,
      provider_name: input.provider_name.trim(),
      receiving_account_number: input.receiving_account_number.trim(),
      account_holder_name: input.account_holder_name.trim(),
      account_type: input.account_type.trim(),
      instructions_bn: input.instructions_bn.trim(),
      is_active: input.is_active,
      display_order: input.display_order,
      created_by_name: actor.name_bn,
      updated_by_name: actor.name_bn,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function updatePaymentMethod(
  actor: AdminSessionUser,
  input: Parameters<typeof updateMockPaymentMethod>[1]
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return updateMockPaymentMethod(actor, input);
  }
  const patch: Record<string, unknown> = {
    updated_by_name: actor.name_bn,
    updated_at: new Date().toISOString(),
  };
  if (input.name_bn !== undefined) patch.name_bn = input.name_bn.trim();
  if (input.payment_type !== undefined) patch.payment_type = input.payment_type;
  if (input.provider_name !== undefined)
    patch.provider_name = input.provider_name.trim();
  if (input.receiving_account_number !== undefined)
    patch.receiving_account_number = input.receiving_account_number.trim();
  if (input.account_holder_name !== undefined)
    patch.account_holder_name = input.account_holder_name.trim();
  if (input.account_type !== undefined)
    patch.account_type = input.account_type.trim();
  if (input.instructions_bn !== undefined)
    patch.instructions_bn = input.instructions_bn.trim();
  if (input.is_active !== undefined) patch.is_active = input.is_active;
  if (input.display_order !== undefined) patch.display_order = input.display_order;

  const { data, error } = await supabase
    .from("payment_methods")
    .update(patch)
    .eq("id", input.id)
    .select("*")
    .single();
  if (error) throw error;
  return data;
}
