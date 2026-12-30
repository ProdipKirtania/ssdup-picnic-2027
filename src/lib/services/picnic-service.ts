import {
  isValidTicketNumber,
  normalizeBdPhone,
  normalizeTicketNumber,
} from "@/lib/bengali";
import {
  checkMockDuplicatePhone,
  getMockPublicEventSummary,
  listMockPaymentMethods,
  lookupMockRegistrations,
  lookupMockRegistrationStatus,
  registerMockFamily,
  submitMockPayLaterPayment,
} from "@/lib/mock/store";
import { syncUnassignedSlotQrTokens } from "@/lib/services/ticket-service";
import {
  extractErrorMessage,
  getActiveEventIdFromSupabase,
} from "@/lib/services/supabase-helpers";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type {
  LookupRegistrationResult,
  PaymentMethodMasterRecord,
  PaymentStatus,
  PublicEventSummary,
  RegistrationChannel,
  RegistrationResponse,
  RegistrationStatus,
  RegistrationSubmitPayload,
} from "@/types/picnic";

export async function getPublicEventSummary(
  slug = "ananda-bhromon-2027"
): Promise<PublicEventSummary> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return getMockPublicEventSummary();
  }

  const { data, error } = await supabase.rpc("get_public_event_summary", {
    p_event_slug: slug,
  });

  if (error || !data) {
    throw new Error(error?.message || "Failed to load event summary");
  }

  return {
    ...(data as Omit<PublicEventSummary, "source">),
    source: "supabase",
  };
}

export async function checkDuplicatePhone(
  phone: string,
  eventSlug = "ananda-bhromon-2027"
): Promise<{ hasDuplicate: boolean; count: number }> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return checkMockDuplicatePhone(phone);
  }

  const { data: eventRow } = await supabase
    .from("events")
    .select("id")
    .eq("slug", eventSlug)
    .single();

  if (!eventRow) {
    return { hasDuplicate: false, count: 0 };
  }

  const { count } = await supabase
    .from("families")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventRow.id)
    .eq("primary_phone", phone);

  return {
    hasDuplicate: (count ?? 0) > 0,
    count: count ?? 0,
  };
}

export async function submitFamilyRegistration(
  payload: RegistrationSubmitPayload
): Promise<RegistrationResponse> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return registerMockFamily(payload);
  }

  let activeEventId: string | null = null;
  try {
    activeEventId = await getActiveEventIdFromSupabase(supabase, payload.event_slug);
    await syncUnassignedSlotQrTokens(supabase, activeEventId);
  } catch {
    // Let register_family handle missing/inactive event cleanly
  }

  const { data, error } = await supabase.rpc("register_family", {
    p_payload: payload,
  });

  if (error) {
    const msg = extractErrorMessage(error);
    if (
      (msg.includes("DUPLICATE_TRX_ID") || msg.includes("idx_payments_unique_trx")) &&
      activeEventId &&
      payload.payment.trx_id
    ) {
      try {
        await supabase.from("audit_logs").insert({
          event_id: activeEventId,
          actor_type: "PUBLIC",
          action: "DUPLICATE_TRX_ATTEMPT",
          entity_type: "payments",
          details: {
            module: "FINANCE",
            method: payload.payment.method,
            trx_id: payload.payment.trx_id,
            channel: "ONLINE_SELF",
          },
        });
      } catch {
        // Non-blocking audit insert
      }
    }
    throw error;
  }

  const regResp = data as Omit<RegistrationResponse, "source">;
  if (
    !regResp.idempotent_replay &&
    regResp.registration_id &&
    (payload.payment.screenshot_url ||
      payload.payment.payment_reference ||
      payload.payment.payment_date ||
      payload.members[0]?.name)
  ) {
    try {
      await supabase
        .from("payments")
        .update({
          payment_date: payload.payment.payment_date || undefined,
          payment_reference: payload.payment.payment_reference || "",
          screenshot_url: payload.payment.screenshot_url ?? null,
          submitted_by_name:
            payload.members[0]?.name || payload.members[0]?.phone || null,
        })
        .eq("registration_id", regResp.registration_id);
    } catch {
      // Non-blocking metadata update
    }
  }

  return {
    ...regResp,
    source: "supabase",
  };
}

export async function lookupRegistrations(options: {
  trackingCode?: string;
  phone?: string;
}): Promise<LookupRegistrationResult[]> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return lookupMockRegistrations(options);
  }

  const code = options.trackingCode?.trim().toUpperCase() || "";
  const phone = options.phone?.trim() || "";
  if (!code && !phone) return [];

  if (code && phone) {
    const { data, error } = await supabase.rpc("lookup_registration_status", {
      p_tracking_code: code,
      p_phone: phone,
    });
    if (error) throw error;
    return data ? [data as LookupRegistrationResult] : [];
  }

  const eventId = await getActiveEventIdFromSupabase(supabase);
  let famQuery = supabase
    .from("families")
    .select("id, tracking_code, primary_phone, total_members, created_at")
    .eq("event_id", eventId);

  if (code) {
    famQuery = famQuery.ilike("tracking_code", code);
  } else if (phone) {
    famQuery = famQuery.eq("primary_phone", phone);
  }

  const { data: families, error: famErr } = await famQuery.limit(10);
  if (famErr || !families || families.length === 0) return [];

  const familyIds = families.map((f) => f.id);
  const { data: regs } = await supabase
    .from("registrations")
    .select("*")
    .in("family_id", familyIds)
    .order("created_at", { ascending: false });

  if (!regs || regs.length === 0) return [];

  const regIds = regs.map((r) => r.id);
  const [partsRes, invRes, ticketRes, qrRes] = await Promise.all([
    supabase
      .from("participants")
      .select("*")
      .in("registration_id", regIds)
      .order("member_order", { ascending: true }),
    supabase
      .from("ticket_inventory")
      .select("participant_id, ticket_code, inventory_status, reserved_until")
      .in("registration_id", regIds),
    supabase
      .from("tickets")
      .select("participant_id, status")
      .eq("event_id", eventId),
    supabase
      .from("qr_tokens")
      .select("participant_id, token_value, status")
      .eq("event_id", eventId),
  ]);

  const parts = partsRes.data || [];
  const invMap = new Map((invRes.data || []).map((i) => [i.participant_id, i]));
  const tickMap = new Map((ticketRes.data || []).map((t) => [t.participant_id, t]));
  const qrMap = new Map((qrRes.data || []).map((q) => [q.participant_id, q]));

  const results: LookupRegistrationResult[] = [];
  for (const family of families) {
    const reg = regs.find((r) => r.family_id === family.id);
    if (!reg) continue;
    const regParts = parts.filter((p) => p.registration_id === reg.id);
    results.push({
      tracking_code: family.tracking_code,
      channel: reg.channel as RegistrationChannel,
      total_members: family.total_members,
      total_amount: reg.total_amount,
      paid_amount: reg.paid_amount,
      due_amount: reg.due_amount,
      registration_status: reg.registration_status as RegistrationStatus,
      payment_status: reg.payment_status as PaymentStatus,
      created_at: reg.created_at,
      participants: regParts.map((p) => {
        const inv = invMap.get(p.id);
        const t = tickMap.get(p.id);
        const q = qrMap.get(p.id);
        const isActive =
          reg.registration_status !== "VOID" &&
          reg.registration_status !== "REJECTED" &&
          t?.status !== "REVOKED" &&
          q?.status === "ACTIVE";
        return {
          id: p.id,
          name: p.name,
          age_category_label_bn: p.age_category_label_bn,
          fee_snapshot: p.fee_snapshot,
          food_preference: p.food_preference,
          tshirt_size: p.tshirt_size,
          ticket_serial: p.ticket_serial ?? 0,
          is_paper_book:
            !p.ticket_code &&
            (reg.channel === "OFFLINE_BOOK" || (p.ticket_serial ?? 0) > 500),
          ticket_code: p.ticket_code ?? inv?.ticket_code ?? undefined,
          ticket_inventory_status: inv?.inventory_status ?? undefined,
          reserved_until: inv?.reserved_until ?? null,
          qr_token: isActive ? q?.token_value ?? null : null,
          ticket_status: t?.status === "REVOKED" ? "REVOKED" : "ACTIVE",
          photo_url: p.photo_status === "APPROVED" ? p.photo_url : null,
          photo_status: p.photo_status || "NONE",
        };
      }),
    });
  }

  return results;
}

export async function lookupRegistrationStatus(
  trackingCode: string,
  phone: string
): Promise<LookupRegistrationResult | null> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return lookupMockRegistrationStatus(trackingCode, phone);
  }

  const { data, error } = await supabase.rpc("lookup_registration_status", {
    p_tracking_code: trackingCode,
    p_phone: phone,
  });

  if (error) {
    throw error;
  }

  return (data as LookupRegistrationResult | null) ?? null;
}

export async function getPublicPaymentMethods(): Promise<PaymentMethodMasterRecord[]> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return listMockPaymentMethods(false);
  }
  const eventId = await getActiveEventIdFromSupabase(supabase);
  const { data, error } = await supabase
    .from("payment_methods")
    .select("*")
    .eq("event_id", eventId)
    .eq("is_active", true)
    .order("display_order", { ascending: true });
  if (error) throw error;
  return (data || []) as PaymentMethodMasterRecord[];
}

export async function submitPayLaterPayment(
  input: Parameters<typeof submitMockPayLaterPayment>[0]
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return submitMockPayLaterPayment(input);
  }
  // In Supabase mode, reuse transactional validation against active event bookings
  const eventId = await getActiveEventIdFromSupabase(supabase);
  await supabase.rpc("sweep_expired_ticket_reservations", { p_event_id: eventId });

  const cleanRef = input.booking_ref.trim().toUpperCase();
  const cleanMob = normalizeBdPhone(input.mobile);
  let fam: { id: string; tracking_code: string; primary_phone: string } | null = null;

  const { data: famByTrack } = await supabase
    .from("families")
    .select("id, tracking_code, primary_phone")
    .eq("event_id", eventId)
    .ilike("tracking_code", cleanRef)
    .eq("primary_phone", cleanMob)
    .maybeSingle();

  fam = famByTrack;

  if (!fam && isValidTicketNumber(cleanRef)) {
    const cleanTicketNum = normalizeTicketNumber(cleanRef);
    const { data: invPart } = await supabase
      .from("participants")
      .select("id, family_id, phone")
      .eq("event_id", eventId)
      .eq("ticket_code", cleanTicketNum)
      .maybeSingle();

    if (invPart?.family_id) {
      const { data: famRow } = await supabase
        .from("families")
        .select("id, tracking_code, primary_phone")
        .eq("id", invPart.family_id)
        .maybeSingle();
      if (
        famRow &&
        (normalizeBdPhone(invPart.phone || "") === cleanMob ||
          normalizeBdPhone(famRow.primary_phone || "") === cleanMob)
      ) {
        fam = famRow;
      }
    }
  }

  if (!fam) {
    throw new Error("BOOKING_NOT_FOUND");
  }

  const { data: reg } = await supabase
    .from("registrations")
    .select("*")
    .eq("family_id", fam.id)
    .single();

  if (!reg || reg.booking_status === "EXPIRED") {
    throw new Error("BOOKING_EXPIRED");
  }
  if (reg.booking_status === "CONFIRMED" || reg.due_amount <= 0) {
    throw new Error("ALREADY_CONFIRMED");
  }

  const providerCode =
    input.method === "BKASH_PRA" ? "BKASH" : input.method;
  const { data: pm } = await supabase
    .from("payment_methods")
    .select("*")
    .eq("event_id", eventId)
    .eq("code", providerCode)
    .eq("is_active", true)
    .maybeSingle();

  if (!pm || !pm.receiving_account_number) {
    throw new Error("PAYMENT_METHOD_INACTIVE");
  }

  const { error: payErr } = await supabase.from("payments").insert({
    event_id: eventId,
    registration_id: reg.id,
    family_id: fam.id,
    method: providerCode,
    amount: input.amount,
    sender_phone: input.sender_phone,
    trx_id: input.trx_id.trim().toUpperCase(),
    payment_date: input.payment_date || new Date().toISOString().slice(0, 10),
    payment_reference: input.payment_reference || "",
    screenshot_url: input.screenshot_url || null,
    submitted_by_name: input.mobile,
    status: "PENDING_VERIFICATION",
    payment_method_id: pm.id,
    receiving_account_snapshot: pm.receiving_account_number,
    receiving_holder_snapshot: pm.account_holder_name,
  });

  if (payErr) throw payErr;

  await supabase
    .from("registrations")
    .update({
      booking_status: "PENDING_VERIFICATION",
      payment_status: reg.paid_amount > 0 ? "PARTIAL" : "PENDING_VERIFICATION",
      updated_at: new Date().toISOString(),
    })
    .eq("id", reg.id);

  return {
    tracking_code: fam.tracking_code,
    booking_status: "PENDING_VERIFICATION" as const,
    payment_status: "PENDING_VERIFICATION" as const,
    ticket_codes: [],
    message_bn:
      "আপনার পেমেন্টের তথ্য জমা হয়েছে। কোষাধ্যক্ষের যাচাই সম্পন্ন হলে পেমেন্ট নিশ্চিত হবে।",
  };
}
