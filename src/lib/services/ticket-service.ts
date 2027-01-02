import crypto from "crypto";
import {
  formatCanonicalTicketNumber,
  isValidTicketNumber,
  normalizeBdPhone,
  normalizeTicketNumber,
} from "@/lib/bengali";
import {
  canCancelTicket,
  canReactivateTicket,
  isSuperAdmin,
} from "@/lib/auth/rbac";
import {
  cancelMockTicketSlot,
  findMockTicketByCodeAndPhone,
  generateMockBlankPaperBookTickets,
  getMockPublicDigitalTicketByToken,
  getMockTicketInventoryOverview,
  getMockTicketSlotDetail,
  listMockPrintableTickets,
  listMockPrintHistory,
  listMockQrStickers,
  MockStoreError,
  reactivateMockTicketSlot,
  recordMockPrintBatch,
  recordMockTicketReprint,
  regenerateMockParticipantQrToken,
  releaseMockTicketSlot,
  revokeMockParticipantTicket,
  scanMockTicketInventory,
  sweepExpiredMockReservationsPublic,
  updateMockReservationTtl,
  verifyMockQrToken,
} from "@/lib/mock/store";
import { deriveUnifiedSlotQrToken, hashQrToken } from "@/lib/qr-identity";
import { getActiveEventIdFromSupabase } from "@/lib/services/supabase-helpers";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { extractQrTokenFromInput } from "@/lib/ticket-url";
import type { AdminSessionUser } from "@/types/admin";
import type { InventoryScanResult, TicketSlotDetail } from "@/types/inventory";
import type {
  PrintBatchRecord,
  PrintableTicketData,
  PublicDigitalTicketData,
  PublicTicketDisplayState,
  PublicTicketSearchResult,
  QrStickerItem,
  QrVerificationResult,
  TicketReprintRecord,
} from "@/types/ticket";

function hashToken(raw: string): string {
  return hashQrToken(raw);
}

export async function getPublicDigitalTicketByToken(
  rawToken: string
): Promise<PublicDigitalTicketData> {
  const cleanToken = extractQrTokenFromInput(rawToken);
  if (!cleanToken || cleanToken.length < 16) {
    return {
      status: "INVALID",
      canonical_state: "INVALID",
      message_bn: "অবৈধ টিকিট লিংক! এই QR বা টিকিট কোডটি সঠিক নয়।",
    };
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return getMockPublicDigitalTicketByToken(cleanToken);
  }

  const tokenHash = hashToken(cleanToken);
  let { data, error } = await supabase.rpc("get_public_ticket_by_token_hash", {
    p_token_hash: tokenHash,
  });

  if (!error && (!data || !data.found)) {
    try {
      const eventId = await getActiveEventIdFromSupabase(supabase);
      await syncUnassignedSlotQrTokens(supabase, eventId);
      const retry = await supabase.rpc("get_public_ticket_by_token_hash", {
        p_token_hash: tokenHash,
      });
      data = retry.data;
      error = retry.error;
    } catch {
      // Ignore sync error on fallback lookup
    }
  }

  if (error || !data || !data.found || data.status === "INVALID") {
    return {
      status: "INVALID",
      canonical_state: "INVALID",
      message_bn:
        "দুঃখিত, এই ডিজিটাল টিকিটটি সিস্টেমে পাওয়া যায়নি অথবা লিংকটি মেয়াদোত্তীর্ণ।",
    };
  }

  if (data.status === "AVAILABLE") {
    return {
      status: "AVAILABLE",
      canonical_state: "AVAILABLE",
      can_book: true,
      requires_owner_verification: false,
      message_bn: "টিকিটটি বর্তমানে বিক্রির জন্য উপলব্ধ।",
      public_ticket_id: data.ticket_code || data.public_ticket_id,
      ticket_code: data.ticket_code || undefined,
      ticket_serial: Number(data.ticket_serial ?? 0),
      ticket_inventory_status: "AVAILABLE",
      qr_token: null,
    };
  }

  if (data.status === "BOOKED" || data.status === "PAYMENT_PENDING") {
    const reservedState = data.status as "BOOKED" | "PAYMENT_PENDING";
    return {
      status: reservedState,
      canonical_state: reservedState,
      can_book: false,
      requires_owner_verification: true,
      message_bn:
        reservedState === "PAYMENT_PENDING"
          ? "আপনার টিকিট বুক করা হয়েছে। অনুগ্রহ করে পেমেন্ট সম্পন্ন করুন।"
          : "এই টিকিটটি ইতোমধ্যে বুক করা হয়েছে।",
      public_ticket_id: data.ticket_code || data.public_ticket_id,
      ticket_code: data.ticket_code || undefined,
      ticket_serial: Number(data.ticket_serial ?? 0),
      ticket_inventory_status: "RESERVED",
      booking_status: data.booking_status || "BOOKED",
      payment_status: data.payment_status || "UNPAID",
      reserved_until: data.reserved_until ?? null,
      payment_deadline_at: data.payment_deadline_at ?? data.reserved_until ?? null,
      channel: data.channel || undefined,
      qr_token: null,
    };
  }

  if (
    data.status === "EXPIRED" ||
    data.status === "CANCELLED" ||
    data.status === "REVOKED"
  ) {
    const isExpired = data.status === "EXPIRED";
    const canonical = isExpired ? "EXPIRED" : "CANCELLED";
    return {
      status: canonical,
      canonical_state: canonical,
      can_book: false,
      requires_owner_verification: false,
      message_bn: isExpired
        ? "এই টিকিট বুকিংয়ের মেয়াদোত্তীর্ণ হয়েছে। পুনরায় টিকিট সংগ্রহ করতে রেজিস্ট্রেশন করুন অথবা কমিটির সাথে যোগাযোগ করুন।"
        : "এই টিকিটটি বাতিল করা হয়েছে এবং বর্তমানে ব্যবহারের জন্য বৈধ নয়।",
      ticket_serial: Number(data.ticket_serial ?? 0),
      ticket_code: data.ticket_code || undefined,
      public_ticket_id: data.ticket_code || data.public_ticket_id || undefined,
      ticket_inventory_status: data.ticket_inventory_status || "CANCELLED",
      booking_status: data.booking_status || undefined,
      expired_at: data.expired_at ?? null,
      expiry_reason: data.expiry_reason || "",
      ticket_status: "REVOKED",
      qr_token: null,
    };
  }

  let gateCheckedAt: string | null = data.checked_in_at ?? null;
  if (!gateCheckedAt && data.participant_id) {
    const { data: chk } = await supabase
      .from("event_checkins")
      .select("device_timestamp")
      .eq("participant_id", data.participant_id)
      .eq("check_type", "GATE_ARRIVAL")
      .maybeSingle();
    if (chk?.device_timestamp) {
      gateCheckedAt = chk.device_timestamp;
    }
  }

  return {
    status: "ACTIVE",
    canonical_state: "SOLD",
    can_book: false,
    requires_owner_verification: false,
    message_bn: "এই টিকিটটি ইতোমধ্যে বিক্রি হয়েছে।",
    participant_id: data.participant_id || undefined,
    public_ticket_id:
      data.ticket_number ||
      data.ticket_code ||
      data.public_ticket_id ||
      formatCanonicalTicketNumber(Number(data.ticket_serial)),
    ticket_serial: Number(data.ticket_serial),
    ticket_code: data.ticket_code || undefined,
    ticket_inventory_status: data.ticket_inventory_status || "SOLD",
    reserved_until: data.reserved_until ?? null,
    tracking_code: data.tracking_code,
    name: data.name,
    age_category_label_bn: data.age_category_label_bn,
    fee_snapshot: Number(data.fee_snapshot ?? 0),
    food_preference: data.food_preference,
    tshirt_size: data.tshirt_size,
    channel: data.channel,
    booking_status: data.booking_status || "CONFIRMED",
    payment_deadline_at: data.payment_deadline_at ?? null,
    registration_status: data.registration_status,
    payment_status: data.payment_status,
    due_amount: Number(data.due_amount ?? 0),
    ticket_status: data.ticket_status,
    already_checked_in: Boolean(gateCheckedAt),
    checked_in_at: gateCheckedAt,
    qr_token: cleanToken,
    photo_url: data.photo_status === "APPROVED" ? data.photo_url || null : null,
    photo_status: data.photo_status || "NONE",
    photo_rejection_reason:
      data.photo_status === "REJECTED" ? data.photo_rejection_reason || "" : "",
  };
}

export async function verifyTicketQrToken(
  rawInput: string
): Promise<QrVerificationResult> {
  const trimmedRaw = rawInput.trim();
  const cleanToken = extractQrTokenFromInput(trimmedRaw);
  const isManualCode = isValidTicketNumber(trimmedRaw);

  if (!trimmedRaw || (!isManualCode && !cleanToken)) {
    return {
      valid: false,
      status: "INVALID",
      canonical_state: "INVALID",
      message_bn: "QR টোকেন অথবা ৩ ডিজিটের টিকিট নম্বর (001–500) লিখুন।",
    };
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return verifyMockQrToken(trimmedRaw);
  }

  if (isManualCode) {
    const cleanCode = normalizeTicketNumber(trimmedRaw);
    const eventId = await getActiveEventIdFromSupabase(supabase);
    try {
      await supabase.rpc("sweep_expired_ticket_reservations", {
        p_event_id: eventId,
      });
    } catch {
      // ignore if RPC not yet deployed
    }
    const { data: inv } = await supabase
      .from("ticket_inventory")
      .select("*")
      .eq("event_id", eventId)
      .eq("ticket_code", cleanCode)
      .maybeSingle();
    if (!inv) {
      return {
        valid: false,
        status: "INVALID",
        canonical_state: "INVALID",
        message_bn: `অবৈধ Ticket ID (${cleanCode})! এটি অনুমোদিত ৫০০ টিকিটের তালিকায় নেই।`,
      };
    }
    if (inv.inventory_status === "AVAILABLE") {
      return {
        valid: true,
        status: "AVAILABLE",
        canonical_state: "AVAILABLE",
        ticket_code: inv.ticket_code,
        ticket_serial: inv.ticket_seq,
        can_book: true,
        message_bn: "টিকিটটি বর্তমানে বিক্রির জন্য উপলব্ধ।",
      };
    }
    const [{ data: reg }, { data: part }] = await Promise.all([
      inv.registration_id
        ? supabase.from("registrations").select("*").eq("id", inv.registration_id).maybeSingle()
        : Promise.resolve({ data: null }),
      inv.participant_id
        ? supabase.from("participants").select("*").eq("id", inv.participant_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    const family =
      part?.family_id
        ? (await supabase.from("families").select("tracking_code").eq("id", part.family_id).maybeSingle()).data
        : null;

    if (
      inv.inventory_status === "CANCELLED" ||
      reg?.registration_status === "VOID" ||
      reg?.registration_status === "REJECTED"
    ) {
      const isExp = reg?.booking_status === "EXPIRED" || Boolean(reg?.expiry_reason);
      return {
        valid: false,
        status: isExp ? "EXPIRED" : "CANCELLED",
        canonical_state: isExp ? "EXPIRED" : "CANCELLED",
        ticket_code: inv.ticket_code,
        ticket_serial: inv.ticket_seq,
        booking_status: reg?.booking_status ?? null,
        can_book: false,
        message_bn: isExp
          ? "এই টিকিট বুকিংয়ের মেয়াদোত্তীর্ণ হয়েছে।"
          : "এই টিকিটটি বাতিল করা হয়েছে এবং বর্তমানে ব্যবহারের জন্য বৈধ নয়।",
      };
    }

    const isPendingReserve =
      inv.inventory_status === "RESERVED" ||
      (reg && reg.payment_status !== "PAID" && reg.payment_status !== "FREE");
    const isPaymentPending = Boolean(
      reg &&
        (reg.payment_status === "PENDING_VERIFICATION" ||
          reg.payment_status === "PARTIAL" ||
          reg.payment_status === "REJECTED" ||
          reg.booking_status === "PENDING_VERIFICATION" ||
          (reg.payment_status === "UNPAID" &&
            Boolean(reg.payment_deadline_at) &&
            (reg.channel === "ONLINE_SELF" || reg.channel === "ONLINE")))
    );
    const participantPayload = part
      ? {
          participant_id: part.id,
          name: part.name,
          ticket_serial: inv.ticket_seq,
          ticket_code: inv.ticket_code,
          ticket_inventory_status: inv.inventory_status,
          tracking_code: family?.tracking_code || "",
          channel: reg?.channel || "ONLINE_SELF",
          age_category_label_bn: part.age_category_label_bn || "",
          food_preference: part.food_preference || "আমিষ",
          tshirt_size: part.tshirt_size || "NONE",
          registration_status: reg?.registration_status || "PENDING",
          payment_status: reg?.payment_status,
        }
      : undefined;

    if (isPendingReserve) {
      const reservedSt = isPaymentPending ? "PAYMENT_PENDING" : "BOOKED";
      return {
        valid: false,
        status: reservedSt,
        canonical_state: reservedSt,
        ticket_code: inv.ticket_code,
        ticket_serial: inv.ticket_seq,
        booking_status: reg?.booking_status || "BOOKED",
        payment_deadline_at: reg?.payment_deadline_at ?? inv.reserved_until ?? null,
        can_book: false,
        message_bn:
          reservedSt === "PAYMENT_PENDING"
            ? "আপনার টিকিট বুক করা হয়েছে। অনুগ্রহ করে পেমেন্ট সম্পন্ন করুন।"
            : "এই টিকিটটি ইতোমধ্যে বুক করা হয়েছে।",
        participant: participantPayload,
      };
    }

    return {
      valid: true,
      status: "ACTIVE",
      canonical_state: "SOLD",
      ticket_code: inv.ticket_code,
      ticket_serial: inv.ticket_seq,
      booking_status: reg?.booking_status || "CONFIRMED",
      can_book: false,
      message_bn: "এই টিকিটটি ইতোমধ্যে বিক্রি হয়েছে। (বৈধ ডিজিটাল টিকিট)",
      participant: participantPayload,
    };
  }

  const ticket = await getPublicDigitalTicketByToken(cleanToken);
  if (ticket.status === "INVALID") {
    return {
      valid: false,
      status: "INVALID",
      canonical_state: "INVALID",
      message_bn: ticket.message_bn || "অবৈধ বা ভুয়া QR কোড!",
    };
  }
  if (ticket.status === "AVAILABLE") {
    return {
      valid: true,
      status: "AVAILABLE",
      canonical_state: "AVAILABLE",
      ticket_code: ticket.ticket_code,
      ticket_serial: ticket.ticket_serial,
      can_book: true,
      message_bn: ticket.message_bn || "টিকিটটি বর্তমানে বিক্রির জন্য উপলব্ধ।",
    };
  }
  if (ticket.status === "BOOKED" || ticket.status === "PAYMENT_PENDING") {
    return {
      valid: false,
      status: ticket.status,
      canonical_state: ticket.status,
      ticket_code: ticket.ticket_code,
      ticket_serial: ticket.ticket_serial,
      booking_status: ticket.booking_status ?? null,
      payment_deadline_at: ticket.payment_deadline_at ?? null,
      can_book: false,
      message_bn: ticket.message_bn || "এই টিকিটটি ইতোমধ্যে বুক করা হয়েছে।",
    };
  }
  if (
    ticket.status === "CANCELLED" ||
    ticket.status === "EXPIRED" ||
    ticket.status === "REVOKED"
  ) {
    const canonical = ticket.status === "EXPIRED" ? "EXPIRED" : "CANCELLED";
    return {
      valid: false,
      status: canonical,
      canonical_state: canonical,
      ticket_code: ticket.ticket_code,
      ticket_serial: ticket.ticket_serial,
      booking_status: ticket.booking_status ?? null,
      can_book: false,
      message_bn:
        ticket.message_bn ||
        "সতর্কতা: এই টিকিট ও QR কোড বাতিল (REVOKED/VOID) করা হয়েছে!",
    };
  }

  return {
    valid: true,
    status: "ACTIVE",
    canonical_state: "SOLD",
    ticket_code: ticket.ticket_code,
    ticket_serial: ticket.ticket_serial,
    booking_status: ticket.booking_status ?? "CONFIRMED",
    can_book: false,
    message_bn: "এই টিকিটটি ইতোমধ্যে বিক্রি হয়েছে। (বৈধ ডিজিটাল টিকিট)",
    participant: {
      participant_id: ticket.participant_id || "",
      name: ticket.name || "",
      ticket_serial: ticket.ticket_serial || 0,
      ticket_code: ticket.ticket_code,
      ticket_inventory_status: ticket.ticket_inventory_status,
      tracking_code: ticket.tracking_code || "",
      channel: ticket.channel || "ONLINE_SELF",
      age_category_label_bn: ticket.age_category_label_bn || "",
      food_preference: ticket.food_preference || "আমিষ",
      tshirt_size: ticket.tshirt_size || "NONE",
      registration_status: ticket.registration_status || "CONFIRMED",
      payment_status: ticket.payment_status,
    },
  };
}

export async function regenerateParticipantQrToken(
  actor: AdminSessionUser,
  participantId: string,
  reason: string
): Promise<{ qr_token: string; ticket_serial: number; participant_id: string }> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return regenerateMockParticipantQrToken(actor, participantId, reason);
  }

  const { data: ticketRow, error: tErr } = await supabase
    .from("tickets")
    .select("id, event_id, ticket_serial, channel, status, public_ticket_code")
    .eq("participant_id", participantId)
    .single();

  if (tErr || !ticketRow) {
    throw new MockStoreError("NOT_FOUND", "টিকিটটি পাওয়া যায়নি।", 404);
  }
  if (
    !ticketRow.public_ticket_code &&
    (ticketRow.channel === "OFFLINE_BOOK" || ticketRow.ticket_serial > 500)
  ) {
    throw new MockStoreError(
      "PAPER_BOOK_NO_QR",
      "লিগ্যাসি পেপার বুক টিকিটে ডিজিটাল QR কোড প্রযোজ্য নয়।",
      400
    );
  }
  if (ticketRow.status !== "ACTIVE") {
    throw new MockStoreError(
      "TICKET_REVOKED",
      "বাতিলকৃত টিকিটের QR কোড পুনরায় তৈরি করা যাবে না।",
      400
    );
  }

  const now = new Date().toISOString();
  const { data: invRow } = await supabase
    .from("ticket_inventory")
    .select("id, ticket_code, qr_key_version")
    .eq("participant_id", participantId)
    .maybeSingle();

  const nextVersion = (invRow?.qr_key_version ?? 1) + 1;
  const newSecret = invRow
    ? deriveUnifiedSlotQrToken(ticketRow.event_id, invRow.ticket_code, nextVersion)
    : `SSDP27.${crypto.randomBytes(24).toString("base64url")}`;
  const newHash = hashToken(newSecret);

  const { error: uErr } = await supabase
    .from("qr_tokens")
    .upsert(
      {
        event_id: ticketRow.event_id,
        ticket_id: ticketRow.id,
        participant_id: participantId,
        token_hash: newHash,
        token_value: newSecret,
        status: "ACTIVE",
        revoked_at: null,
        regenerated_at: now,
        regenerated_by_user_id: actor.id,
      },
      { onConflict: "participant_id" }
    );
  if (uErr) throw uErr;

  if (invRow) {
    await supabase
      .from("ticket_inventory")
      .update({
        qr_token_hash: newHash,
        qr_key_version: nextVersion,
        updated_at: now,
      })
      .eq("id", invRow.id);
  }

  await supabase.from("audit_logs").insert({
    event_id: ticketRow.event_id,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "TICKET_QR_REGENERATED",
    entity_type: "qr_tokens",
    entity_id: ticketRow.id,
    details: {
      participant_id: participantId,
      ticket_serial: ticketRow.ticket_serial,
      reason,
      actor_name: actor.name_bn,
    },
  });

  return {
    qr_token: newSecret,
    ticket_serial: ticketRow.ticket_serial,
    participant_id: participantId,
  };
}

export async function getTicketInventoryOverview(includeFinance = false) {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return getMockTicketInventoryOverview(includeFinance);
  }

  const eventId = await getActiveEventIdFromSupabase(supabase);
  await supabase.rpc("sweep_expired_ticket_reservations", { p_event_id: eventId });

  const [invRes, settingsRes, partRes, regRes, famRes, logsRes] = await Promise.all([
    supabase
      .from("ticket_inventory")
      .select("*")
      .eq("event_id", eventId)
      .order("ticket_seq", { ascending: true }),
    supabase
      .from("event_settings")
      .select("reservation_ttl_minutes")
      .eq("event_id", eventId)
      .single(),
    supabase
      .from("participants")
      .select("id, name, phone, registration_id")
      .eq("event_id", eventId),
    supabase
      .from("registrations")
      .select(
        "id, family_id, payment_status, booking_status, payment_deadline_at, created_by_name"
      )
      .eq("event_id", eventId),
    supabase.from("families").select("id, tracking_code").eq("event_id", eventId),
    supabase
      .from("ticket_lifecycle_logs")
      .select("*")
      .eq("event_id", eventId)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  if (invRes.error) throw invRes.error;
  const invRows = invRes.data || [];
  const partMap = new Map((partRes.data || []).map((p) => [p.id, p]));
  const regMap = new Map((regRes.data || []).map((r) => [r.id, r]));
  const famMap = new Map((famRes.data || []).map((f) => [f.id, f]));

  const items = invRows.map((inv) => {
    const p = inv.participant_id ? partMap.get(inv.participant_id) : null;
    const reg = inv.registration_id ? regMap.get(inv.registration_id) : null;
    const fam = reg ? famMap.get(reg.family_id) : null;
    return {
      ...inv,
      participant_name: p?.name ?? null,
      participant_phone: includeFinance && p ? p.phone : null,
      tracking_code: fam?.tracking_code ?? null,
      booking_status: reg?.booking_status ?? null,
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
      reservation_ttl_minutes: settingsRes.data?.reservation_ttl_minutes ?? 2880,
    },
    items,
    recent_logs: logsRes.data || [],
  };
}

export async function scanAdminTicketQrOrCode(
  actor: AdminSessionUser,
  rawInput: string,
  includeFinance = false
): Promise<InventoryScanResult> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return scanMockTicketInventory(actor, rawInput, includeFinance);
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      found: false,
      scan_state: "INVALID",
      can_sell: false,
      message_bn: "QR টোকেন অথবা Ticket ID লিখুন / স্ক্যান করুন।",
    };
  }

  const eventId = await getActiveEventIdFromSupabase(supabase);
  await syncUnassignedSlotQrTokens(supabase, eventId);

  const extractedToken = extractQrTokenFromInput(trimmed);
  const isToken = extractedToken.startsWith("SSDP27.") || trimmed.includes("/ticket/");
  const tokenHash = isToken ? hashToken(extractedToken) : null;
  if (!isToken && !isValidTicketNumber(trimmed)) {
    return {
      found: false,
      scan_state: "INVALID",
      can_sell: false,
      message_bn: "অবৈধ টিকিট নম্বর! শুধুমাত্র ৩ ডিজিটের বৈধ নম্বর (001–500) অথবা QR স্ক্যান ব্যবহার করুন।",
    };
  }
  const ticketCode = !isToken ? normalizeTicketNumber(trimmed) : null;

  const { data, error } = await supabase.rpc("admin_scan_ticket_inventory", {
    p_event_id: eventId,
    p_token_hash: tokenHash,
    p_ticket_code: ticketCode,
  });

  if (error || !data || !data.found) {
    return {
      found: false,
      scan_state: "INVALID",
      can_sell: false,
      message_bn: "অবৈধ QR বা Ticket ID! কেন্দ্রীয় ৫০০ ইনভেন্টরিতে পাওয়া যায়নি।",
    };
  }

  if (data.scan_state === "REVOKED") {
    await supabase.from("audit_logs").insert({
      event_id: eventId,
      actor_type: actor.role,
      actor_id: actor.id.startsWith("env-") ? null : actor.id,
      action: "REVOKED_QR_SCAN_ATTEMPT",
      entity_type: "qr_tokens",
      details: { actor_name: actor.name_bn },
    });
    return {
      found: true,
      scan_state: "REVOKED",
      can_sell: false,
      message_bn: "সতর্কতা: এই QR স্টিকারটি বাতিল (REVOKED) করা হয়েছে!",
    };
  }

  const code = String(data.ticket_code || "");
  let msg = `${code} বিক্রয়ের জন্য খালি আছে — পেপার বুক নিবন্ধন শুরু করুন।`;
  if (data.scan_state === "SOLD") {
    msg = `${code} ইতিমধ্যেই বিক্রিত (SOLD)! নতুন করে বিক্রি করা যাবে না।`;
  } else if (data.scan_state === "CANCELLED") {
    msg = `${code} বর্তমানে বাতিল (CANCELLED) অবস্থায় রয়েছে।`;
  } else if (data.scan_state === "PAYMENT_PENDING") {
    msg = `${code}-এর পেমেন্ট অনুমোদনের অপেক্ষায় — ডুপ্লিকেট বিক্রি নিষিদ্ধ!`;
  } else if (data.scan_state === "BOOKED") {
    msg = `${code} ইতিমধ্যে সংরক্ষিত (BOOKED) — বর্তমানে বিক্রি করা যাবে না।`;
  }

  return {
    found: true,
    scan_state: data.scan_state,
    can_sell: data.scan_state === "AVAILABLE",
    message_bn: msg,
    ticket_code: code,
    ticket_seq: Number(data.ticket_seq),
    inventory_status: data.inventory_status,
    qr_key_version: Number(data.qr_key_version ?? 1),
    sales_channel: data.sales_channel ?? null,
    reserved_at: data.reserved_at ?? null,
    reserved_until: data.reserved_until ?? null,
    sold_at: data.sold_at ?? null,
    registration_id: data.registration_id ?? null,
    tracking_code: data.tracking_code ?? null,
    booking_status: data.booking_status ?? null,
    payment_status: includeFinance ? data.payment_status ?? null : null,
    total_amount: includeFinance ? data.total_amount ?? null : null,
    paid_amount: includeFinance ? data.paid_amount ?? null : null,
    due_amount: includeFinance ? data.due_amount ?? null : null,
    participant_name: data.participant_name ?? null,
    participant_phone: includeFinance ? data.participant_phone ?? null : null,
  };
}

export async function getTicketSlotDetail(
  rawTicketCode: string,
  includeFinance = false
): Promise<TicketSlotDetail | null> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return getMockTicketSlotDetail(rawTicketCode, includeFinance);
  }

  const cleanCode = normalizeTicketNumber(rawTicketCode);
  if (!isValidTicketNumber(cleanCode)) return null;
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const { data: slot } = await supabase
    .from("ticket_inventory")
    .select("*")
    .eq("event_id", eventId)
    .eq("ticket_code", cleanCode)
    .maybeSingle();

  if (!slot) return null;

  const [partRes, regRes, logsRes] = await Promise.all([
    slot.participant_id
      ? supabase.from("participants").select("*").eq("id", slot.participant_id).maybeSingle()
      : Promise.resolve({ data: null }),
    slot.registration_id
      ? supabase.from("registrations").select("*").eq("id", slot.registration_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("ticket_lifecycle_logs")
      .select("*")
      .eq("ticket_id", slot.id)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  const part = partRes.data;
  const reg = regRes.data;
  const [famRes, payRes] = await Promise.all([
    reg
      ? supabase.from("families").select("tracking_code, custom_building_name").eq("id", reg.family_id).maybeSingle()
      : Promise.resolve({ data: null }),
    includeFinance && reg
      ? supabase.from("payments").select("id, method, amount, status, trx_id, submitted_by_name, verified_by_name, created_at").eq("registration_id", reg.id).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  return {
    slot: {
      ...slot,
      booking_status: reg?.booking_status ?? null,
      payment_deadline_at: reg?.payment_deadline_at ?? slot.reserved_until ?? null,
      tracking_code: famRes.data?.tracking_code ?? null,
      participant_name: part?.name ?? null,
      participant_phone: includeFinance && part ? part.phone : null,
      participant_age_label: part?.age_category_label_bn ?? null,
      food_preference: part?.food_preference ?? null,
      building_name_bn: famRes.data?.custom_building_name || null,
      created_by_name: reg?.created_by_name ?? null,
      payment_status: includeFinance && reg ? reg.payment_status : null,
      total_amount: includeFinance && reg ? reg.total_amount : null,
      paid_amount: includeFinance && reg ? reg.paid_amount : null,
      due_amount: includeFinance && reg ? reg.due_amount : null,
    },
    payments: (payRes.data || []) as TicketSlotDetail["payments"],
    lifecycle_logs: (logsRes.data || []) as TicketSlotDetail["lifecycle_logs"],
  };
}

export async function releaseTicketSlot(
  actor: AdminSessionUser,
  rawTicketCode: string,
  reason: string
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return releaseMockTicketSlot(actor, rawTicketCode, reason);
  }

  const cleanCode = normalizeTicketNumber(rawTicketCode);
  if (!isValidTicketNumber(cleanCode)) {
    throw new MockStoreError(
      "VALIDATION_ERROR",
      "সঠিক ৩ ডিজিটের টিকিট নম্বর (001–500) দিন।",
      400
    );
  }
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const { data, error } = await supabase.rpc("admin_release_ticket_slot", {
    p_event_id: eventId,
    p_ticket_code: cleanCode,
    p_reason: reason.trim(),
    p_actor_id: actor.id,
    p_actor_name: actor.name_bn,
  });

  if (error) {
    const msg = String(error.message || "");
    if (msg.includes("RELEASE_REASON_REQUIRED")) {
      throw new MockStoreError(
        "VALIDATION_ERROR",
        "টিকিট রিলিজ করার সুনির্দিষ্ট কারণ (কমপক্ষে ৩ অক্ষর) লিখুন।",
        400
      );
    }
    if (msg.includes("TICKET_NOT_FOUND")) {
      throw new MockStoreError("NOT_FOUND", "টিকিটটি খুঁজে পাওয়া যায়নি।", 404);
    }
    if (msg.includes("TICKET_ALREADY_SOLD")) {
      throw new MockStoreError(
        "TICKET_ALREADY_SOLD",
        "বিক্রিত (SOLD) টিকিট রিলিজ করা যাবে না।",
        409
      );
    }
    if (msg.includes("TICKET_ALREADY_AVAILABLE")) {
      throw new MockStoreError(
        "TICKET_ALREADY_AVAILABLE",
        "এই টিকিটটি ইতিমধ্যেই খালি (AVAILABLE) রয়েছে।",
        409
      );
    }
    if (msg.includes("TICKET_ALREADY_PAID")) {
      throw new MockStoreError(
        "TICKET_ALREADY_PAID",
        "পরিশোধিত (PAID) নিবন্ধনের টিকিট সরাসরি রিলিজ করা যাবে না।",
        409
      );
    }
    if (msg.includes("TICKET_NOT_RELEASABLE")) {
      throw new MockStoreError(
        "TICKET_NOT_RELEASABLE",
        "টিকিটের বর্তমান অবস্থা রিলিজের জন্য উপযুক্ত নয়।",
        409
      );
    }
    throw error;
  }

  return data as {
    released: boolean;
    ticket_code: string;
    previous_status: string;
    new_status: string;
    tracking_code: string | null;
    preserved_payment_count: number;
  };
}

export async function reactivateTicketSlot(
  actor: AdminSessionUser,
  rawTicketCode: string,
  reason: string,
  idempotencyKey?: string
) {
  if (actor.role === "HISHAB") {
    throw new MockStoreError(
      "FORBIDDEN",
      "হিসাব (Hishab) রোল থেকে বাতিল টিকিট পুনরায় সক্রিয় করা কঠোরভাবে নিষিদ্ধ।",
      403
    );
  }
  if (!isSuperAdmin(actor) && !canReactivateTicket(actor)) {
    throw new MockStoreError(
      "FORBIDDEN",
      "বাতিল টিকিট পুনরায় সক্রিয় করার অনুমতি আপনার নেই।",
      403
    );
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return reactivateMockTicketSlot(actor, rawTicketCode, reason, idempotencyKey);
  }

  const cleanCode = normalizeTicketNumber(rawTicketCode);
  if (!isValidTicketNumber(cleanCode)) {
    throw new MockStoreError(
      "VALIDATION_ERROR",
      "সঠিক ৩ ডিজিটের টিকিট নম্বর (001–500) দিন।",
      400
    );
  }

  const eventId = await getActiveEventIdFromSupabase(supabase);
  const { data, error } = await supabase.rpc("admin_reactivate_ticket_slot", {
    p_event_id: eventId,
    p_ticket_code: cleanCode,
    p_reason: reason.trim(),
    p_actor_id: actor.id,
    p_actor_role: actor.role,
    p_actor_name: actor.name_bn,
    p_idempotency_key: idempotencyKey?.trim() || null,
  });

  if (error) {
    const msg = String(error.message || "");
    if (msg.includes("HISHAB_FORBIDDEN_REACTIVATE") || msg.includes("FORBIDDEN_TICKET_REACTIVATE")) {
      throw new MockStoreError(
        "FORBIDDEN",
        "বাতিল টিকিট পুনরায় সক্রিয় করার অনুমতি আপনার নেই।",
        403
      );
    }
    if (msg.includes("REACTIVATION_REASON_REQUIRED")) {
      throw new MockStoreError(
        "VALIDATION_ERROR",
        "পুনরায় সক্রিয় করার সুনির্দিষ্ট কারণ (কমপক্ষে ৩ অক্ষর) লিখুন।",
        400
      );
    }
    if (msg.includes("TICKET_NOT_FOUND")) {
      throw new MockStoreError("NOT_FOUND", "টিকিটটি খুঁজে পাওয়া যায়নি।", 404);
    }
    if (msg.includes("TICKET_ALREADY_AVAILABLE")) {
      throw new MockStoreError(
        "TICKET_ALREADY_AVAILABLE",
        "এই টিকিটটি ইতিমধ্যেই সক্রিয় ও খালি (AVAILABLE) রয়েছে।",
        409
      );
    }
    if (msg.includes("TICKET_SOLD_CANNOT_REACTIVATE")) {
      throw new MockStoreError(
        "TICKET_SOLD_CANNOT_REACTIVATE",
        "বিক্রিত (SOLD) টিকিট পুনরায় সক্রিয় করা যাবে না। কেবল CANCELLED টিকিটই সক্রিয় করা যায়।",
        409
      );
    }
    if (msg.includes("TICKET_NOT_CANCELLED")) {
      throw new MockStoreError(
        "TICKET_NOT_CANCELLED",
        "টিকিটটি CANCELLED অবস্থায় নেই। কেবল CANCELLED টিকিটই পুনরায় সক্রিয় করা যাবে।",
        409
      );
    }
    if (msg.includes("PAYMENT_RECONCILIATION_REQUIRED")) {
      throw new MockStoreError(
        "PAYMENT_RECONCILIATION_REQUIRED",
        "এই বাতিল টিকিটের সাথে যাচাইকৃত বা অপেক্ষমাণ পেমেন্ট/অর্থের ইতিহাস রয়েছে। পেমেন্ট সমন্বয় ছাড়া সরাসরি AVAILABLE করা যাবে না।",
        409
      );
    }
    if (msg.includes("ACTIVE_REGISTRATION_CONFLICT") || msg.includes("INVENTORY_SLOT_CONFLICT")) {
      throw new MockStoreError(
        "ACTIVE_REGISTRATION_CONFLICT",
        "এই টিকিটের সাথে সক্রিয় নিবন্ধন বা ইনভেন্টরি কনফ্লিক্ট রয়েছে।",
        409
      );
    }
    if (
      error.code === "PGRST202" ||
      msg.includes("Could not find the function") ||
      msg.includes("admin_reactivate_ticket_slot")
    ) {
      throw new MockStoreError(
        "MIGRATION_REQUIRED",
        "ডাটাবেজে 031 মাইগ্রেশন (031_ticket_reactivation_and_rbac.sql) এখনো চালানো হয়নি। অনুগ্রহ করে Supabase SQL Editor-এ 031 মাইগ্রেশন রান করুন।",
        500
      );
    }
    console.error("[reactivateTicketSlot] Supabase RPC error:", error);
    throw new MockStoreError(
      "REACTIVATION_DB_ERROR",
      `টিকিট রিয়্যাক্টিভেট করতে ডাটাবেজ ত্রুটি হয়েছে (${error.code || "DB"}: ${msg})।`,
      500
    );
  }

  return data as {
    reactivated: boolean;
    idempotent_replay: boolean;
    ticket_uuid: string;
    ticket_number: string;
    ticket_code: string;
    previous_status: string;
    new_status: string;
    tracking_code: string | null;
    preserved_payment_count: number;
  };
}

export async function cancelTicketSlot(
  actor: AdminSessionUser,
  rawTicketCode: string,
  reason: string
) {
  if (actor.role === "HISHAB") {
    throw new MockStoreError(
      "FORBIDDEN",
      "হিসাব (Hishab) রোল থেকে কোনো টিকিট বাতিল করা কঠোরভাবে নিষিদ্ধ।",
      403
    );
  }
  if (!isSuperAdmin(actor) && !canCancelTicket(actor)) {
    throw new MockStoreError(
      "FORBIDDEN",
      "টিকিট বাতিল করার অনুমতি আপনার নেই।",
      403
    );
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return cancelMockTicketSlot(actor, rawTicketCode, reason);
  }

  const cleanCode = normalizeTicketNumber(rawTicketCode);
  if (!isValidTicketNumber(cleanCode)) {
    throw new MockStoreError(
      "VALIDATION_ERROR",
      "সঠিক ৩ ডিজিটের টিকিট নম্বর (001–500) দিন।",
      400
    );
  }

  const eventId = await getActiveEventIdFromSupabase(supabase);
  const { data, error } = await supabase.rpc("admin_cancel_ticket_slot", {
    p_event_id: eventId,
    p_ticket_code: cleanCode,
    p_reason: reason.trim(),
    p_actor_id: actor.id,
    p_actor_role: actor.role,
    p_actor_name: actor.name_bn,
  });

  if (error) {
    const msg = String(error.message || "");
    if (msg.includes("HISHAB_FORBIDDEN_CANCEL") || msg.includes("FORBIDDEN_TICKET_CANCEL")) {
      throw new MockStoreError("FORBIDDEN", "টিকিট বাতিল করার অনুমতি আপনার নেই।", 403);
    }
    if (msg.includes("TICKET_NOT_FOUND")) {
      throw new MockStoreError("NOT_FOUND", "টিকিটটি খুঁজে পাওয়া যায়নি।", 404);
    }
    if (msg.includes("TICKET_ALREADY_CANCELLED")) {
      throw new MockStoreError(
        "TICKET_ALREADY_CANCELLED",
        "এই টিকিটটি ইতিমধ্যেই বাতিল (CANCELLED) অবস্থায় রয়েছে।",
        409
      );
    }
    if (msg.includes("TICKET_ALREADY_AVAILABLE")) {
      throw new MockStoreError(
        "TICKET_ALREADY_AVAILABLE",
        "খালি (AVAILABLE) টিকিট বাতিল করার প্রয়োজন নেই।",
        409
      );
    }
    if (
      error.code === "PGRST202" ||
      msg.includes("Could not find the function") ||
      msg.includes("admin_cancel_ticket_slot")
    ) {
      throw new MockStoreError(
        "MIGRATION_REQUIRED",
        "ডাটাবেজে 031 মাইগ্রেশন (031_ticket_reactivation_and_rbac.sql) এখনো চালানো হয়নি। অনুগ্রহ করে Supabase SQL Editor-এ 031 মাইগ্রেশন রান করুন।",
        500
      );
    }
    console.error("[cancelTicketSlot] Supabase RPC error:", error);
    throw new MockStoreError(
      "CANCEL_DB_ERROR",
      `টিকিট বাতিল করতে ডাটাবেজ ত্রুটি হয়েছে (${error.code || "DB"}: ${msg})।`,
      500
    );
  }

  return data as {
    cancelled: boolean;
    ticket_uuid: string;
    ticket_number: string;
    ticket_code: string;
    previous_status: string;
    new_status: string;
    tracking_code: string | null;
    preserved_payment_count: number;
  };
}

export async function sweepExpiredReservations(actor: AdminSessionUser) {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return sweepExpiredMockReservationsPublic(actor);
  }

  const eventId = await getActiveEventIdFromSupabase(supabase);
  const { data, error } = await supabase.rpc("sweep_expired_ticket_reservations", {
    p_event_id: eventId,
  });
  if (error) throw error;

  const released = Number(data ?? 0);
  if (released > 0) {
    await supabase.from("audit_logs").insert({
      event_id: eventId,
      actor_type: actor.role,
      actor_id: actor.id,
      action: "RESERVATIONS_SWEPT",
      entity_type: "ticket_inventory",
      details: { released_count: released, actor_name: actor.name_bn },
    });
  }

  return {
    released_count: released,
    expired_registration_ids: [],
  };
}

export async function updateReservationTtl(
  actor: AdminSessionUser,
  ttlMinutes: number
): Promise<number> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return updateMockReservationTtl(actor, ttlMinutes);
  }

  if (!Number.isInteger(ttlMinutes) || ttlMinutes < 5 || ttlMinutes > 1440) {
    throw new MockStoreError(
      "INVALID_TTL",
      "রিজার্ভেশন সময় ৫ থেকে ১৪৪০ মিনিটের মধ্যে হতে হবে।",
      400
    );
  }

  const eventId = await getActiveEventIdFromSupabase(supabase);
  const { error } = await supabase
    .from("event_settings")
    .update({ reservation_ttl_minutes: ttlMinutes, updated_at: new Date().toISOString() })
    .eq("event_id", eventId);
  if (error) throw error;

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "RESERVATION_TTL_UPDATED",
    entity_type: "event_settings",
    details: { reservation_ttl_minutes: ttlMinutes, actor_name: actor.name_bn },
  });

  return ttlMinutes;
}

export async function listPrintableTickets(filters?: {
  serialFrom?: number;
  serialTo?: number;
  channel?: string;
  paymentStatus?: string;
}): Promise<PrintableTicketData[]> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return listMockPrintableTickets(filters);
  }

  const eventId = await getActiveEventIdFromSupabase(supabase);
  const [regsRes, famsRes, partsRes, tixRes, qrRes, invRes] = await Promise.all([
    supabase.from("registrations").select("*").eq("event_id", eventId),
    supabase.from("families").select("*").eq("event_id", eventId),
    supabase.from("participants").select("*").eq("event_id", eventId),
    supabase.from("tickets").select("*").eq("event_id", eventId),
    supabase.from("qr_tokens").select("*").eq("event_id", eventId),
    supabase.from("ticket_inventory").select("*").eq("event_id", eventId),
  ]);

  const regMap = new Map((regsRes.data || []).map((r) => [r.id, r]));
  const famMap = new Map((famsRes.data || []).map((f) => [f.id, f]));
  const tixMap = new Map((tixRes.data || []).map((t) => [t.participant_id, t]));
  const qrMap = new Map((qrRes.data || []).map((q) => [q.participant_id, q]));
  const invMap = new Map((invRes.data || []).map((i) => [i.participant_id, i]));

  const out: PrintableTicketData[] = [];
  for (const p of partsRes.data || []) {
    const reg = regMap.get(p.registration_id);
    const fam = famMap.get(p.family_id);
    if (!reg || !fam) continue;
    if (reg.registration_status === "REJECTED" || reg.registration_status === "VOID") {
      continue;
    }
    const serial = p.ticket_serial ?? 0;
    if (serial <= 0) continue;
    if (filters?.serialFrom && serial < filters.serialFrom) continue;
    if (filters?.serialTo && serial > filters.serialTo) continue;
    if (filters?.channel && filters.channel !== "ALL" && reg.channel !== filters.channel) {
      continue;
    }
    if (
      filters?.paymentStatus &&
      filters.paymentStatus !== "ALL" &&
      reg.payment_status !== filters.paymentStatus
    ) {
      continue;
    }

    const t = tixMap.get(p.id);
    const q = qrMap.get(p.id);
    const inv = invMap.get(p.id);
    const isPaperBook = !p.ticket_code && (reg.channel === "OFFLINE_BOOK" || serial > 500);

    out.push({
      participant_id: p.id,
      registration_id: reg.id,
      tracking_code: fam.tracking_code,
      ticket_serial: serial,
      ticket_code: p.ticket_code ?? inv?.ticket_code ?? undefined,
      ticket_inventory_status: inv?.inventory_status ?? undefined,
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
      special_needs: p.special_needs || "",
      remarks: p.remarks || "",
      qr_token: isPaperBook ? null : q?.token_value ?? null,
      ticket_status: t?.status === "REVOKED" ? "REVOKED" : "ACTIVE",
    });
  }

  return out.sort((a, b) => a.ticket_serial - b.ticket_serial);
}

export function generateBlankPaperBookTickets(
  fromSerial: number,
  toSerial: number
): PrintableTicketData[] {
  return generateMockBlankPaperBookTickets(fromSerial, toSerial);
}

export async function listPrintHistory(): Promise<{
  batches: PrintBatchRecord[];
  reprints: TicketReprintRecord[];
}> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return listMockPrintHistory();
  }

  const eventId = await getActiveEventIdFromSupabase(supabase);
  const [batchesRes, reprintsRes, partsRes] = await Promise.all([
    supabase
      .from("print_batches")
      .select("*")
      .eq("event_id", eventId)
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("ticket_reprints")
      .select("*")
      .eq("event_id", eventId)
      .order("created_at", { ascending: false })
      .limit(40),
    supabase.from("participants").select("id, name").eq("event_id", eventId),
  ]);

  const partMap = new Map((partsRes.data || []).map((p) => [p.id, p.name]));

  return {
    batches: (batchesRes.data || []) as PrintBatchRecord[],
    reprints: (reprintsRes.data || []).map((r) => ({
      id: r.id,
      participant_id: r.participant_id,
      participant_name: partMap.get(r.participant_id) || "",
      ticket_serial: r.ticket_serial,
      reason: r.reason,
      reprinted_by_name: r.reprinted_by_name,
      created_at: r.created_at,
    })),
  };
}

export async function recordPrintBatch(
  actor: AdminSessionUser,
  input: Parameters<typeof recordMockPrintBatch>[1]
): Promise<PrintBatchRecord> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return recordMockPrintBatch(actor, input);
  }

  const eventId = await getActiveEventIdFromSupabase(supabase);
  const { data, error } = await supabase
    .from("print_batches")
    .insert({
      event_id: eventId,
      batch_type: input.batch_type,
      serial_start: input.serial_start,
      serial_end: input.serial_end,
      filter_channel: input.filter_channel,
      filter_payment_status: input.filter_payment_status,
      ticket_count: input.ticket_count,
      printed_by_user_id: actor.id,
      printed_by_name: actor.name_bn,
      notes: input.notes,
    })
    .select("*")
    .single();
  if (error) throw error;

  if (
    (input.batch_type === "QR_STICKER_SHEET" || input.batch_type === "DIGITAL_BULK") &&
    input.serial_start !== null &&
    input.serial_end !== null
  ) {
    await supabase.rpc("admin_increment_ticket_print_counts", {
      p_event_id: eventId,
      p_seq_start: input.serial_start,
      p_seq_end: input.serial_end,
    });
  }

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "PRINT_BATCH_RECORDED",
    entity_type: "print_batches",
    entity_id: data.id,
    details: { ...input, actor_name: actor.name_bn },
  });

  return data as PrintBatchRecord;
}

export async function syncUnassignedSlotQrTokens(
  supabase: NonNullable<ReturnType<typeof getSupabaseServerClient>>,
  eventId: string
): Promise<void> {
  const { data: missing, error } = await supabase
    .from("ticket_inventory")
    .select("id, event_id, ticket_seq, ticket_code, qr_key_version, qr_token_value")
    .eq("event_id", eventId)
    .eq("inventory_status", "AVAILABLE")
    .is("qr_token_value", null)
    .limit(500);

  // Gracefully ignore if migration 021 (qr_token_value) hasn't been applied yet
  if (error || !missing || missing.length === 0) return;

  const updates = missing.map((row) => {
    const token = deriveUnifiedSlotQrToken(
      eventId,
      row.ticket_code,
      row.qr_key_version ?? 1
    );
    return {
      id: row.id,
      event_id: row.event_id,
      ticket_seq: row.ticket_seq,
      ticket_code: row.ticket_code,
      qr_token_value: token,
      qr_token_hash: hashToken(token),
    };
  });

  await supabase
    .from("ticket_inventory")
    .upsert(updates, { onConflict: "id" });
}

export async function listQrStickers(filters?: {
  seqFrom?: number;
  seqTo?: number;
  status?: string;
}): Promise<QrStickerItem[]> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return listMockQrStickers(filters);
  }

  const eventId = await getActiveEventIdFromSupabase(supabase);
  await supabase.rpc("sweep_expired_ticket_reservations", { p_event_id: eventId });
  await syncUnassignedSlotQrTokens(supabase, eventId);

  let q = supabase
    .from("ticket_inventory")
    .select("*")
    .eq("event_id", eventId)
    .order("ticket_seq", { ascending: true });
  if (filters?.seqFrom) q = q.gte("ticket_seq", filters.seqFrom);
  if (filters?.seqTo) q = q.lte("ticket_seq", filters.seqTo);
  if (filters?.status && filters.status !== "ALL") {
    q = q.eq("inventory_status", filters.status);
  }

  const [invRes, partRes, regRes, famRes, qrRes] = await Promise.all([
    q,
    supabase.from("participants").select("id, name, registration_id").eq("event_id", eventId),
    supabase.from("registrations").select("id, family_id").eq("event_id", eventId),
    supabase.from("families").select("id, tracking_code").eq("event_id", eventId),
    supabase
      .from("qr_tokens")
      .select("participant_id, token_value, status")
      .eq("event_id", eventId)
      .eq("status", "ACTIVE"),
  ]);

  if (invRes.error) throw invRes.error;
  const partMap = new Map((partRes.data || []).map((p) => [p.id, p]));
  const regMap = new Map((regRes.data || []).map((r) => [r.id, r]));
  const famMap = new Map((famRes.data || []).map((f) => [f.id, f]));
  const qrMap = new Map((qrRes.data || []).map((qRow) => [qRow.participant_id, qRow.token_value]));

  return (invRes.data || []).map((inv) => {
    const p = inv.participant_id ? partMap.get(inv.participant_id) : null;
    const reg = inv.registration_id ? regMap.get(inv.registration_id) : null;
    const fam = reg ? famMap.get(reg.family_id) : null;
    const existingToken = inv.participant_id ? qrMap.get(inv.participant_id) : undefined;
    const qrToken =
      existingToken ||
      inv.qr_token_value ||
      deriveUnifiedSlotQrToken(eventId, inv.ticket_code, inv.qr_key_version ?? 1);

    return {
      ticket_seq: inv.ticket_seq,
      ticket_code: inv.ticket_code,
      inventory_status: inv.inventory_status,
      sales_channel: inv.sales_channel ?? null,
      participant_name: p?.name ?? null,
      tracking_code: fam?.tracking_code ?? null,
      qr_token: qrToken,
      qr_key_version: inv.qr_key_version ?? 1,
      print_count: inv.print_count ?? 0,
      last_printed_at: inv.last_printed_at ?? null,
    };
  });
}

export async function recordTicketReprint(
  actor: AdminSessionUser,
  participantId: string,
  reason: string
): Promise<{ reprint: TicketReprintRecord }> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return recordMockTicketReprint(actor, participantId, reason);
  }

  const { data: part, error: pErr } = await supabase
    .from("participants")
    .select("id, event_id, name, ticket_serial")
    .eq("id", participantId)
    .single();
  if (pErr || !part) {
    throw new MockStoreError("NOT_FOUND", "অংশগ্রহণকারী পাওয়া যায়নি।", 404);
  }

  const now = new Date().toISOString();
  const { data: reprintRow, error } = await supabase
    .from("ticket_reprints")
    .insert({
      event_id: part.event_id,
      participant_id: part.id,
      ticket_serial: part.ticket_serial ?? 0,
      reason,
      reprinted_by_user_id: actor.id,
      reprinted_by_name: actor.name_bn,
    })
    .select("*")
    .single();
  if (error) throw error;

  const { data: invRow } = await supabase
    .from("ticket_inventory")
    .select("id, print_count")
    .eq("participant_id", part.id)
    .single();
  if (invRow) {
    await supabase
      .from("ticket_inventory")
      .update({
        print_count: (invRow.print_count ?? 0) + 1,
        last_printed_at: now,
        updated_at: now,
      })
      .eq("id", invRow.id);
  }

  await supabase.from("audit_logs").insert({
    event_id: part.event_id,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "TICKET_REPRINTED",
    entity_type: "ticket_reprints",
    entity_id: reprintRow.id,
    details: { participant_id: part.id, reason, actor_name: actor.name_bn },
  });

  return {
    reprint: {
      id: reprintRow.id,
      participant_id: part.id,
      participant_name: part.name,
      ticket_serial: reprintRow.ticket_serial,
      reason: reprintRow.reason,
      reprinted_by_name: reprintRow.reprinted_by_name,
      created_at: reprintRow.created_at,
    },
  };
}

export async function revokeParticipantTicket(
  actor: AdminSessionUser,
  participantId: string,
  reason: string
): Promise<void> {
  if (actor.role === "HISHAB") {
    throw new MockStoreError(
      "FORBIDDEN",
      "হিসাব (Hishab) রোল থেকে টিকিট বাতিল করা কঠোরভাবে নিষিদ্ধ।",
      403
    );
  }
  if (!isSuperAdmin(actor) && !canCancelTicket(actor)) {
    throw new MockStoreError(
      "FORBIDDEN",
      "টিকিট বাতিল করার অনুমতি আপনার নেই।",
      403
    );
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    revokeMockParticipantTicket(actor, participantId, reason);
    return;
  }

  const { data: part } = await supabase
    .from("participants")
    .select("id, event_id, registration_id, ticket_serial, ticket_code")
    .eq("id", participantId)
    .single();
  if (!part) {
    throw new MockStoreError("NOT_FOUND", "টিকিট পাওয়া যায়নি।", 404);
  }

  const now = new Date().toISOString();
  const { data: oldQrs } = await supabase
    .from("qr_tokens")
    .select("id")
    .eq("participant_id", participantId);

  await Promise.all([
    supabase
      .from("tickets")
      .update({ status: "REVOKED", public_ticket_code: null, revoked_reason: reason, revoked_at: now })
      .eq("participant_id", participantId),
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

  const { data: inv } = await supabase
    .from("ticket_inventory")
    .select("id, ticket_code, inventory_status")
    .eq("participant_id", participantId)
    .single();
  if (inv && (inv.inventory_status === "RESERVED" || inv.inventory_status === "SOLD")) {
    await supabase
      .from("ticket_inventory")
      .update({
        inventory_status: "CANCELLED",
        cancelled_at: now,
        cancel_reason: reason,
        reserved_until: null,
        updated_at: now,
      })
      .eq("id", inv.id);

    await supabase.from("ticket_lifecycle_logs").insert({
      event_id: part.event_id,
      ticket_id: inv.id,
      ticket_code: inv.ticket_code,
      previous_status: inv.inventory_status,
      new_status: "CANCELLED",
      actor_type: actor.role,
      actor_id: actor.id,
      actor_name: actor.name_bn,
      reason,
      metadata: { participant_id: participantId, registration_id: part.registration_id },
    });
  }

  await supabase.from("audit_logs").insert({
    event_id: part.event_id,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "TICKET_REVOKED",
    entity_type: "tickets",
    entity_id: part.id,
    details: { participant_id: participantId, reason, actor_name: actor.name_bn },
  });
}

export function resolvePublicTicketDisplayState(
  ticket: PublicDigitalTicketData
): {
  display_state: PublicTicketDisplayState;
  canonical_state: "AVAILABLE" | "BOOKED" | "PAYMENT_PENDING" | "SOLD" | "CANCELLED" | "EXPIRED" | "INVALID";
  status_label_bn: string;
} {
  if (ticket.status === "INVALID" || ticket.canonical_state === "INVALID") {
    return {
      display_state: "INVALID",
      canonical_state: "INVALID",
      status_label_bn: "অবৈধ টিকিট (Invalid)",
    };
  }
  if (ticket.status === "AVAILABLE" || ticket.canonical_state === "AVAILABLE") {
    return {
      display_state: "AVAILABLE",
      canonical_state: "AVAILABLE",
      status_label_bn: "উপলব্ধ (AVAILABLE)",
    };
  }
  if (ticket.status === "EXPIRED" || ticket.canonical_state === "EXPIRED") {
    return {
      display_state: "EXPIRED",
      canonical_state: "EXPIRED",
      status_label_bn: "মেয়াদোত্তীর্ণ (EXPIRED)",
    };
  }
  if (
    ticket.status === "CANCELLED" ||
    ticket.status === "REVOKED" ||
    ticket.canonical_state === "CANCELLED" ||
    ticket.ticket_status === "REVOKED" ||
    ticket.registration_status === "VOID" ||
    ticket.registration_status === "REJECTED" ||
    ticket.ticket_inventory_status === "CANCELLED"
  ) {
    return {
      display_state: "CANCELLED",
      canonical_state: "CANCELLED",
      status_label_bn: "বাতিলকৃত (CANCELLED)",
    };
  }
  if (ticket.status === "BOOKED" || ticket.canonical_state === "BOOKED") {
    return {
      display_state: "BOOKED",
      canonical_state: "BOOKED",
      status_label_bn: "বুক করা হয়েছে (BOOKED)",
    };
  }
  if (
    ticket.status === "PAYMENT_PENDING" ||
    ticket.canonical_state === "PAYMENT_PENDING"
  ) {
    return {
      display_state: "PAYMENT_PENDING",
      canonical_state: "PAYMENT_PENDING",
      status_label_bn: "পেমেন্ট অপেক্ষমাণ (PAYMENT PENDING)",
    };
  }
  if (ticket.already_checked_in) {
    return {
      display_state: "CHECKED_IN",
      canonical_state: "SOLD",
      status_label_bn: "চেক-ইন সম্পন্ন (Already Checked-in)",
    };
  }
  const isPaid =
    ticket.payment_status === "PAID" || ticket.payment_status === "FREE";
  if (ticket.ticket_inventory_status === "RESERVED" && !isPaid) {
    return {
      display_state: "PAYMENT_PENDING",
      canonical_state: "PAYMENT_PENDING",
      status_label_bn: "পেমেন্ট অপেক্ষমাণ (PAYMENT PENDING)",
    };
  }
  if (!isPaid) {
    return {
      display_state: "PAYMENT_PENDING",
      canonical_state: "PAYMENT_PENDING",
      status_label_bn: "পেমেন্ট অপেক্ষমাণ (PAYMENT PENDING)",
    };
  }
  return {
    display_state: "ASSIGNED",
    canonical_state: "SOLD",
    status_label_bn: "বিক্রিত / নিশ্চিতকৃত (SOLD)",
  };
}

export function toPublicTicketSearchResult(
  ticket: PublicDigitalTicketData,
  options?: { ownerVerified?: boolean }
): PublicTicketSearchResult | null {
  if (ticket.status === "INVALID") return null;
  const ownerVerified = Boolean(options?.ownerVerified);
  const { display_state, canonical_state, status_label_bn } =
    resolvePublicTicketDisplayState(ticket);
  const serial = Number(ticket.ticket_serial ?? 0);
  const ticketId =
    ticket.ticket_code ||
    ticket.public_ticket_id ||
    formatCanonicalTicketNumber(serial);

  // Protect PII strictly for unverified QR scans on AVAILABLE / BOOKED / PAYMENT_PENDING / CANCELLED / EXPIRED
  const isProtectedNonSold =
    canonical_state === "AVAILABLE" ||
    canonical_state === "CANCELLED" ||
    canonical_state === "EXPIRED" ||
    ((canonical_state === "BOOKED" || canonical_state === "PAYMENT_PENDING") &&
      !ownerVerified);

  return {
    found: true,
    display_state,
    canonical_state,
    status_label_bn,
    message_bn: ticket.message_bn || status_label_bn,
    ticket_id: ticketId,
    ticket_serial: serial,
    participant_name: isProtectedNonSold ? "" : ticket.name || "অতিথি",
    age_category_label_bn: isProtectedNonSold
      ? ""
      : ticket.age_category_label_bn || "",
    food_preference: isProtectedNonSold
      ? "আমিষ"
      : ticket.food_preference || "আমিষ",
    tshirt_size: isProtectedNonSold ? "NONE" : ticket.tshirt_size || "NONE",
    registration_status: ticket.registration_status || "PENDING",
    payment_status: ticket.payment_status || "UNPAID",
    booking_status: ticket.booking_status ?? null,
    payment_deadline_at: ticket.payment_deadline_at ?? ticket.reserved_until ?? null,
    can_book: canonical_state === "AVAILABLE",
    requires_owner_verification:
      (canonical_state === "BOOKED" || canonical_state === "PAYMENT_PENDING") &&
      !ownerVerified,
    ticket_inventory_status: ticket.ticket_inventory_status,
    ticket_status: ticket.ticket_status || "ACTIVE",
    already_checked_in: isProtectedNonSold ? false : Boolean(ticket.already_checked_in),
    checked_in_at: isProtectedNonSold ? null : ticket.checked_in_at ?? null,
    due_amount: isProtectedNonSold ? 0 : Number(ticket.due_amount ?? 0),
    fee_snapshot: isProtectedNonSold ? 0 : Number(ticket.fee_snapshot ?? 0),
    qr_token:
      isProtectedNonSold || display_state === "CANCELLED" || display_state === "EXPIRED"
        ? null
        : ticket.qr_token ?? null,
    photo_url: isProtectedNonSold ? null : ticket.photo_url ?? null,
    photo_status: isProtectedNonSold ? "NONE" : ticket.photo_status ?? "NONE",
  };
}

export async function searchPublicTicketByIdAndPhone(
  rawTicketId: string,
  rawMobile: string
): Promise<PublicTicketSearchResult | null> {
  const cleanCode = normalizeTicketNumber(rawTicketId);
  if (!isValidTicketNumber(cleanCode)) {
    return null;
  }
  const cleanMobile = normalizeBdPhone(rawMobile);
  const supabase = getSupabaseServerClient();

  if (!supabase) {
    const raw = findMockTicketByCodeAndPhone(cleanCode, cleanMobile);
    return raw ? toPublicTicketSearchResult(raw, { ownerVerified: true }) : null;
  }

  const eventId = await getActiveEventIdFromSupabase(supabase);
  try {
    await supabase.rpc("sweep_expired_ticket_reservations", {
      p_event_id: eventId,
    });
  } catch {
    // ignore if RPC missing
  }

  const { data: inv } = await supabase
    .from("ticket_inventory")
    .select("*")
    .eq("event_id", eventId)
    .eq("ticket_code", cleanCode)
    .neq("inventory_status", "AVAILABLE")
    .maybeSingle();

  let partQuery = supabase
    .from("participants")
    .select("*")
    .eq("event_id", eventId);

  if (inv?.participant_id) {
    partQuery = partQuery.eq("id", inv.participant_id);
  } else {
    partQuery = partQuery.eq("ticket_code", cleanCode);
  }

  const { data: part } = await partQuery.maybeSingle();
  if (!part) return null;

  const [{ data: reg }, { data: family }, { data: tick }, { data: qr }, { data: chk }] =
    await Promise.all([
      supabase.from("registrations").select("*").eq("id", part.registration_id).single(),
      supabase.from("families").select("id, tracking_code, primary_phone").eq("id", part.family_id).single(),
      supabase.from("tickets").select("status").eq("participant_id", part.id).maybeSingle(),
      supabase.from("qr_tokens").select("token_value, status").eq("participant_id", part.id).maybeSingle(),
      supabase
        .from("event_checkins")
        .select("device_timestamp")
        .eq("participant_id", part.id)
        .eq("check_type", "GATE_ARRIVAL")
        .maybeSingle(),
    ]);

  if (!reg || !family) return null;

  const partPhone = normalizeBdPhone(part.phone || "");
  const famPhone = normalizeBdPhone(family.primary_phone || "");
  if (partPhone !== cleanMobile && famPhone !== cleanMobile) {
    return null;
  }

  const isRevoked =
    tick?.status === "REVOKED" ||
    reg.registration_status === "VOID" ||
    reg.registration_status === "REJECTED" ||
    inv?.inventory_status === "CANCELLED";

  const isExpired = isRevoked && (reg.booking_status === "EXPIRED" || Boolean(reg.expiry_reason));
  const isPaid = reg.payment_status === "PAID" || reg.payment_status === "FREE";
  const isPaymentPending =
    !isPaid &&
    (reg.payment_status === "PENDING_VERIFICATION" ||
      reg.payment_status === "PARTIAL" ||
      reg.payment_status === "REJECTED" ||
      reg.booking_status === "PENDING_VERIFICATION" ||
      (reg.payment_status === "UNPAID" &&
        Boolean(reg.payment_deadline_at) &&
        (reg.channel === "ONLINE_SELF" || reg.channel === "ONLINE")));

  const digitalData: PublicDigitalTicketData = isRevoked
    ? {
        status: isExpired ? "EXPIRED" : "CANCELLED",
        canonical_state: isExpired ? "EXPIRED" : "CANCELLED",
        message_bn: isExpired
          ? "এই টিকিট বুকিংয়ের মেয়াদোত্তীর্ণ হয়েছে।"
          : "এই টিকিটটি বাতিল বা ভয়েড করা হয়েছে। প্রয়োজনে আয়োজক কমিটির সাথে যোগাযোগ করুন।",
        ticket_serial: part.ticket_serial ?? inv?.ticket_seq ?? 0,
        ticket_code: cleanCode,
        public_ticket_id: cleanCode,
        name: part.name,
        registration_status: reg.registration_status,
        payment_status: reg.payment_status,
        ticket_inventory_status: inv?.inventory_status,
        ticket_status: "REVOKED",
        already_checked_in: false,
        checked_in_at: null,
        qr_token: null,
      }
    : {
        status: isPaid ? "ACTIVE" : isPaymentPending ? "PAYMENT_PENDING" : "BOOKED",
        canonical_state: isPaid ? "SOLD" : isPaymentPending ? "PAYMENT_PENDING" : "BOOKED",
        message_bn: isPaid
          ? "এই টিকিটটি ইতোমধ্যে বিক্রি হয়েছে।"
          : isPaymentPending
            ? "আপনার টিকিট বুক করা হয়েছে। অনুগ্রহ করে পেমেন্ট সম্পন্ন করুন।"
            : "এই টিকিটটি ইতোমধ্যে বুক করা হয়েছে।",
        participant_id: part.id,
        public_ticket_id: cleanCode,
        ticket_serial: part.ticket_serial ?? inv?.ticket_seq ?? 0,
        ticket_code: cleanCode,
        ticket_inventory_status: inv?.inventory_status,
        reserved_until: inv?.reserved_until ?? null,
        booking_status: reg.booking_status || undefined,
        payment_deadline_at: reg.payment_deadline_at ?? inv?.reserved_until ?? null,
        tracking_code: family.tracking_code,
        name: part.name,
        age_category_label_bn: part.age_category_label_bn,
        fee_snapshot: Number(part.fee_snapshot ?? 0),
        food_preference: part.food_preference,
        tshirt_size: part.tshirt_size,
        channel: reg.channel,
        registration_status: reg.registration_status,
        payment_status: reg.payment_status,
        due_amount: Number(reg.due_amount ?? 0),
        ticket_status: tick?.status === "REVOKED" ? "REVOKED" : "ACTIVE",
        already_checked_in: Boolean(chk?.device_timestamp),
        checked_in_at: chk?.device_timestamp ?? null,
        qr_token: qr?.status === "ACTIVE" ? qr.token_value : null,
        photo_url: part.photo_status === "APPROVED" ? part.photo_url : null,
        photo_status: part.photo_status || "NONE",
      };

  return toPublicTicketSearchResult(digitalData, { ownerVerified: true });
}

export async function verifyPublicTicketByQr(rawToken: string): Promise<{
  valid: boolean;
  ticket: PublicTicketSearchResult | null;
  message_bn: string;
}> {
  const cleanToken = extractQrTokenFromInput(rawToken);
  if (!cleanToken || cleanToken.length < 16) {
    return {
      valid: false,
      ticket: null,
      message_bn: "দুঃখিত! QR Code টি সঠিক নয় অথবা টিকিটটি খুঁজে পাওয়া যায়নি।",
    };
  }

  const raw = await getPublicDigitalTicketByToken(cleanToken);
  if (raw.status === "INVALID") {
    return {
      valid: false,
      ticket: null,
      message_bn: "দুঃখিত! QR Code টি সঠিক নয় অথবা টিকিটটি খুঁজে পাওয়া যায়নি।",
    };
  }

  const mapped = toPublicTicketSearchResult(raw, { ownerVerified: false });
  if (!mapped) {
    return {
      valid: false,
      ticket: null,
      message_bn: "দুঃখিত! QR Code টি সঠিক নয় অথবা টিকিটটি খুঁজে পাওয়া যায়নি।",
    };
  }

  return {
    valid: mapped.display_state !== "CANCELLED" && mapped.display_state !== "EXPIRED",
    ticket: mapped,
    message_bn: mapped.message_bn,
  };
}
