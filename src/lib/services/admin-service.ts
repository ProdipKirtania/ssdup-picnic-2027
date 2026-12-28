import { NextResponse } from "next/server";
import {
  canViewDashboardFinance,
  canViewDashboardOps,
  hasFinancialAccess,
} from "@/lib/auth/rbac";
import {
  addMockGalleryItem,
  createMockCashHandover,
  createMockDonation,
  createMockExpense,
  createMockTicketBook,
  decideMockCashHandover,
  getMockAdminDashboard,
  getMockCashLedgerData,
  getMockLandingMedia,
  getMockPaperBookOverview,
  listMockAdminRegistrations,
  listMockAuditLogs,
  listMockDonations,
  listMockExpenses,
  listMockPayments,
  MockStoreError,
  recordMockPaymentOnRegistration,
  registerMockCommitteeFamily,
  removeMockGalleryItem,
  reverseOrVoidMockPayment,
  updateMockHeroCover,
  updateMockRegistrationStatus,
  verifyMockPayment,
  voidMockDonation,
  voidMockExpense,
  voidMockPaperSerial,
} from "@/lib/mock/store";
import {
  sbAddGalleryItem,
  sbCreateCashHandover,
  sbCreateDonation,
  sbCreateExpense,
  sbCreateTicketBook,
  sbDecideCashHandover,
  sbGetAdminDashboard,
  sbGetCashLedgerData,
  sbGetLandingMedia,
  sbGetPaperBookOverview,
  sbListAdminRegistrations,
  sbListAuditLogs,
  sbListDonations,
  sbListExpenses,
  sbListPayments,
  sbRecordPaymentOnRegistration,
  sbRegisterCommitteeFamily,
  sbRemoveGalleryItem,
  sbReverseOrVoidPayment,
  sbUpdateHeroCover,
  sbUpdateRegistrationStatus,
  sbVerifyPayment,
  sbVoidDonation,
  sbVoidExpense,
  sbVoidPaperSerial,
} from "@/lib/services/supabase-admin";
import { extractErrorMessage } from "@/lib/services/supabase-helpers";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { AdminSessionUser } from "@/types/admin";

export function handleAdminApiError(err: unknown): NextResponse {
  if (err instanceof MockStoreError) {
    return NextResponse.json(
      { error: err.code, message_bn: err.message },
      { status: err.status }
    );
  }
  const msg = extractErrorMessage(err);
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

export async function listPayments(statusFilter = "ALL") {
  const supabase = getSupabaseServerClient();
  if (!supabase) return listMockPayments(statusFilter);
  return sbListPayments(supabase, statusFilter);
}

export async function verifyPayment(
  actor: AdminSessionUser,
  paymentId: string,
  decision: "VERIFIED" | "REJECTED",
  reason: string
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return verifyMockPayment(actor, paymentId, decision, reason);
  return sbVerifyPayment(supabase, actor, paymentId, decision, reason);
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

export async function getCashLedgerData() {
  const supabase = getSupabaseServerClient();
  if (!supabase) return getMockCashLedgerData();
  return sbGetCashLedgerData(supabase);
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

export async function voidExpense(
  actor: AdminSessionUser,
  id: string,
  reason: string
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return voidMockExpense(actor, id, reason);
  return sbVoidExpense(supabase, actor, id, reason);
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
