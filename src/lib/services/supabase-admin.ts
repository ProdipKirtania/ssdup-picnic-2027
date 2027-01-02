import crypto from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MockStoreError } from "@/lib/mock/store";
import { DEFAULT_SETTINGS } from "@/lib/mock/default-data";
import {
  extractErrorMessage,
  getActiveEventIdFromSupabase,
  resolveBuildingDisplayName,
} from "@/lib/services/supabase-helpers";
import { syncUnassignedSlotQrTokens } from "@/lib/services/ticket-service";
import type {
  AdminDashboardSummary,
  AdminPaymentRecord,
  AdminRegistrationRecord,
  AdminSessionUser,
  AuditLogRecord,
  CashHandoverRecord,
  CashLedgerEntry,
  CollectorBalanceSummary,
  DonationRecord,
  ExpenseCategory,
  ExpenseCategoryRecord,
  ExpenseRecord,
  FinancialSettingsRecord,
  OtherIncomeRecord,
  PaymentLinkedTicketInfo,
  PaymentVerificationChecklist,
  PaymentVerificationLogItem,
  SponsorshipPaymentRecord,
  SponsorshipRecord,
  TicketBookRecord,
} from "@/types/admin";
import type {
  GalleryItem,
  PaymentMethod,
  PaymentStatus,
  RegistrationChannel,
  RegistrationMemberInput,
  RegistrationStatus,
  TShirtSize,
} from "@/types/picnic";

async function recalculateSupabaseRegistrationTotals(
  supabase: SupabaseClient,
  regId: string,
  eventId: string
): Promise<void> {
  const { data: reg } = await supabase
    .from("registrations")
    .select("*")
    .eq("id", regId)
    .single();
  if (!reg) return;

  if (reg.registration_status === "VOID") {
    await supabase
      .from("registrations")
      .update({ payment_status: "VOID", updated_at: new Date().toISOString() })
      .eq("id", regId);
    return;
  }

  const { data: payments } = await supabase
    .from("payments")
    .select("*")
    .eq("registration_id", regId);
  const rows = payments || [];

  const paid = rows
    .filter((p) => p.status === "VERIFIED")
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const hasPendingVerification = rows.some((p) => p.status === "PENDING_VERIFICATION");
  const hasRefunded = rows.some((p) => p.status === "REFUNDED");
  const allRejected =
    rows.length > 0 && rows.every((p) => p.status === "REJECTED" || p.status === "VOID");

  let nextPaymentStatus: PaymentStatus = "UNPAID";
  let nextRegStatus: RegistrationStatus = reg.registration_status;
  const totalAmount = Number(reg.total_amount || 0);
  const dueAmount = Math.max(0, totalAmount - paid);

  if (totalAmount === 0) {
    nextPaymentStatus = "FREE";
    if (reg.registration_status !== "REJECTED") {
      nextRegStatus = "CONFIRMED";
    }
  } else if (paid >= totalAmount) {
    nextPaymentStatus = "PAID";
    if (reg.registration_status !== "REJECTED") {
      nextRegStatus = "CONFIRMED";
    }
  } else if (paid > 0) {
    nextPaymentStatus = "PARTIAL";
  } else if (hasPendingVerification) {
    nextPaymentStatus = "PENDING_VERIFICATION";
  } else if (hasRefunded) {
    nextPaymentStatus = "REFUNDED";
  } else if (allRejected) {
    nextPaymentStatus = "REJECTED";
  }

  await supabase
    .from("registrations")
    .update({
      paid_amount: paid,
      due_amount: dueAmount,
      payment_status: nextPaymentStatus,
      registration_status: nextRegStatus,
      updated_at: new Date().toISOString(),
    })
    .eq("id", regId);

  if (eventId) {
    // No-op hook preserved cleanly
  }
}

export async function sbGetAdminDashboard(
  supabase: SupabaseClient,
  includeFinance: boolean,
  includeOps = true
): Promise<AdminDashboardSummary> {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  await supabase.rpc("sweep_expired_ticket_reservations", { p_event_id: eventId });

  const [
    regsRes,
    partsRes,
    tiersRes,
    invRes,
    paysRes,
    donationsRes,
    expensesRes,
    ledgerRes,
    handoversRes,
    sponsorshipsRes,
    sponsorshipPaysRes,
    otherIncomesRes,
  ] = await Promise.all([
    supabase.from("registrations").select("*").eq("event_id", eventId),
    supabase.from("participants").select("*").eq("event_id", eventId),
    supabase
      .from("fee_structures")
      .select("code, label_bn, sort_order")
      .eq("event_id", eventId)
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    supabase
      .from("ticket_inventory")
      .select("ticket_seq, inventory_status, sales_channel")
      .eq("event_id", eventId),
    includeFinance
      ? supabase.from("payments").select("amount, status").eq("event_id", eventId)
      : Promise.resolve({ data: [] }),
    includeFinance
      ? supabase.from("donations").select("amount, status, category, verification_status").eq("event_id", eventId)
      : Promise.resolve({ data: [] }),
    includeFinance
      ? supabase.from("expenses").select("amount, status, approval_status").eq("event_id", eventId)
      : Promise.resolve({ data: [] }),
    includeFinance
      ? supabase.from("cash_ledger").select("amount").eq("event_id", eventId)
      : Promise.resolve({ data: [] }),
    includeFinance
      ? supabase.from("cash_handovers").select("amount, status").eq("event_id", eventId)
      : Promise.resolve({ data: [] }),
    includeFinance
      ? supabase.from("sponsorships").select("id, committed_amount, status").eq("event_id", eventId)
      : Promise.resolve({ data: [] }),
    includeFinance
      ? supabase.from("sponsorship_payments").select("sponsorship_id, amount, verification_status").eq("event_id", eventId)
      : Promise.resolve({ data: [] }),
    includeFinance
      ? supabase.from("other_incomes").select("amount, status, verification_status").eq("event_id", eventId)
      : Promise.resolve({ data: [] }),
  ]);

  const activeRegs = (regsRes.data || []).filter(
    (r) => r.registration_status !== "REJECTED" && r.registration_status !== "VOID"
  );
  const activeRegIds = new Set(activeRegs.map((r) => r.id));
  const activeParticipants = (partsRes.data || []).filter((p) =>
    activeRegIds.has(p.registration_id)
  );

  const ageMap = new Map<string, number>();
  const foodBreakdown = { non_veg: 0, veg: 0 };
  const tshirtBreakdown: Record<TShirtSize, number> = {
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
    const sz = (p.tshirt_size || "NONE") as TShirtSize;
    tshirtBreakdown[sz] = (tshirtBreakdown[sz] || 0) + 1;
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
  for (const r of activeRegs) {
    const ch = r.channel as RegistrationChannel;
    channelBreakdown[ch] = (channelBreakdown[ch] || 0) + 1;
  }

  const invRows = invRes.data || [];
  const availableUnified = invRows.filter((i) => i.inventory_status === "AVAILABLE").length;
  const usedUnified = invRows.filter(
    (i) => i.inventory_status === "SOLD" || i.inventory_status === "RESERVED"
  ).length;
  const cancelledUnified = invRows.filter((i) => i.inventory_status === "CANCELLED").length;

  let financialSummary: AdminDashboardSummary["financial_summary"] = null;
  if (includeFinance) {
    const totalExpected = activeRegs.reduce((s, r) => s + Number(r.total_amount || 0), 0);
    const totalCollected = activeRegs.reduce((s, r) => s + Number(r.paid_amount || 0), 0);
    const totalDue = activeRegs.reduce((s, r) => s + Number(r.due_amount || 0), 0);
    const pendingPayments = (paysRes.data || []).filter(
      (p) => p.status === "PENDING_VERIFICATION"
    );
    const activeDonations = (donationsRes.data || []).filter(
      (d) =>
        d.status === "ACTIVE" &&
        (d.verification_status === "VERIFIED" || !d.verification_status)
    );
    const totalDonationsOnly = activeDonations
      .filter((d) => d.category !== "SPONSORSHIP")
      .reduce((s, d) => s + Number(d.amount || 0), 0);
    const legacyDonationSponsorships = activeDonations
      .filter((d) => d.category === "SPONSORSHIP")
      .reduce((s, d) => s + Number(d.amount || 0), 0);
    const activeSponsorships = (sponsorshipsRes?.data || []).filter(
      (sp) => sp.status === "ACTIVE"
    );
    const activeSponsorIdSet = new Set(activeSponsorships.map((sp) => sp.id));
    const totalSponsorshipCommitted = activeSponsorships.reduce(
      (s, sp) => s + Number(sp.committed_amount || 0),
      0
    );
    const dedicatedSponsorshipReceived = (sponsorshipPaysRes?.data || [])
      .filter(
        (p) =>
          activeSponsorIdSet.has(p.sponsorship_id) &&
          p.verification_status === "VERIFIED"
      )
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const totalSponsorshipReceived =
      dedicatedSponsorshipReceived + legacyDonationSponsorships;
    const totalSponsorshipOutstanding = Math.max(
      0,
      totalSponsorshipCommitted - dedicatedSponsorshipReceived
    );
    const totalOtherIncome = (otherIncomesRes?.data || [])
      .filter((o) => o.status === "ACTIVE" && o.verification_status === "VERIFIED")
      .reduce((s, o) => s + Number(o.amount || 0), 0);
    const totalDonations = totalDonationsOnly + totalSponsorshipReceived;
    const approvedExpenses = (expensesRes.data || []).filter(
      (e) =>
        e.status === "ACTIVE" &&
        (e.approval_status === "APPROVED" ||
          e.approval_status === "PAID" ||
          !e.approval_status)
    );
    const pendingExpenses = (expensesRes.data || []).filter(
      (e) => e.status === "ACTIVE" && e.approval_status === "PENDING"
    );
    const totalExpenses = approvedExpenses.reduce(
      (s, e) => s + Number(e.amount || 0),
      0
    );
    const totalCashCollected = (ledgerRes.data || []).reduce(
      (s, c) => s + Number(c.amount || 0),
      0
    );
    const totalCashConfirmedHandover = (handoversRes.data || [])
      .filter((h) => h.status === "CONFIRMED")
      .reduce((s, h) => s + Number(h.amount || 0), 0);
    const totalGrossIncome =
      totalCollected +
      totalDonationsOnly +
      totalSponsorshipReceived +
      totalOtherIncome;

    financialSummary = {
      total_ticket_expected: totalExpected,
      total_ticket_collected: totalCollected,
      total_ticket_due: totalDue,
      pending_verification_count: pendingPayments.length,
      pending_verification_amount: pendingPayments.reduce(
        (s, p) => s + Number(p.amount || 0),
        0
      ),
      total_donations: totalDonations,
      total_donations_only: totalDonationsOnly,
      total_sponsorship_committed: totalSponsorshipCommitted,
      total_sponsorship_received: totalSponsorshipReceived,
      total_sponsorship_outstanding: totalSponsorshipOutstanding,
      total_other_income: totalOtherIncome,
      total_gross_income: totalGrossIncome,
      total_expenses: totalExpenses,
      total_pending_expenses_count: pendingExpenses.length,
      total_pending_expenses_amount: pendingExpenses.reduce(
        (s, e) => s + Number(e.amount || 0),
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
      ? (tiersRes.data || []).map((t) => ({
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
    serial_pools: includeOps
      ? {
          online_booth: {
            total: 500,
            used: usedUnified,
            available: availableUnified,
            voided: cancelledUnified,
          },
          walk_in: {
            total: 0,
            used: invRows.filter(
              (i) => i.sales_channel === "WALK_IN" && i.inventory_status !== "AVAILABLE"
            ).length,
            available: availableUnified,
            voided: 0,
          },
          paper_book: {
            total: 0,
            used: invRows.filter(
              (i) =>
                (i.sales_channel === "OFFLINE_PREPRINTED" ||
                  i.sales_channel === "OFFLINE_BOOK") &&
                i.inventory_status !== "AVAILABLE"
            ).length,
            available: availableUnified,
            voided: 0,
          },
        }
      : {
          online_booth: { total: 500, used: 0, available: 0, voided: 0 },
          walk_in: { total: 0, used: 0, available: 0, voided: 0 },
          paper_book: { total: 0, used: 0, available: 0, voided: 0 },
        },
    financial_summary: financialSummary,
  };
}

export async function sbListAdminRegistrations(
  supabase: SupabaseClient,
  options: {
    query?: string;
    channel?: string;
    status?: string;
    paymentStatus?: string;
    buildingId?: string;
    photoStatus?: string;
    includeFinance: boolean;
  }
): Promise<AdminRegistrationRecord[]> {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  await supabase.rpc("sweep_expired_ticket_reservations", { p_event_id: eventId });

  const [regsRes, famsRes, partsRes, invRes, bldRes, paysRes] = await Promise.all([
    supabase
      .from("registrations")
      .select("*")
      .eq("event_id", eventId)
      .order("created_at", { ascending: false }),
    supabase.from("families").select("*").eq("event_id", eventId),
    supabase.from("participants").select("*").eq("event_id", eventId),
    supabase.from("ticket_inventory").select("*").eq("event_id", eventId),
    supabase.from("buildings").select("id, name_bn, is_other").eq("event_id", eventId),
    options.includeFinance
      ? supabase.from("payments").select("*").eq("event_id", eventId)
      : Promise.resolve({ data: [] }),
  ]);

  const famMap = new Map((famsRes.data || []).map((f) => [f.id, f]));
  const bldMap = new Map((bldRes.data || []).map((b) => [b.id, b]));
  const invMap = new Map((invRes.data || []).map((i) => [i.participant_id, i]));
  const parts = partsRes.data || [];
  const pays = paysRes.data || [];
  const q = options.query?.trim().toLowerCase() || "";

  const hydrated: AdminRegistrationRecord[] = (regsRes.data || []).reduce<
    AdminRegistrationRecord[]
  >((acc, reg) => {
    const fam = famMap.get(reg.family_id);
    if (!fam) return acc;
    const regParts = parts
      .filter((p) => p.registration_id === reg.id)
      .sort((a, b) => a.member_order - b.member_order);
    const primaryName = regParts[0]?.name || "";

    const regPays: AdminPaymentRecord[] = options.includeFinance
      ? pays
          .filter((p) => p.registration_id === reg.id)
          .map((p) => ({
            id: p.id,
            registration_id: p.registration_id,
            family_id: p.family_id,
            tracking_code: fam.tracking_code,
            primary_name: primaryName,
            primary_phone: fam.primary_phone,
            method: p.method,
            amount: p.amount,
            sender_phone: p.sender_phone || "",
            trx_id: p.trx_id || "",
            status: p.status,
            collected_by_user_id: p.collected_by_user_id,
            collected_by_name: p.collected_by_name,
            verified_by_name: p.verified_by_name,
            verified_at: p.verified_at,
            rejection_reason: p.rejection_reason,
            notes: p.notes,
            created_at: p.created_at,
          }))
      : [];

    acc.push({
      id: reg.id,
      family_id: reg.family_id,
      tracking_code: fam.tracking_code,
      building_id: fam.building_id ?? null,
      building_name_bn: resolveBuildingDisplayName(
        bldMap,
        fam.building_id,
        fam.custom_building_name
      ),
      custom_building_name: fam.custom_building_name ?? "",
      primary_phone: fam.primary_phone,
      primary_address: fam.primary_address,
      channel: reg.channel,
      registration_status: reg.registration_status,
      payment_status: reg.payment_status,
      total_amount: options.includeFinance ? reg.total_amount : 0,
      paid_amount: options.includeFinance ? reg.paid_amount : 0,
      due_amount: options.includeFinance ? reg.due_amount : 0,
      created_by_name: reg.created_by_name ?? undefined,
      void_reason: reg.void_reason ?? undefined,
      created_at: reg.created_at,
      participants: regParts.map((p) => {
        const inv = invMap.get(p.id);
        return {
          id: p.id,
          family_id: p.family_id,
          registration_id: p.registration_id,
          member_order: p.member_order,
          name: p.name,
          age: p.age,
          age_category_code: p.age_category_code,
          age_category_label_bn: p.age_category_label_bn,
          fee_snapshot: options.includeFinance ? p.fee_snapshot : 0,
          food_preference: p.food_preference,
          phone: p.phone,
          address: p.address,
          tshirt_size: p.tshirt_size,
          special_needs: p.special_needs || "",
          remarks: p.remarks || "",
          ticket_serial: p.ticket_serial ?? inv?.ticket_seq ?? 0,
          ticket_code: p.ticket_code ?? inv?.ticket_code ?? null,
          legacy_ticket_serial: p.legacy_ticket_serial ?? inv?.legacy_serial ?? null,
          ticket_inventory_status: inv?.inventory_status ?? undefined,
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
      payments: regPays.map((pm) => ({
        ...pm,
        building_name_bn: resolveBuildingDisplayName(
          bldMap,
          fam.building_id,
          fam.custom_building_name
        ),
        channel: reg.channel,
        order_total_amount: options.includeFinance ? reg.total_amount : 0,
        order_paid_amount: options.includeFinance ? reg.paid_amount : 0,
        order_due_amount: options.includeFinance ? reg.due_amount : 0,
        order_payment_status: reg.payment_status,
        ticket_count: regParts.length,
        linked_tickets: regParts.map((pt) => {
          const inv = invMap.get(pt.id);
          return {
            participant_id: pt.id,
            participant_name: pt.name,
            ticket_serial: pt.ticket_serial ?? inv?.ticket_seq ?? 0,
            ticket_code: pt.ticket_code ?? inv?.ticket_code ?? null,
            ticket_inventory_status: inv?.inventory_status ?? undefined,
          };
        }),
      })),
    });
    return acc;
  }, []);

  return hydrated.filter((item) => {
    if (options.channel && options.channel !== "ALL" && item.channel !== options.channel) {
      return false;
    }
    if (
      options.status &&
      options.status !== "ALL" &&
      item.registration_status !== options.status
    ) {
      return false;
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
          String(p.ticket_serial).padStart(3, "0").includes(q) ||
          (p.ticket_code || "").toLowerCase().includes(q)
      );
      if (!matchesTracking && !matchesPhone && !matchesBuilding && !matchesParticipant) {
        return false;
      }
    }
    return true;
  });
}

export async function sbRegisterCommitteeFamily(
  supabase: SupabaseClient,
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
): Promise<AdminRegistrationRecord> {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  await syncUnassignedSlotQrTokens(supabase, eventId);

  const preferredSeqs = input.preferred_ticket_seqs ?? input.paper_serials ?? null;
  const normalizedMethod =
    input.payment.method === "BKASH_PRA" ? "BKASH" : input.payment.method;

  // Attempt atomic SECURITY DEFINER RPC (027) first for full transaction guarantee
  const { data: rpcRes, error: rpcErr } = await supabase.rpc(
    "rpc_register_committee_or_paperbook",
    {
      p_payload: {
        client_request_id: input.client_request_id || null,
        actor_id: actor.id.startsWith("env-") ? null : actor.id,
        actor_role: actor.role,
        actor_name: actor.name_bn,
        channel: input.channel,
        building_id: input.building_id || null,
        custom_building_name: input.custom_building_name || "",
        members: input.members,
        preferred_ticket_seqs: preferredSeqs,
        payment: {
          ...input.payment,
          method: normalizedMethod,
        },
      },
    }
  );

  if (!rpcErr && rpcRes?.tracking_code) {
    const list = await sbListAdminRegistrations(supabase, {
      query: String(rpcRes.tracking_code),
      includeFinance: true,
    });
    if (list[0]) return list[0];
  }
  if (!rpcErr && rpcRes?.idempotent_replay && rpcRes?.registration_id) {
    const { data: existingReg } = await supabase
      .from("registrations")
      .select("families!inner(tracking_code)")
      .eq("id", String(rpcRes.registration_id))
      .maybeSingle();
    const tCode = (existingReg?.families as unknown as { tracking_code?: string } | null)
      ?.tracking_code;
    if (tCode) {
      const list = await sbListAdminRegistrations(supabase, {
        query: tCode,
        includeFinance: true,
      });
      if (list[0]) return list[0];
    }
  }
  if (rpcErr) {
    const msg = extractErrorMessage(rpcErr);
    if (msg.includes("DUPLICATE_TRX_ID")) {
      throw new MockStoreError(
        "DUPLICATE_TRX_ID",
        "এই ট্রানজেকশন আইডি (TrxID) ইতিপূর্বে ব্যবহৃত হয়েছে।",
        409
      );
    }
    if (msg.includes("TICKET_UNAVAILABLE")) {
      throw new MockStoreError(
        "TICKET_UNAVAILABLE",
        "নির্বাচিত টিকিট নম্বরটি খালি নেই বা ইতিমধ্যে বরাদ্দ হয়েছে।",
        409
      );
    }
    if (msg.includes("INVENTORY_EXHAUSTED")) {
      throw new MockStoreError(
        "INVENTORY_EXHAUSTED",
        "দুঃখিত! নির্ধারিত ৫০০টি টিকিটের কোটা পূর্ণ হয়ে গেছে।",
        409
      );
    }
    if (msg.includes("PAYMENT_METHOD_INACTIVE")) {
      throw new MockStoreError(
        "PAYMENT_METHOD_INACTIVE",
        "নির্বাচিত পেমেন্ট মাধ্যমটি বর্তমানে সক্রিয় নয়।",
        400
      );
    }
    if (msg.includes("INVALID_AGE_CATEGORY")) {
      throw new MockStoreError(
        "INVALID_AGE_CATEGORY",
        "বয়সভিত্তিক ফি ক্যাটাগরি সঠিক নয়।",
        400
      );
    }
    if (msg.includes("INVALID_TICKET_SELECTION") || msg.includes("PARTICIPANTS_REQUIRED")) {
      throw new MockStoreError(
        "INVALID_TICKET_SELECTION",
        "অংশগ্রহণকারী ও টিকিট নির্বাচনের সংখ্যা সঠিক নয়।",
        400
      );
    }
    const isRpcMissing =
      (rpcErr as { code?: string })?.code === "PGRST202" ||
      msg.includes("Could not find the function");
    if (!isRpcMissing) {
      throw new MockStoreError(
        "REGISTRATION_DB_ERROR",
        `নিবন্ধন সংরক্ষণে ডাটাবেজ ত্রুটি হয়েছে (${msg})। অনুগ্রহ করে সর্বশেষ মাইগ্রেশন (032) প্রয়োগ করা আছে কিনা যাচাই করুন।`,
        500
      );
    }
  }

  // Fallback compatibility path if 027 SQL RPC is not yet deployed
  const { data: tiers } = await supabase
    .from("fee_structures")
    .select("*")
    .eq("event_id", eventId)
    .eq("is_active", true);
  const tierMap = new Map((tiers || []).map((t) => [t.code, t]));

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
    totalAmount += Number(tier.fee_amount);
  }

  const normalizedTrx = input.payment.trx_id?.trim().toUpperCase() || "";
  const isDigital =
    normalizedMethod === "BKASH" ||
    normalizedMethod === "NAGAD" ||
    normalizedMethod === "ROCKET" ||
    normalizedMethod === "BANK" ||
    normalizedMethod === "OTHER";

  if (input.payment.amount > 0 && isDigital && normalizedTrx) {
    const { data: existingTrx } = await supabase
      .from("payments")
      .select("id")
      .eq("event_id", eventId)
      .eq("method", input.payment.method)
      .ilike("trx_id", normalizedTrx)
      .not("status", "in", "(VOID,REJECTED)")
      .limit(1);
    if (existingTrx && existingTrx.length > 0) {
      try {
        await supabase.from("audit_logs").insert({
          event_id: eventId,
          actor_type: actor.role,
          actor_id: actor.id,
          action: "DUPLICATE_TRX_ATTEMPT",
          entity_type: "payments",
          details: {
            module: "FINANCE",
            method: input.payment.method,
            trx_id: normalizedTrx,
            channel: input.channel,
            actor_name: actor.name_bn,
          },
        });
      } catch {
        // Non-blocking audit insert
      }
      throw new MockStoreError(
        "DUPLICATE_TRX_ID",
        "এই ট্রানজেকশন আইডি (TrxID) ইতিপূর্বে ব্যবহৃত হয়েছে।",
        409
      );
    }
  }

  let trackingCode = "";
  for (let i = 0; i < 6; i++) {
    const candidate = `ANV27-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const { data: dup } = await supabase
      .from("families")
      .select("id")
      .eq("tracking_code", candidate)
      .limit(1);
    if (!dup || dup.length === 0) {
      trackingCode = candidate;
      break;
    }
  }
  if (!trackingCode) {
    trackingCode = `ANV27-${Date.now().toString(36).toUpperCase()}`;
  }

  const isCashAutoVerify =
    (normalizedMethod === "CASH" || normalizedMethod === "SPONSORED") &&
    (actor.role === "HISHAB" || actor.role === "SUPER_ADMIN");

  const isInstantConfirmed =
    totalAmount === 0 || (isCashAutoVerify && input.payment.amount >= totalAmount);

  const initRegStatus: RegistrationStatus = isInstantConfirmed ? "CONFIRMED" : "PENDING";
  const initPayStatus: PaymentStatus =
    totalAmount === 0
      ? "FREE"
      : input.payment.amount <= 0
        ? "UNPAID"
        : isCashAutoVerify
          ? input.payment.amount >= totalAmount
            ? "PAID"
            : "PARTIAL"
          : "PENDING_VERIFICATION";

  const { data: famRow, error: famErr } = await supabase
    .from("families")
    .insert({
      event_id: eventId,
      tracking_code: trackingCode,
      primary_phone: input.members[0].phone,
      primary_address: input.members[0].address,
      building_id: input.building_id || null,
      custom_building_name: (input.custom_building_name || "").trim(),
      total_members: input.members.length,
      total_fee: totalAmount,
    })
    .select("*")
    .single();
  if (famErr || !famRow) throw famErr || new Error("Failed to insert family");

  const { data: regRow, error: regErr } = await supabase
    .from("registrations")
    .insert({
      event_id: eventId,
      family_id: famRow.id,
      channel: input.channel,
      registration_status: initRegStatus,
      payment_status: initPayStatus,
      total_amount: totalAmount,
      paid_amount: 0,
      due_amount: totalAmount,
      client_request_id: crypto.randomUUID(),
      created_by_user_id: actor.id.startsWith("env-") ? null : actor.id,
      created_by_name: actor.name_bn,
    })
    .select("*")
    .single();
  if (regErr || !regRow) throw regErr || new Error("Failed to insert registration");

  const now = new Date().toISOString();
  const { data: partRows, error: partErr } = await supabase
    .from("participants")
    .insert(
      input.members.map((m, i) => {
        const tier = tierMap.get(m.age_category_code)!;
        return {
          event_id: eventId,
          family_id: famRow.id,
          registration_id: regRow.id,
          member_order: i + 1,
          name: m.name,
          age: m.age ?? null,
          age_category_code: tier.code,
          age_category_label_bn: tier.label_bn,
          fee_snapshot: tier.fee_amount,
          food_preference: m.food_preference,
          phone: m.phone,
          address: m.address,
          tshirt_size: m.tshirt_size,
          special_needs: m.special_needs ?? "",
          remarks: m.remarks ?? "",
          photo_url: m.photo_url ?? null,
          photo_status: m.photo_url ? "PENDING" : "NONE",
          photo_submitted_at: m.photo_url ? now : null,
        };
      })
    )
    .select("*")
    .order("member_order", { ascending: true });
  if (partErr || !partRows) throw partErr || new Error("Failed to insert participants");

  const fallbackPreferredSeqs = input.preferred_ticket_seqs ?? input.paper_serials ?? null;
  const targetInvStatus =
    isInstantConfirmed || initPayStatus === "PAID" || initPayStatus === "FREE"
      ? "SOLD"
      : "RESERVED";

  await syncUnassignedSlotQrTokens(supabase, eventId);

  const { error: invErr } = await supabase.rpc("reserve_or_assign_unified_tickets", {
    p_event_id: eventId,
    p_registration_id: regRow.id,
    p_participant_ids: partRows.map((p) => p.id),
    p_channel: input.channel,
    p_target_status: targetInvStatus,
    p_preferred_seqs: fallbackPreferredSeqs,
    p_actor_type: actor.role,
    p_actor_name: actor.name_bn,
  });

  if (invErr) {
    // Cleanup orphan records on atomic allocation error
    await supabase.from("participants").delete().eq("registration_id", regRow.id);
    await supabase.from("registrations").delete().eq("id", regRow.id);
    await supabase.from("families").delete().eq("id", famRow.id);

    const msg = extractErrorMessage(invErr);
    if (msg.includes("TICKET_UNAVAILABLE")) {
      throw new MockStoreError(
        "TICKET_UNAVAILABLE",
        "নির্বাচিত টিকিট নম্বরটি খালি নেই বা ইতিমধ্যে বরাদ্দ হয়েছে।",
        409
      );
    }
    if (msg.includes("INVENTORY_EXHAUSTED")) {
      throw new MockStoreError(
        "INVENTORY_EXHAUSTED",
        "দুঃখিত! নির্ধারিত ৫০০টি টিকিটের কোটা পূর্ণ হয়ে গেছে।",
        409
      );
    }
    throw invErr;
  }

  if (totalAmount > 0 && input.payment.amount > 0) {
    const instantPay = isCashAutoVerify;
    const { data: payRow, error: payErr } = await supabase
      .from("payments")
      .insert({
        event_id: eventId,
        registration_id: regRow.id,
        family_id: famRow.id,
        method: normalizedMethod,
        amount: input.payment.amount,
        sender_phone: input.payment.sender_phone ?? "",
        trx_id: normalizedTrx || null,
        payment_date: input.payment.payment_date || now.slice(0, 10),
        payment_reference: input.payment.payment_reference || "",
        screenshot_url: input.payment.screenshot_url ?? null,
        submitted_by_name: actor.name_bn,
        created_by_user_id: actor.id.startsWith("env-") ? null : actor.id,
        status: instantPay ? "VERIFIED" : "PENDING_VERIFICATION",
        collected_by_user_id: actor.id.startsWith("env-") ? null : actor.id,
        collected_by_name: actor.name_bn,
        verified_by_name: instantPay ? actor.name_bn : null,
        verified_at: instantPay ? now : null,
        notes: input.payment.notes || "",
      })
      .select("id")
      .single();
    if (payErr) throw payErr;

    if (normalizedMethod === "CASH" && payRow) {
      await supabase.from("cash_ledger").insert({
        event_id: eventId,
        collector_user_id: actor.id,
        collector_name_bn: actor.name_bn,
        payment_id: payRow.id,
        entry_type: "COLLECTION",
        amount: input.payment.amount,
        notes: `${input.channel} নিবন্ধন নগদ সংগ্রহ (${trackingCode})`,
      });
    }
  }

  await recalculateSupabaseRegistrationTotals(supabase, regRow.id, eventId);
  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: `ASSISTED_REG_${input.channel}`,
    entity_type: "registrations",
    entity_id: regRow.id,
    details: { tracking_code: trackingCode, channel: input.channel, total_amount: totalAmount },
  });

  const list = await sbListAdminRegistrations(supabase, {
    query: trackingCode,
    includeFinance: true,
  });
  return list[0];
}

export async function sbUpdateRegistrationStatus(
  supabase: SupabaseClient,
  actor: AdminSessionUser,
  registrationId: string,
  status: RegistrationStatus,
  reason: string
): Promise<AdminRegistrationRecord> {
  const { data: reg, error } = await supabase
    .from("registrations")
    .select("*")
    .eq("id", registrationId)
    .single();
  if (error || !reg) {
    throw new MockStoreError("NOT_FOUND", "নিবন্ধনটি পাওয়া যায়নি।", 404);
  }

  const now = new Date().toISOString();
  await supabase
    .from("registrations")
    .update({
      registration_status: status,
      void_reason: reason || null,
      updated_at: now,
    })
    .eq("id", registrationId);

  if (status === "VOID" || status === "REJECTED") {
    const { data: parts } = await supabase
      .from("participants")
      .select("id")
      .eq("registration_id", registrationId);
    const partIds = (parts || []).map((p) => p.id);

    if (partIds.length > 0) {
      const { data: oldQrs } = await supabase
        .from("qr_tokens")
        .select("id")
        .in("participant_id", partIds);

      await Promise.all([
        supabase
          .from("tickets")
          .update({
            status: "REVOKED",
            public_ticket_code: null,
            revoked_reason: reason || status,
            revoked_at: now,
          })
          .in("participant_id", partIds),
        ...(oldQrs || []).map((qrRow) =>
          supabase
            .from("qr_tokens")
            .update({
              status: "REVOKED",
              token_hash: `RETIRED:${qrRow.id}`,
              token_value: null,
              revoked_at: now,
            })
            .eq("id", qrRow.id)
        ),
      ]);

      const { data: slots } = await supabase
        .from("ticket_inventory")
        .select("id, ticket_code, inventory_status, participant_id")
        .in("participant_id", partIds)
        .in("inventory_status", ["RESERVED", "SOLD"]);

      for (const s of slots || []) {
        await supabase
          .from("ticket_inventory")
          .update({
            inventory_status: "CANCELLED",
            cancelled_at: now,
            cancel_reason: reason || status,
            reserved_until: null,
            updated_at: now,
          })
          .eq("id", s.id);
        await supabase.from("ticket_lifecycle_logs").insert({
          event_id: reg.event_id,
          ticket_id: s.id,
          ticket_code: s.ticket_code,
          previous_status: s.inventory_status,
          new_status: "CANCELLED",
          actor_type: actor.role,
          actor_id: actor.id,
          actor_name: actor.name_bn,
          reason: reason || status,
          metadata: { registration_id: registrationId, participant_id: s.participant_id },
        });
      }
    }
    if (status === "VOID") {
      await supabase
        .from("registrations")
        .update({ payment_status: "VOID", updated_at: now })
        .eq("id", registrationId);
    } else {
      await recalculateSupabaseRegistrationTotals(supabase, registrationId, reg.event_id);
    }
  } else if (status === "CONFIRMED") {
    const { error: confErr } = await supabase.rpc("admin_confirm_tickets_on_sale", {
      p_registration_id: registrationId,
      p_actor_type: actor.role,
      p_actor_id: actor.id,
      p_actor_name: actor.name_bn,
    });
    if (confErr) {
      if (extractErrorMessage(confErr).includes("INVENTORY_EXHAUSTED_MANUAL_REFUND")) {
        throw new MockStoreError(
          "INVENTORY_EXHAUSTED_MANUAL_REFUND",
          "রিজার্ভেশন মেয়াদ উত্তীর্ণ হয়েছে এবং ৫০০-টিকিটের কোটা পূর্ণ। অনুগ্রহ করে ম্যানুয়ালি রিফান্ড করুন।",
          409
        );
      }
      throw confErr;
    }
    await recalculateSupabaseRegistrationTotals(supabase, registrationId, reg.event_id);
  } else {
    await recalculateSupabaseRegistrationTotals(supabase, registrationId, reg.event_id);
  }

  await supabase.from("audit_logs").insert({
    event_id: reg.event_id,
    actor_type: actor.role,
    actor_id: actor.id,
    action: `REGISTRATION_STATUS_${status}`,
    entity_type: "registrations",
    entity_id: registrationId,
    details: { previous_status: reg.registration_status, new_status: status, reason },
  });

  const { data: fam } = await supabase
    .from("families")
    .select("tracking_code")
    .eq("id", reg.family_id)
    .single();
  const list = await sbListAdminRegistrations(supabase, {
    query: fam?.tracking_code,
    includeFinance: true,
  });
  return list.find((r) => r.id === registrationId) || list[0];
}

export async function sbRecordPaymentOnRegistration(
  supabase: SupabaseClient,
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
): Promise<AdminRegistrationRecord> {
  const { data: reg, error } = await supabase
    .from("registrations")
    .select("*")
    .eq("id", input.registration_id)
    .single();
  if (error || !reg) {
    throw new MockStoreError("NOT_FOUND", "নিবন্ধনটি পাওয়া যায়নি।", 404);
  }
  if (reg.registration_status === "VOID" || reg.registration_status === "REJECTED") {
    throw new MockStoreError(
      "INVALID_STATE",
      "বাতিল বা ভয়েডকৃত নিবন্ধনে পেমেন্ট যুক্ত করা যাবে না।",
      400
    );
  }

  const normalizedTrx = input.trx_id?.trim().toUpperCase() || "";
  const { data: rpcPayId, error: rpcErr } = await supabase.rpc(
    "admin_record_payment_atomic",
    {
      p_registration_id: reg.id,
      p_method: input.method,
      p_amount: input.amount,
      p_sender_phone: input.sender_phone ?? "",
      p_trx_id: normalizedTrx || null,
      p_payment_date: input.payment_date || new Date().toISOString().slice(0, 10),
      p_payment_reference: input.payment_reference ?? "",
      p_screenshot_url: input.screenshot_url ?? null,
      p_notes: input.notes ?? "",
      p_actor_type: actor.role,
      p_actor_id: actor.id,
      p_actor_name: actor.name_bn,
    }
  );

  if (rpcErr) {
    const msg = extractErrorMessage(rpcErr);
    if (msg.includes("DUPLICATE_TRX_ID") || msg.includes("idx_payments_unique_trx")) {
      try {
        await supabase.from("audit_logs").insert({
          event_id: reg.event_id,
          actor_type: actor.role,
          actor_id: actor.id,
          action: "DUPLICATE_TRX_ATTEMPT",
          entity_type: "payments",
          details: {
            module: "FINANCE",
            registration_id: reg.id,
            method: input.method,
            trx_id: normalizedTrx,
            actor_name: actor.name_bn,
          },
        });
      } catch {
        // Non-blocking audit insert
      }
      throw new MockStoreError(
        "DUPLICATE_TRX_ID",
        "এই ট্রানজেকশন আইডি (TrxID) ইতিপূর্বে ব্যবহৃত হয়েছে।",
        409
      );
    }
    if (msg.includes("INVENTORY_EXHAUSTED_MANUAL_REFUND")) {
      throw new MockStoreError(
        "INVENTORY_EXHAUSTED_MANUAL_REFUND",
        "রিজার্ভেশন মেয়াদ উত্তীর্ণ হয়েছে এবং ৫০০-টিকিটের কোটা পূর্ণ। অনুগ্রহ করে ম্যানুয়ালি রিফান্ড করুন।",
        409
      );
    }
    throw rpcErr;
  }

  void rpcPayId;

  const { data: fam } = await supabase
    .from("families")
    .select("tracking_code")
    .eq("id", reg.family_id)
    .single();
  const list = await sbListAdminRegistrations(supabase, {
    query: fam?.tracking_code,
    includeFinance: true,
  });
  return list.find((r) => r.id === reg.id) || list[0];
}

export async function sbListPayments(
  supabase: SupabaseClient,
  statusFilter = "ALL"
): Promise<AdminPaymentRecord[]> {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  let q = supabase
    .from("payments")
    .select("*")
    .eq("event_id", eventId)
    .order("created_at", { ascending: false });
  if (statusFilter && statusFilter !== "ALL") {
    q = q.eq("status", statusFilter);
  }
  const [paysRes, famsRes, regsRes, partsRes, invRes, bldsRes, verifsRes] =
    await Promise.all([
      q,
      supabase
        .from("families")
        .select("id, tracking_code, primary_phone, building_id, custom_building_name")
        .eq("event_id", eventId),
      supabase
        .from("registrations")
        .select("id, channel, total_amount, paid_amount, due_amount, payment_status")
        .eq("event_id", eventId),
      supabase
        .from("participants")
        .select("id, registration_id, name, member_order, ticket_serial, ticket_code")
        .eq("event_id", eventId)
        .order("member_order", { ascending: true }),
      supabase
        .from("ticket_inventory")
        .select("participant_id, ticket_seq, ticket_code, inventory_status")
        .eq("event_id", eventId),
      supabase
        .from("buildings")
        .select("id, name_bn, is_other")
        .eq("event_id", eventId),
      supabase
        .from("payment_verifications")
        .select("id, payment_id, decision, reason, checklist_json, verified_by_name, created_at")
        .eq("event_id", eventId)
        .order("created_at", { ascending: false }),
    ]);

  const famMap = new Map((famsRes.data || []).map((f) => [f.id, f]));
  const regMap = new Map((regsRes.data || []).map((r) => [r.id, r]));
  const bldMap = new Map((bldsRes.data || []).map((b) => [b.id, b]));
  const invMap = new Map((invRes.data || []).map((i) => [i.participant_id, i]));

  const partsByReg = new Map<string, PaymentLinkedTicketInfo[]>();
  for (const p of partsRes.data || []) {
    const arr = partsByReg.get(p.registration_id) || [];
    const inv = invMap.get(p.id);
    arr.push({
      participant_id: p.id,
      participant_name: p.name,
      ticket_serial: p.ticket_serial ?? inv?.ticket_seq ?? 0,
      ticket_code: p.ticket_code ?? inv?.ticket_code ?? null,
      ticket_inventory_status: inv?.inventory_status ?? undefined,
    });
    partsByReg.set(p.registration_id, arr);
  }

  const verifsByPay = new Map<string, PaymentVerificationLogItem[]>();
  for (const v of verifsRes.data || []) {
    const arr = verifsByPay.get(v.payment_id) || [];
    arr.push({
      id: v.id,
      decision: v.decision,
      reason: v.reason,
      checklist_json: (v.checklist_json as PaymentVerificationChecklist) || null,
      verified_by_name: v.verified_by_name,
      created_at: v.created_at,
    });
    verifsByPay.set(v.payment_id, arr);
  }

  return (paysRes.data || []).map((p) => {
    const fam = famMap.get(p.family_id);
    const reg = regMap.get(p.registration_id);
    const linkedTickets = partsByReg.get(p.registration_id) || [];
    const verifHistory = verifsByPay.get(p.id) || [];
    return {
      id: p.id,
      registration_id: p.registration_id,
      family_id: p.family_id,
      tracking_code: fam?.tracking_code || "",
      primary_name: linkedTickets[0]?.participant_name || "",
      primary_phone: fam?.primary_phone || "",
      building_name_bn: fam
        ? resolveBuildingDisplayName(bldMap, fam.building_id, fam.custom_building_name)
        : "উল্লেখ নেই",
      channel: reg?.channel,
      order_total_amount: Number(reg?.total_amount ?? 0),
      order_paid_amount: Number(reg?.paid_amount ?? 0),
      order_due_amount: Number(reg?.due_amount ?? 0),
      order_payment_status: reg?.payment_status,
      ticket_count: linkedTickets.length,
      linked_tickets: linkedTickets,
      method: p.method,
      amount: p.amount,
      sender_phone: p.sender_phone || "",
      trx_id: p.trx_id || "",
      payment_date: p.payment_date || String(p.created_at).slice(0, 10),
      receipt_no: p.receipt_no ?? null,
      payment_reference: p.payment_reference ?? "",
      screenshot_url: p.screenshot_url ?? null,
      submitted_by_name:
        p.submitted_by_name ?? p.collected_by_name ?? linkedTickets[0]?.participant_name ?? null,
      status: p.status,
      collected_by_user_id: p.collected_by_user_id,
      collected_by_name: p.collected_by_name,
      verified_by_name: p.verified_by_name,
      verified_at: p.verified_at,
      rejection_reason: p.rejection_reason,
      verification_checklist: verifHistory[0]?.checklist_json ?? null,
      verification_history: verifHistory,
      needs_reconciliation: Boolean(p.needs_reconciliation),
      reconciliation_note: p.reconciliation_note || "",
      notes: p.notes,
      created_at: p.created_at,
    };
  });
}

export async function sbVerifyPayment(
  supabase: SupabaseClient,
  actor: AdminSessionUser,
  paymentId: string,
  decision: "VERIFIED" | "REJECTED",
  reason: string,
  checklist?: PaymentVerificationChecklist
): Promise<AdminPaymentRecord> {
  const { error: rpcErr } = await supabase.rpc("admin_verify_payment_atomic", {
    p_payment_id: paymentId,
    p_decision: decision,
    p_reason: reason || "",
    p_checklist: checklist ?? {},
    p_actor_type: actor.role,
    p_actor_id: actor.id,
    p_actor_name: actor.name_bn,
  });

  if (rpcErr) {
    const msg = extractErrorMessage(rpcErr);
    if (msg.includes("PAYMENT_NOT_FOUND")) {
      throw new MockStoreError("NOT_FOUND", "পেমেন্ট রেকর্ডটি পাওয়া যায়নি।", 404);
    }
    if (msg.includes("ALREADY_PROCESSED")) {
      throw new MockStoreError(
        "ALREADY_PROCESSED",
        "এই পেমেন্টটি ইতিপূর্বে যাচাই বা নিষ্পত্তি করা হয়েছে।",
        409
      );
    }
    if (msg.includes("DUPLICATE_TRX_ID")) {
      throw new MockStoreError(
        "DUPLICATE_TRX_ID",
        "এই ট্রানজেকশন আইডি (TrxID) ইতিপূর্বে অন্য অনুমোদিত পেমেন্টে ব্যবহৃত হয়েছে।",
        409
      );
    }
    if (msg.includes("INVENTORY_EXHAUSTED_MANUAL_REFUND")) {
      throw new MockStoreError(
        "INVENTORY_EXHAUSTED_MANUAL_REFUND",
        "রিজার্ভেশন মেয়াদ উত্তীর্ণ হয়েছে এবং ৫০০-টিকিটের কোটা পূর্ণ। অনুগ্রহ করে ম্যানুয়ালি রিফান্ড করুন।",
        409
      );
    }
    throw rpcErr;
  }

  const all = await sbListPayments(supabase, "ALL");
  return all.find((p) => p.id === paymentId)!;
}

export async function sbReverseOrVoidPayment(
  supabase: SupabaseClient,
  actor: AdminSessionUser,
  paymentId: string,
  actionType: "VOID" | "REFUNDED",
  reason: string
): Promise<AdminPaymentRecord> {
  const { data: payment, error } = await supabase
    .from("payments")
    .select("*")
    .eq("id", paymentId)
    .single();
  if (error || !payment) {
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
  const now = new Date().toISOString();
  await supabase
    .from("payments")
    .update({ status: actionType, rejection_reason: reason, updated_at: now })
    .eq("id", paymentId);

  if (payment.method === "CASH" && prevStatus === "VERIFIED") {
    await supabase.from("cash_ledger").insert({
      event_id: payment.event_id,
      collector_user_id: payment.collected_by_user_id || actor.id,
      collector_name_bn: payment.collected_by_name || actor.name_bn,
      payment_id: paymentId,
      entry_type: "REVERSAL",
      amount: -Number(payment.amount || 0),
      notes: `${actionType}: ${reason}`,
    });
  }

  await recalculateSupabaseRegistrationTotals(supabase, payment.registration_id, payment.event_id);

  if (actionType === "REFUNDED" || actionType === "VOID") {
    const { data: regAfter } = await supabase
      .from("registrations")
      .select("paid_amount")
      .eq("id", payment.registration_id)
      .single();
    if (regAfter && Number(regAfter.paid_amount) === 0) {
      await sbUpdateRegistrationStatus(
        supabase,
        actor,
        payment.registration_id,
        actionType === "VOID" ? "VOID" : "REJECTED",
        `${actionType}: ${reason}`
      );
    }
  }

  await supabase.from("audit_logs").insert({
    event_id: payment.event_id,
    actor_type: actor.role,
    actor_id: actor.id,
    action: `PAYMENT_${actionType}`,
    entity_type: "payments",
    entity_id: paymentId,
    details: { previous_status: prevStatus, amount: payment.amount, reason },
  });

  const all = await sbListPayments(supabase, "ALL");
  return all.find((p) => p.id === paymentId)!;
}

export async function sbGetCashLedgerData(
  supabase: SupabaseClient,
  scopeCollectorUserId?: string
): Promise<{
  entries: CashLedgerEntry[];
  handovers: CashHandoverRecord[];
  collectorBalances: CollectorBalanceSummary[];
  is_scoped_to_self?: boolean;
}> {
  const eventId = await getActiveEventIdFromSupabase(supabase);

  let ledgerQuery = supabase
    .from("cash_ledger")
    .select("*")
    .eq("event_id", eventId)
    .order("created_at", { ascending: false });
  let handoverQuery = supabase
    .from("cash_handovers")
    .select("*")
    .eq("event_id", eventId)
    .order("created_at", { ascending: false });

  if (scopeCollectorUserId) {
    ledgerQuery = ledgerQuery.eq("collector_user_id", scopeCollectorUserId);
    handoverQuery = handoverQuery.eq("from_user_id", scopeCollectorUserId);
  }

  const [ledgerRes, handoversRes, paysRes, famsRes, partsRes, invRes, bldsRes] =
    await Promise.all([
      ledgerQuery,
      handoverQuery,
      supabase
        .from("payments")
        .select("id, registration_id, family_id, receipt_no")
        .eq("event_id", eventId),
      supabase
        .from("families")
        .select("id, tracking_code, building_id, custom_building_name")
        .eq("event_id", eventId),
      supabase
        .from("participants")
        .select("id, registration_id, name, member_order, ticket_serial, ticket_code")
        .eq("event_id", eventId)
        .order("member_order", { ascending: true }),
      supabase
        .from("ticket_inventory")
        .select("participant_id, ticket_seq, ticket_code, inventory_status")
        .eq("event_id", eventId),
      supabase
        .from("buildings")
        .select("id, name_bn, is_other")
        .eq("event_id", eventId),
    ]);

  const payMap = new Map((paysRes.data || []).map((p) => [p.id, p]));
  const famMap = new Map((famsRes.data || []).map((f) => [f.id, f]));
  const bldMap = new Map((bldsRes.data || []).map((b) => [b.id, b]));
  const invMap = new Map((invRes.data || []).map((i) => [i.participant_id, i]));

  const partsByReg = new Map<string, PaymentLinkedTicketInfo[]>();
  for (const pt of partsRes.data || []) {
    const arr = partsByReg.get(pt.registration_id) || [];
    const inv = invMap.get(pt.id);
    arr.push({
      participant_id: pt.id,
      participant_name: pt.name,
      ticket_serial: pt.ticket_serial ?? inv?.ticket_seq ?? 0,
      ticket_code: pt.ticket_code ?? inv?.ticket_code ?? null,
      ticket_inventory_status: inv?.inventory_status ?? undefined,
    });
    partsByReg.set(pt.registration_id, arr);
  }

  const entries: CashLedgerEntry[] = (ledgerRes.data || []).map((c) => {
    const pay = c.payment_id ? payMap.get(c.payment_id) : undefined;
    const fam = pay ? famMap.get(pay.family_id) : undefined;
    const linked = pay ? partsByReg.get(pay.registration_id) || [] : [];
    return {
      id: c.id,
      collector_user_id: c.collector_user_id,
      collector_name_bn: c.collector_name_bn,
      payment_id: c.payment_id,
      tracking_code: fam?.tracking_code || "ADJUSTMENT",
      receipt_no: pay?.receipt_no || c.receipt_no || null,
      collection_date: c.collection_date || String(c.created_at).slice(0, 10),
      handover_id: c.handover_id ?? null,
      order_id: pay?.registration_id ?? null,
      building_name_bn: fam
        ? resolveBuildingDisplayName(bldMap, fam.building_id, fam.custom_building_name)
        : "—",
      primary_name: linked[0]?.participant_name || "",
      ticket_count: linked.length,
      linked_tickets: linked,
      created_by_name: c.created_by_name ?? c.collector_name_bn,
      entry_type: c.entry_type,
      amount: c.amount,
      notes: c.notes || "",
      created_at: c.created_at,
    };
  });

  const entryMap = new Map(entries.map((e) => [e.id, e]));
  const handovers: CashHandoverRecord[] = (handoversRes.data || []).map((h) => {
    const linkedIds = Array.isArray(h.linked_collection_ids)
      ? (h.linked_collection_ids as string[])
      : [];
    const ticketCodes = new Set<string>();
    for (const e of entries) {
      if (e.handover_id === h.id || linkedIds.includes(e.id)) {
        for (const lt of e.linked_tickets || []) {
          if (lt.ticket_code) ticketCodes.add(lt.ticket_code);
        }
      }
    }
    for (const cid of linkedIds) {
      const e = entryMap.get(cid);
      if (e) {
        for (const lt of e.linked_tickets || []) {
          if (lt.ticket_code) ticketCodes.add(lt.ticket_code);
        }
      }
    }
    return {
      ...(h as CashHandoverRecord),
      expected_amount: Number(h.expected_amount ?? h.amount),
      variance_amount: Number(h.variance_amount ?? 0),
      variance_reason: h.variance_reason ?? "",
      linked_collection_ids: linkedIds,
      linked_tickets_summary: Array.from(ticketCodes).sort(),
    };
  });

  const map = new Map<string, CollectorBalanceSummary>();
  for (const e of entries) {
    const cur = map.get(e.collector_user_id) || {
      collector_user_id: e.collector_user_id,
      collector_name_bn: e.collector_name_bn,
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
    if (e.entry_type === "ADJUSTMENT") {
      cur.approved_adjustments = (cur.approved_adjustments || 0) + Number(e.amount || 0);
    } else {
      cur.total_collected += Number(e.amount || 0);
    }
    if (!e.handover_id) {
      cur.unreconciled_collected =
        (cur.unreconciled_collected || 0) + Number(e.amount || 0);
      cur.unreconciled_count = (cur.unreconciled_count || 0) + 1;
    }
    map.set(e.collector_user_id, cur);
  }
  for (const h of handovers) {
    const cur = map.get(h.from_user_id) || {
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
    if (h.status === "CONFIRMED") cur.total_handed_over_confirmed += Number(h.amount || 0);
    else if (h.status === "PENDING") cur.pending_handover += Number(h.amount || 0);
    map.set(h.from_user_id, cur);
  }
  for (const v of map.values()) {
    const closing =
      (v.opening_balance || 0) +
      v.total_collected +
      (v.approved_adjustments || 0) -
      v.total_handed_over_confirmed;
    v.cash_in_hand = closing;
    v.closing_balance = closing;
  }

  return {
    entries,
    handovers,
    collectorBalances: Array.from(map.values()),
    is_scoped_to_self: Boolean(scopeCollectorUserId),
  };
}

export async function sbCreateCashHandover(
  supabase: SupabaseClient,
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
): Promise<CashHandoverRecord> {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const { data: rpcId, error: rpcErr } = await supabase.rpc(
    "admin_create_cash_handover_atomic",
    {
      p_event_id: eventId,
      p_from_user_id: actor.id,
      p_from_name_bn: actor.name_bn,
      p_to_name_bn: input.to_name_bn,
      p_actual_amount: input.amount,
      p_variance_reason: input.variance_reason || "",
      p_period_start: input.period_start || null,
      p_period_end: input.period_end || null,
      p_supporting_doc_url: input.supporting_doc_url || null,
      p_notes: input.notes || "",
      p_actor_type: actor.role,
    }
  );

  if (rpcErr) {
    const msg = extractErrorMessage(rpcErr);
    if (msg.includes("PENDING_HANDOVER_EXISTS")) {
      throw new MockStoreError(
        "PENDING_HANDOVER_EXISTS",
        "আপনার একটি হ্যান্ডওভার অনুরোধ ইতিমধ্যেই যাচাইয়ের অপেক্ষায় রয়েছে। সেটি নিষ্পত্তি না হওয়া পর্যন্ত নতুন অনুরোধ পাঠানো যাবে না।",
        409
      );
    }
    if (msg.includes("NO_UNRECONCILED_CASH")) {
      throw new MockStoreError(
        "NO_UNRECONCILED_CASH",
        "আপনার হাতে হ্যান্ডওভার করার মতো কোনো অমীমাংসিত নগদ সংগ্রহ নেই।",
        400
      );
    }
    if (msg.includes("VARIANCE_REASON_REQUIRED")) {
      throw new MockStoreError(
        "VARIANCE_REASON_REQUIRED",
        "প্রত্যাশিত ও প্রকৃত জমার মধ্যে পার্থক্য থাকলে কারণ উল্লেখ করুন।",
        400
      );
    }
    throw rpcErr;
  }

  const all = await sbGetCashLedgerData(supabase, actor.id);
  return all.handovers.find((h) => h.id === rpcId) || all.handovers[0];
}

export async function sbDecideCashHandover(
  supabase: SupabaseClient,
  actor: AdminSessionUser,
  handoverId: string,
  decision: "CONFIRMED" | "REJECTED",
  notes?: string
): Promise<CashHandoverRecord> {
  const { data: rpcId, error: rpcErr } = await supabase.rpc(
    "admin_decide_cash_handover_atomic",
    {
      p_handover_id: handoverId,
      p_decision: decision,
      p_notes: notes || "",
      p_actor_type: actor.role,
      p_actor_id: actor.id,
      p_actor_name: actor.name_bn,
    }
  );

  if (rpcErr) {
    const msg = extractErrorMessage(rpcErr);
    if (msg.includes("HANDOVER_NOT_FOUND")) {
      throw new MockStoreError("NOT_FOUND", "হ্যান্ডওভার রেকর্ড পাওয়া যায়নি।", 404);
    }
    if (msg.includes("ALREADY_DECIDED")) {
      throw new MockStoreError("ALREADY_DECIDED", "এই হ্যান্ডওভারটি ইতিপূর্বে নিষ্পত্তি হয়েছে।", 409);
    }
    if (msg.includes("SELF_CONFIRMATION_FORBIDDEN")) {
      throw new MockStoreError(
        "SELF_CONFIRMATION_FORBIDDEN",
        "নিজের জমা দেওয়া ক্যাশ হ্যান্ডওভার নিজেই অনুমোদন করা যাবে না।",
        403
      );
    }
    throw rpcErr;
  }

  const all = await sbGetCashLedgerData(supabase);
  return all.handovers.find((h) => h.id === (rpcId || handoverId))!;
}

export async function sbCreateCashAdjustment(
  supabase: SupabaseClient,
  actor: AdminSessionUser,
  input: { collector_user_id: string; collector_name_bn?: string; amount: number; notes: string }
): Promise<CashLedgerEntry> {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  let collectorName = input.collector_name_bn || "";
  if (!collectorName) {
    const { data: uRow } = await supabase
      .from("users")
      .select("full_name_bn")
      .eq("id", input.collector_user_id)
      .maybeSingle();
    collectorName = uRow?.full_name_bn || input.collector_user_id;
  }

  const { data: row, error } = await supabase
    .from("cash_ledger")
    .insert({
      event_id: eventId,
      collector_user_id: input.collector_user_id,
      collector_name_bn: collectorName,
      payment_id: null,
      entry_type: "ADJUSTMENT",
      amount: input.amount,
      notes: input.notes,
      created_by_user_id: actor.id,
      created_by_name: actor.name_bn,
    })
    .select("*")
    .single();
  if (error || !row) throw error;

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "CASH_ADJUSTMENT_CREATED",
    entity_type: "cash_ledger",
    entity_id: row.id,
    module: "FINANCE",
    details: {
      receipt_no: row.receipt_no,
      collector_user_id: input.collector_user_id,
      amount: input.amount,
      notes: input.notes,
      actor_name: actor.name_bn,
    },
  });

  const all = await sbGetCashLedgerData(supabase, input.collector_user_id);
  return all.entries.find((e) => e.id === row.id)!;
}

export async function sbListDonations(supabase: SupabaseClient): Promise<DonationRecord[]> {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const { data, error } = await supabase
    .from("donations")
    .select("*")
    .eq("event_id", eventId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []).map((row) => ({
    ...row,
    verification_status: row.verification_status || "VERIFIED",
  })) as DonationRecord[];
}

export async function sbCreateDonation(
  supabase: SupabaseClient,
  actor: AdminSessionUser,
  input: {
    donor_name: string;
    phone?: string;
    address?: string;
    category?: "DONATION" | "SPONSORSHIP";
    method: Exclude<PaymentMethod, "SPONSORED">;
    amount: number;
    reference?: string;
    donation_date?: string;
    supporting_doc_url?: string | null;
    notes?: string;
  }
): Promise<DonationRecord> {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const now = new Date().toISOString();
  const isCash = input.method === "CASH";
  const { data, error } = await supabase
    .from("donations")
    .insert({
      event_id: eventId,
      donor_name: input.donor_name,
      phone: input.phone ?? "",
      address: input.address ?? "",
      category: input.category ?? "DONATION",
      method: input.method,
      amount: input.amount,
      reference: input.reference ?? "",
      donation_date: input.donation_date ?? now.slice(0, 10),
      supporting_doc_url: input.supporting_doc_url ?? null,
      verification_status: isCash ? "VERIFIED" : "PENDING",
      verified_by_name: isCash ? actor.name_bn : null,
      verified_at: isCash ? now : null,
      notes: input.notes ?? "",
      status: "ACTIVE",
      recorded_by_name: actor.name_bn,
    })
    .select("*")
    .single();
  if (error) throw error;

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "DONATION_CREATED",
    entity_type: "donations",
    entity_id: data.id,
    details: {
      module: "FINANCE",
      donor: input.donor_name,
      amount: input.amount,
      method: input.method,
      receipt_no: data.receipt_no || null,
    },
  });
  return data as DonationRecord;
}

export async function sbVerifyDonation(
  supabase: SupabaseClient,
  actor: AdminSessionUser,
  id: string,
  decision: "VERIFIED" | "REJECTED",
  reason?: string
): Promise<DonationRecord> {
  const now = new Date().toISOString();
  const updatePayload: Record<string, unknown> = {
    verification_status: decision,
    verified_by_name: actor.name_bn,
    verified_at: now,
  };
  if (decision === "REJECTED" && reason) {
    updatePayload.void_reason = reason;
  }
  const { data, error } = await supabase
    .from("donations")
    .update(updatePayload)
    .eq("id", id)
    .eq("status", "ACTIVE")
    .select("*")
    .single();
  if (error || !data) throw new MockStoreError("NOT_FOUND", "অনুদান রেকর্ড পাওয়া যায়নি।", 404);

  await supabase.from("audit_logs").insert({
    event_id: data.event_id,
    actor_type: actor.role,
    actor_id: actor.id,
    action: decision === "VERIFIED" ? "DONATION_VERIFIED" : "DONATION_REJECTED",
    entity_type: "donations",
    entity_id: id,
    details: { module: "FINANCE", decision, reason: reason || null },
  });
  return data as DonationRecord;
}

export async function sbVoidDonation(
  supabase: SupabaseClient,
  actor: AdminSessionUser,
  id: string,
  reason: string
): Promise<DonationRecord> {
  const { data, error } = await supabase
    .from("donations")
    .update({ status: "VOID", void_reason: reason })
    .eq("id", id)
    .select("*")
    .single();
  if (error || !data) throw new MockStoreError("NOT_FOUND", "অনুদান রেকর্ড পাওয়া যায়নি।", 404);
  await supabase.from("audit_logs").insert({
    event_id: data.event_id,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "DONATION_VOIDED",
    entity_type: "donations",
    entity_id: id,
    details: { module: "FINANCE", reason },
  });
  return data as DonationRecord;
}

function generateSupabaseCode(prefix: string): string {
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, "");
  const rand = crypto.randomBytes(3).toString("hex").slice(0, 5).toUpperCase();
  return `${prefix}-${datePart}-${rand}`;
}

export async function sbListSponsorships(supabase: SupabaseClient): Promise<SponsorshipRecord[]> {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const [{ data: sponsorships, error }, { data: payments }] = await Promise.all([
    supabase
      .from("sponsorships")
      .select("*")
      .eq("event_id", eventId)
      .order("created_at", { ascending: false }),
    supabase
      .from("sponsorship_payments")
      .select("*")
      .eq("event_id", eventId)
      .order("created_at", { ascending: false }),
  ]);
  if (error) throw error;
  const paymentMap = new Map<string, SponsorshipPaymentRecord[]>();
  for (const pay of (payments || []) as SponsorshipPaymentRecord[]) {
    const list = paymentMap.get(pay.sponsorship_id) || [];
    list.push(pay);
    paymentMap.set(pay.sponsorship_id, list);
  }
  return (sponsorships || []).map((sp) => {
    const spPays = paymentMap.get(sp.id) || [];
    const received = spPays
      .filter((p) => p.verification_status === "VERIFIED")
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const pending = spPays
      .filter((p) => p.verification_status === "PENDING")
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const committed = Number(sp.committed_amount || 0);
    return {
      ...sp,
      received_amount: received,
      outstanding_amount: Math.max(0, committed - received),
      pending_amount: pending,
      payments: spPays,
    } as SponsorshipRecord;
  });
}

export async function sbCreateSponsorship(
  supabase: SupabaseClient,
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
): Promise<SponsorshipRecord> {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const now = new Date().toISOString();
  const code = generateSupabaseCode("SPN");
  const { data, error } = await supabase
    .from("sponsorships")
    .insert({
      event_id: eventId,
      sponsorship_code: code,
      sponsor_name: input.sponsor_name,
      contact_person: input.contact_person ?? "",
      mobile: input.mobile ?? "",
      sponsorship_category: input.sponsorship_category ?? "OTHER",
      committed_amount: input.committed_amount,
      sponsorship_date: input.sponsorship_date || now.slice(0, 10),
      agreement_doc_url: input.agreement_doc_url ?? null,
      remarks: input.remarks ?? "",
      status: "ACTIVE",
      created_by_user_id: actor.id,
      recorded_by_name: actor.name_bn,
    })
    .select("*")
    .single();
  if (error) throw error;
  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "SPONSORSHIP_CREATED",
    entity_type: "sponsorships",
    entity_id: data.id,
    details: {
      module: "FINANCE",
      sponsorship_code: code,
      committed_amount: input.committed_amount,
    },
  });
  return {
    ...(data as SponsorshipRecord),
    received_amount: 0,
    outstanding_amount: input.committed_amount,
    pending_amount: 0,
    payments: [],
  };
}

export async function sbAddSponsorshipPayment(
  supabase: SupabaseClient,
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
): Promise<SponsorshipPaymentRecord> {
  const { data: sp } = await supabase
    .from("sponsorships")
    .select("*")
    .eq("id", sponsorshipId)
    .single();
  if (!sp || sp.status !== "ACTIVE") {
    throw new MockStoreError("NOT_FOUND", "স্পন্সরশিপ পাওয়া যায়নি।", 404);
  }
  const now = new Date().toISOString();
  const isCash = input.method === "CASH";
  const receiptNo = generateSupabaseCode("SPR");
  const { data, error } = await supabase
    .from("sponsorship_payments")
    .insert({
      event_id: sp.event_id,
      sponsorship_id: sponsorshipId,
      receipt_no: receiptNo,
      amount: input.amount,
      method: input.method,
      trx_reference: input.trx_reference ?? "",
      payment_date: input.payment_date || now.slice(0, 10),
      supporting_doc_url: input.supporting_doc_url ?? null,
      verification_status: isCash ? "VERIFIED" : "PENDING",
      received_by_name: actor.name_bn,
      verified_by_name: isCash ? actor.name_bn : null,
      verified_at: isCash ? now : null,
      notes: input.notes ?? "",
    })
    .select("*")
    .single();
  if (error) throw error;
  await supabase.from("audit_logs").insert({
    event_id: sp.event_id,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "SPONSORSHIP_PAYMENT_RECORDED",
    entity_type: "sponsorship_payments",
    entity_id: data.id,
    details: { module: "FINANCE", sponsorship_id: sponsorshipId, receipt_no: receiptNo, amount: input.amount, method: input.method },
  });
  return data as SponsorshipPaymentRecord;
}

export async function sbVerifySponsorshipPayment(
  supabase: SupabaseClient,
  actor: AdminSessionUser,
  paymentId: string,
  decision: "VERIFIED" | "REJECTED",
  reason?: string
): Promise<SponsorshipPaymentRecord> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("sponsorship_payments")
    .update({
      verification_status: decision,
      verified_by_name: actor.name_bn,
      verified_at: now,
      ...(decision === "REJECTED" && reason ? { rejection_reason: reason } : {}),
    })
    .eq("id", paymentId)
    .select("*")
    .single();
  if (error || !data) throw new MockStoreError("NOT_FOUND", "স্পন্সরশিপ পেমেন্ট পাওয়া যায়নি।", 404);
  await supabase.from("audit_logs").insert({
    event_id: data.event_id,
    actor_type: actor.role,
    actor_id: actor.id,
    action: decision === "VERIFIED" ? "SPONSORSHIP_PAYMENT_VERIFIED" : "SPONSORSHIP_PAYMENT_REJECTED",
    entity_type: "sponsorship_payments",
    entity_id: paymentId,
    details: { module: "FINANCE", sponsorship_id: data.sponsorship_id, decision, reason: reason || null },
  });
  return data as SponsorshipPaymentRecord;
}

export async function sbVoidSponsorship(
  supabase: SupabaseClient,
  actor: AdminSessionUser,
  id: string,
  reason: string
): Promise<SponsorshipRecord> {
  const { data, error } = await supabase
    .from("sponsorships")
    .update({ status: "VOID", void_reason: reason })
    .eq("id", id)
    .select("*")
    .single();
  if (error || !data) throw new MockStoreError("NOT_FOUND", "স্পন্সরশিপ পাওয়া যায়নি।", 404);
  await supabase.from("audit_logs").insert({
    event_id: data.event_id,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "SPONSORSHIP_VOIDED",
    entity_type: "sponsorships",
    entity_id: id,
    details: { module: "FINANCE", reason },
  });
  return {
    ...(data as SponsorshipRecord),
    received_amount: 0,
    outstanding_amount: 0,
    pending_amount: 0,
    payments: [],
  };
}

export async function sbListExpenseCategories(
  supabase: SupabaseClient
): Promise<ExpenseCategoryRecord[]> {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const { data, error } = await supabase
    .from("expense_categories")
    .select("*")
    .eq("event_id", eventId)
    .order("sort_order", { ascending: true });
  if (error) throw error;
  return (data || []) as ExpenseCategoryRecord[];
}

export async function sbUpsertExpenseCategory(
  supabase: SupabaseClient,
  actor: AdminSessionUser,
  input: {
    id?: string;
    code: string;
    parent_id?: string | null;
    name_bn: string;
    is_active?: boolean;
    sort_order?: number;
  }
): Promise<ExpenseCategoryRecord> {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  if (input.id) {
    const { data, error } = await supabase
      .from("expense_categories")
      .update({
        code: input.code,
        parent_id: input.parent_id ?? null,
        name_bn: input.name_bn,
        is_active: input.is_active ?? true,
        sort_order: input.sort_order ?? 100,
      })
      .eq("id", input.id)
      .select("*")
      .single();
    if (error || !data) throw new MockStoreError("NOT_FOUND", "খরচের ক্যাটাগরি পাওয়া যায়নি।", 404);
    await supabase.from("audit_logs").insert({
      event_id: eventId,
      actor_type: actor.role,
      actor_id: actor.id,
      action: "EXPENSE_CATEGORY_UPSERTED",
      entity_type: "expense_categories",
      entity_id: data.id,
      details: { module: "FINANCE", code: data.code, name_bn: data.name_bn },
    });
    return data as ExpenseCategoryRecord;
  }
  const { data, error } = await supabase
    .from("expense_categories")
    .insert({
      event_id: eventId,
      code: input.code,
      parent_id: input.parent_id ?? null,
      name_bn: input.name_bn,
      is_active: input.is_active ?? true,
      sort_order: input.sort_order ?? 100,
    })
    .select("*")
    .single();
  if (error) throw error;
  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "EXPENSE_CATEGORY_UPSERTED",
    entity_type: "expense_categories",
    entity_id: data.id,
    details: { module: "FINANCE", code: data.code, name_bn: data.name_bn },
  });
  return data as ExpenseCategoryRecord;
}

export async function sbListExpenses(supabase: SupabaseClient): Promise<ExpenseRecord[]> {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const { data, error } = await supabase
    .from("expenses")
    .select("*")
    .eq("event_id", eventId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []).map((row) => ({
    ...row,
    approval_status: (row.approval_status || "APPROVED") as
      | "PENDING"
      | "APPROVED"
      | "REJECTED"
      | "PAID",
    payment_method: row.payment_method || "CASH",
  })) as ExpenseRecord[];
}

export async function sbCreateExpense(
  supabase: SupabaseClient,
  actor: AdminSessionUser,
  input: {
    category: ExpenseCategory;
    category_id?: string | null;
    subcategory_name?: string;
    title_bn: string;
    amount: number;
    paid_by: string;
    paid_to_vendor?: string;
    payment_method?: string;
    expense_date?: string;
    voucher_no?: string;
    reference_no?: string;
    bill_attachment_url?: string | null;
    notes?: string;
  }
): Promise<ExpenseRecord> {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("expenses")
    .insert({
      event_id: eventId,
      category: input.category,
      category_id: input.category_id ?? null,
      subcategory_name: input.subcategory_name ?? "",
      title_bn: input.title_bn,
      amount: input.amount,
      paid_by: input.paid_by,
      paid_to_vendor: input.paid_to_vendor ?? "",
      payment_method: input.payment_method ?? "CASH",
      expense_date: input.expense_date || now.slice(0, 10),
      voucher_no: input.voucher_no ?? "",
      reference_no: input.reference_no ?? "",
      bill_attachment_url: input.bill_attachment_url ?? null,
      approval_status: "PENDING",
      created_by_user_id: actor.id,
      notes: input.notes ?? "",
      status: "ACTIVE",
      recorded_by_name: actor.name_bn,
    })
    .select("*")
    .single();
  if (error) throw error;

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "EXPENSE_CREATED",
    entity_type: "expenses",
    entity_id: data.id,
    details: { module: "FINANCE", title: input.title_bn, amount: input.amount, expense_code: data.expense_code || null },
  });
  return data as ExpenseRecord;
}

export async function sbDecideExpense(
  supabase: SupabaseClient,
  actor: AdminSessionUser,
  id: string,
  decision: "APPROVED" | "REJECTED" | "PAID",
  reason?: string
): Promise<ExpenseRecord> {
  const { data: exp } = await supabase.from("expenses").select("*").eq("id", id).single();
  if (!exp || exp.status !== "ACTIVE") {
    throw new MockStoreError("NOT_FOUND", "খরচের রেকর্ড পাওয়া যায়নি।", 404);
  }
  const settings = await sbGetFinancialSettings(supabase);
  if (
    (decision === "APPROVED" || decision === "REJECTED") &&
    actor.role !== "SUPER_ADMIN" &&
    !settings.allow_self_expense_approval &&
    exp.created_by_user_id === actor.id
  ) {
    throw new MockStoreError(
      "SELF_APPROVAL_FORBIDDEN",
      "নিজের তৈরি করা খরচ নিজে অনুমোদন বা বাতিল করা যাবে না।",
      403
    );
  }
  if (decision === "PAID" && exp.approval_status !== "APPROVED") {
    throw new MockStoreError("INVALID_STATE", "প্রথমে খরচটি অনুমোদিত (APPROVED) হতে হবে।", 409);
  }
  if (decision === "REJECTED" && (!reason || !reason.trim())) {
    throw new MockStoreError("VALIDATION_ERROR", "বাতিল করার কারণ লিখুন।", 400);
  }
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { approval_status: decision };
  if (decision === "APPROVED" || decision === "REJECTED") {
    patch.approved_by_user_id = actor.id;
    patch.approved_by_name = actor.name_bn;
    patch.approved_at = now;
    if (decision === "REJECTED") patch.rejection_reason = reason!.trim();
  } else if (decision === "PAID") {
    patch.paid_at = now;
  }
  const { data, error } = await supabase
    .from("expenses")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error || !data) throw error;
  await supabase.from("audit_logs").insert({
    event_id: data.event_id,
    actor_type: actor.role,
    actor_id: actor.id,
    action: `EXPENSE_${decision}`,
    entity_type: "expenses",
    entity_id: id,
    details: { module: "FINANCE", decision, reason: reason || null },
  });
  return data as ExpenseRecord;
}

export async function sbVoidExpense(
  supabase: SupabaseClient,
  actor: AdminSessionUser,
  id: string,
  reason: string
): Promise<ExpenseRecord> {
  const { data, error } = await supabase
    .from("expenses")
    .update({ status: "VOID", void_reason: reason })
    .eq("id", id)
    .select("*")
    .single();
  if (error || !data) throw new MockStoreError("NOT_FOUND", "খরচের রেকর্ড পাওয়া যায়নি।", 404);
  await supabase.from("audit_logs").insert({
    event_id: data.event_id,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "EXPENSE_VOIDED",
    entity_type: "expenses",
    entity_id: id,
    details: { module: "FINANCE", reason },
  });
  return data as ExpenseRecord;
}

export async function sbListOtherIncomes(
  supabase: SupabaseClient
): Promise<OtherIncomeRecord[]> {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const { data, error } = await supabase
    .from("other_incomes")
    .select("*")
    .eq("event_id", eventId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []) as OtherIncomeRecord[];
}

export async function sbCreateOtherIncome(
  supabase: SupabaseClient,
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
): Promise<OtherIncomeRecord> {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const now = new Date().toISOString();
  const isCash = input.method === "CASH";
  const incomeCode = generateSupabaseCode("INC");
  const { data, error } = await supabase
    .from("other_incomes")
    .insert({
      event_id: eventId,
      income_code: incomeCode,
      title_bn: input.title_bn,
      source_reference: input.source_reference ?? "",
      amount: input.amount,
      method: input.method,
      trx_reference: input.trx_reference ?? "",
      received_date: input.received_date || now.slice(0, 10),
      verification_status: isCash ? "VERIFIED" : "PENDING",
      verified_by_name: isCash ? actor.name_bn : null,
      verified_at: isCash ? now : null,
      notes: input.notes ?? "",
      status: "ACTIVE",
      created_by_name: actor.name_bn,
    })
    .select("*")
    .single();
  if (error) throw error;
  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "OTHER_INCOME_CREATED",
    entity_type: "other_incomes",
    entity_id: data.id,
    details: { module: "FINANCE", title: input.title_bn, amount: input.amount },
  });
  return data as OtherIncomeRecord;
}

export async function sbVerifyOtherIncome(
  supabase: SupabaseClient,
  actor: AdminSessionUser,
  id: string,
  decision: "VERIFIED" | "REJECTED",
  reason?: string
): Promise<OtherIncomeRecord> {
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    verification_status: decision,
    verified_by_name: actor.name_bn,
    verified_at: now,
  };
  if (decision === "REJECTED" && reason) {
    patch.void_reason = reason;
  }
  const { data, error } = await supabase
    .from("other_incomes")
    .update(patch)
    .eq("id", id)
    .eq("status", "ACTIVE")
    .select("*")
    .single();
  if (error || !data) throw new MockStoreError("NOT_FOUND", "অন্যান্য আয় রেকর্ড পাওয়া যায়নি।", 404);
  await supabase.from("audit_logs").insert({
    event_id: data.event_id,
    actor_type: actor.role,
    actor_id: actor.id,
    action: decision === "VERIFIED" ? "OTHER_INCOME_VERIFIED" : "OTHER_INCOME_REJECTED",
    entity_type: "other_incomes",
    entity_id: id,
    details: { module: "FINANCE", decision, reason: reason || null },
  });
  return data as OtherIncomeRecord;
}

export async function sbVoidOtherIncome(
  supabase: SupabaseClient,
  actor: AdminSessionUser,
  id: string,
  reason: string
): Promise<OtherIncomeRecord> {
  const { data, error } = await supabase
    .from("other_incomes")
    .update({ status: "VOID", void_reason: reason })
    .eq("id", id)
    .select("*")
    .single();
  if (error || !data) throw new MockStoreError("NOT_FOUND", "অন্যান্য আয় রেকর্ড পাওয়া যায়নি।", 404);
  await supabase.from("audit_logs").insert({
    event_id: data.event_id,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "OTHER_INCOME_VOIDED",
    entity_type: "other_incomes",
    entity_id: id,
    details: { module: "FINANCE", reason },
  });
  return data as OtherIncomeRecord;
}

const DEFAULT_FINANCIAL_SETTINGS: FinancialSettingsRecord = {
  enabled_methods: ["CASH", "BKASH_PRA", "NAGAD", "ROCKET", "BANK"],
  bkash_accounts: [{ label: "মূল বিকাশ (পার্সোনাল/মার্চেন্ট)", number: "01711-000000" }],
  nagad_accounts: [{ label: "মূল নগদ", number: "01711-000000" }],
  bank_accounts: [
    {
      bank_name: "ডাচ-বাংলা ব্যাংক",
      account_name: "সবুজবাগ সার্বজনীন দুর্গাপূজা উদযাপন পরিষদ",
      account_no: "0000-00000000",
      branch: "সবুজবাগ",
    },
  ],
  receipt_prefix: "RCP",
  voucher_prefix: "VCH",
  allow_self_expense_approval: false,
  allow_self_handover_confirm: false,
  reporting_start_date: "",
  reporting_end_date: "",
  updated_by_name: null,
  updated_at: undefined,
};

export async function sbGetFinancialSettings(
  supabase: SupabaseClient
): Promise<FinancialSettingsRecord> {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const { data } = await supabase
    .from("financial_settings")
    .select("*")
    .eq("event_id", eventId)
    .maybeSingle();
  if (data) {
    return {
      enabled_methods: data.enabled_methods || DEFAULT_FINANCIAL_SETTINGS.enabled_methods,
      bkash_accounts: data.bkash_accounts || DEFAULT_FINANCIAL_SETTINGS.bkash_accounts,
      nagad_accounts: data.nagad_accounts || DEFAULT_FINANCIAL_SETTINGS.nagad_accounts,
      bank_accounts: data.bank_accounts || DEFAULT_FINANCIAL_SETTINGS.bank_accounts,
      receipt_prefix: data.receipt_prefix || "RCP",
      voucher_prefix: data.voucher_prefix || "VCH",
      allow_self_expense_approval: Boolean(data.allow_self_expense_approval),
      allow_self_handover_confirm: Boolean(data.allow_self_handover_confirm),
      reporting_start_date: data.reporting_start_date || "",
      reporting_end_date: data.reporting_end_date || "",
      updated_by_name: data.updated_by_name || null,
      updated_at: data.updated_at || undefined,
    };
  }
  return {
    ...DEFAULT_FINANCIAL_SETTINGS,
    updated_at: new Date().toISOString(),
  };
}

export async function sbUpdateFinancialSettings(
  supabase: SupabaseClient,
  actor: AdminSessionUser,
  patch: Partial<FinancialSettingsRecord>
): Promise<FinancialSettingsRecord> {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const current = await sbGetFinancialSettings(supabase);
  const now = new Date().toISOString();
  const payload = {
    event_id: eventId,
    enabled_methods: patch.enabled_methods ?? current.enabled_methods,
    bkash_accounts: patch.bkash_accounts ?? current.bkash_accounts,
    nagad_accounts: patch.nagad_accounts ?? current.nagad_accounts,
    bank_accounts: patch.bank_accounts ?? current.bank_accounts,
    receipt_prefix: patch.receipt_prefix ?? current.receipt_prefix,
    voucher_prefix: patch.voucher_prefix ?? current.voucher_prefix,
    allow_self_expense_approval:
      patch.allow_self_expense_approval ?? current.allow_self_expense_approval,
    allow_self_handover_confirm:
      patch.allow_self_handover_confirm ?? current.allow_self_handover_confirm,
    reporting_start_date:
      patch.reporting_start_date !== undefined
        ? patch.reporting_start_date || null
        : current.reporting_start_date || null,
    reporting_end_date:
      patch.reporting_end_date !== undefined
        ? patch.reporting_end_date || null
        : current.reporting_end_date || null,
    updated_by_name: actor.name_bn,
    updated_at: now,
  };
  const { data, error } = await supabase
    .from("financial_settings")
    .upsert(payload, { onConflict: "event_id" })
    .select("*")
    .single();
  if (error) throw error;
  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "FINANCIAL_SETTINGS_UPDATED",
    entity_type: "financial_settings",
    entity_id: data.id,
    details: { module: "FINANCE", ...patch },
  });
  return sbGetFinancialSettings(supabase);
}

export async function sbListAuditLogs(
  supabase: SupabaseClient,
  limit = 100
): Promise<AuditLogRecord[]> {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const { data, error } = await supabase
    .from("audit_logs")
    .select("*")
    .eq("event_id", eventId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;

  return (data || []).map((a) => ({
    id: a.id,
    actor_type: a.actor_type,
    actor_id: a.actor_id,
    actor_name: (a.details?.actor_name as string) || a.actor_type,
    action: a.action,
    entity_type: a.entity_type,
    entity_id: a.entity_id,
    details: a.details || {},
    created_at: a.created_at,
  }));
}

export async function sbGetPaperBookOverview(supabase: SupabaseClient) {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const [booksRes, invRes, partsRes, regsRes, famsRes] = await Promise.all([
    supabase
      .from("ticket_books")
      .select("*")
      .eq("event_id", eventId)
      .order("created_at", { ascending: false }),
    supabase
      .from("ticket_inventory")
      .select("ticket_seq, inventory_status, participant_id, registration_id, cancel_reason")
      .eq("event_id", eventId)
      .order("ticket_seq", { ascending: true }),
    supabase.from("participants").select("id, name, registration_id").eq("event_id", eventId),
    supabase.from("registrations").select("id, family_id").eq("event_id", eventId),
    supabase.from("families").select("id, tracking_code").eq("event_id", eventId),
  ]);

  const partMap = new Map((partsRes.data || []).map((p) => [p.id, p]));
  const regMap = new Map((regsRes.data || []).map((r) => [r.id, r]));
  const famMap = new Map((famsRes.data || []).map((f) => [f.id, f]));

  const rows = invRes.data || [];
  const used = rows.filter(
    (r) => r.inventory_status === "SOLD" || r.inventory_status === "RESERVED"
  );
  const voided = rows.filter((r) => r.inventory_status === "CANCELLED");
  const availCount = rows.filter((r) => r.inventory_status === "AVAILABLE").length;

  const usedOrVoidedSerials = rows
    .filter((r) => r.inventory_status !== "AVAILABLE")
    .map((r) => {
      const p = r.participant_id ? partMap.get(r.participant_id) : null;
      const reg = r.registration_id ? regMap.get(r.registration_id) : null;
      const fam = reg ? famMap.get(reg.family_id) : null;
      return {
        serial_number: r.ticket_seq,
        status: (r.inventory_status === "CANCELLED" ? "VOID" : "ALLOCATED") as
          | "ALLOCATED"
          | "VOID",
        participant_name: p?.name,
        tracking_code: fam?.tracking_code,
        void_reason: r.cancel_reason || undefined,
      };
    });

  return {
    books: (booksRes.data || []) as TicketBookRecord[],
    stats: {
      total: rows.length || 500,
      used: used.length,
      voided: voided.length,
      available: availCount,
    },
    usedOrVoidedSerials,
  };
}

export async function sbCreateTicketBook(
  supabase: SupabaseClient,
  actor: AdminSessionUser,
  input: {
    book_code: string;
    start_serial: number;
    end_serial: number;
    assigned_to_name: string;
    assigned_to_phone?: string;
    notes?: string;
  }
): Promise<TicketBookRecord> {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const { data, error } = await supabase
    .from("ticket_books")
    .insert({
      event_id: eventId,
      book_code: input.book_code,
      start_serial: input.start_serial,
      end_serial: input.end_serial,
      assigned_to_name: input.assigned_to_name,
      assigned_to_phone: input.assigned_to_phone ?? "",
      status: "ISSUED",
      notes: input.notes ?? "",
    })
    .select("*")
    .single();
  if (error) {
    if (extractErrorMessage(error).includes("unique")) {
      throw new MockStoreError("DUPLICATE_BOOK", "বই নম্বরটি ইতিপূর্বে তৈরি করা হয়েছে।", 409);
    }
    throw error;
  }

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "TICKET_BOOK_ISSUED",
    entity_type: "ticket_books",
    entity_id: data.id,
    details: { book_code: input.book_code },
  });
  return data as TicketBookRecord;
}

export async function sbVoidPaperSerial(
  supabase: SupabaseClient,
  actor: AdminSessionUser,
  serialNumber: number,
  reason: string
): Promise<void> {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const { data: inv } = await supabase
    .from("ticket_inventory")
    .select("*")
    .eq("event_id", eventId)
    .eq("ticket_seq", serialNumber)
    .single();
  if (!inv) {
    throw new MockStoreError("NOT_FOUND", "টিকিট সিরিয়ালটি পাওয়া যায়নি।", 404);
  }
  if (inv.participant_id) {
    throw new MockStoreError(
      "SERIAL_ALREADY_ALLOCATED",
      "এই সিরিয়ালটি ইতিমধ্যে নিবন্ধিত অংশগ্রহণকারীর নামে বরাদ্দ হয়েছে।",
      409
    );
  }
  const now = new Date().toISOString();
  await supabase
    .from("ticket_inventory")
    .update({
      inventory_status: "CANCELLED",
      cancelled_at: now,
      cancel_reason: reason,
      updated_at: now,
    })
    .eq("id", inv.id);

  await supabase.from("ticket_lifecycle_logs").insert({
    event_id: eventId,
    ticket_id: inv.id,
    ticket_code: inv.ticket_code,
    previous_status: inv.inventory_status,
    new_status: "CANCELLED",
    actor_type: actor.role,
    actor_id: actor.id,
    actor_name: actor.name_bn,
    reason,
    metadata: { serial_number: serialNumber },
  });
}

export async function sbGetLandingMedia(supabase: SupabaseClient): Promise<{
  hero_cover_url: string;
  gallery_items: GalleryItem[];
}> {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const { data } = await supabase
    .from("event_settings")
    .select("hero_cover_url, gallery_items")
    .eq("event_id", eventId)
    .single();

  return {
    hero_cover_url: data?.hero_cover_url || DEFAULT_SETTINGS.hero_cover_url,
    gallery_items: Array.isArray(data?.gallery_items)
      ? (data.gallery_items as GalleryItem[])
      : DEFAULT_SETTINGS.gallery_items,
  };
}

export async function sbUpdateHeroCover(
  supabase: SupabaseClient,
  actor: AdminSessionUser,
  heroCoverUrl: string | null
) {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const url = heroCoverUrl || DEFAULT_SETTINGS.hero_cover_url;
  await supabase
    .from("event_settings")
    .update({ hero_cover_url: url, updated_at: new Date().toISOString() })
    .eq("event_id", eventId);
  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: heroCoverUrl ? "HERO_COVER_UPDATED" : "HERO_COVER_RESET",
    entity_type: "event_settings",
    details: { hero_cover_url: url },
  });
  return sbGetLandingMedia(supabase);
}

export async function sbAddGalleryItem(
  supabase: SupabaseClient,
  actor: AdminSessionUser,
  item: { image_url: string; title_bn: string; caption_bn: string }
) {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const current = await sbGetLandingMedia(supabase);
  const newItem: GalleryItem = {
    id: `g-${Date.now()}`,
    image_url: item.image_url,
    title_bn: item.title_bn,
    caption_bn: item.caption_bn,
  };
  const next = [newItem, ...current.gallery_items];
  await supabase
    .from("event_settings")
    .update({ gallery_items: next, updated_at: new Date().toISOString() })
    .eq("event_id", eventId);
  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "GALLERY_ITEM_ADDED",
    entity_type: "event_settings",
    details: { title_bn: item.title_bn },
  });
  return sbGetLandingMedia(supabase);
}

export async function sbRemoveGalleryItem(
  supabase: SupabaseClient,
  actor: AdminSessionUser,
  itemId: string
) {
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const current = await sbGetLandingMedia(supabase);
  const next = current.gallery_items.filter((g) => g.id !== itemId);
  await supabase
    .from("event_settings")
    .update({ gallery_items: next, updated_at: new Date().toISOString() })
    .eq("event_id", eventId);
  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "GALLERY_ITEM_REMOVED",
    entity_type: "event_settings",
    details: { item_id: itemId },
  });
  return sbGetLandingMedia(supabase);
}
