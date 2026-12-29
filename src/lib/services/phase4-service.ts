import { hasFinancialAccess } from "@/lib/auth/rbac";
import {
  formatBdt,
  getPaymentMethodLabelBn,
  getPaymentStatusLabelBn,
  getRegistrationStatusLabelBn,
} from "@/lib/bengali";
import {
  allocateFamilyToMockBus,
  createMockTransportBus,
  generateMockReport,
  getMockCheckinBootstrap,
  getMockTransportOverview,
  MockStoreError,
  syncMockCheckinOperations,
  unassignFromMockBus,
  updateMockTransportBus,
} from "@/lib/mock/store";
import {
  getConsolidatedIncomes,
  getFinanceAnalytics,
  listAdminRegistrations,
  listDonations,
  listExpenses,
  listSponsorships,
} from "@/lib/services/admin-service";
import {
  sbGetCashLedgerData,
  sbGetPaperBookOverview,
  sbListAdminRegistrations,
  sbListPayments,
} from "@/lib/services/supabase-admin";
import {
  CHECK_TYPE_LABELS_BN,
  computeFoodSummary,
  getActiveEventIdFromSupabase as getEventIdShared,
  resolveBuildingDisplayName,
} from "@/lib/services/supabase-helpers";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { AdminSessionUser } from "@/types/admin";
import type {
  AdminReportKey,
  CheckinBootstrapData,
  GeneratedReportResult,
  OfflineSyncOperationInput,
  OfflineSyncOperationResult,
  OperationalCheckinParticipant,
  TransportBus,
  TransportOverviewData,
} from "@/types/phase4";

async function getActiveEventIdFromSupabase(): Promise<string> {
  const supabase = getSupabaseServerClient()!;
  const { data, error } = await supabase
    .from("events")
    .select("id")
    .eq("slug", "ananda-bhromon-2027")
    .single();
  if (error || !data) {
    throw new Error("Active event not found in Supabase");
  }
  return data.id;
}

export async function getTransportOverview(): Promise<TransportOverviewData> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return getMockTransportOverview();
  }

  const eventId = await getActiveEventIdFromSupabase();
  const [busRes, allocRes, famRes, regRes, partRes, checkRes, bldRes] =
    await Promise.all([
      supabase
        .from("transport_buses")
        .select("*")
        .eq("event_id", eventId)
        .order("display_order", { ascending: true }),
      supabase
        .from("bus_seat_allocations")
        .select("*")
        .eq("event_id", eventId),
      supabase
        .from("families")
        .select("id, tracking_code, primary_phone, building_id, custom_building_name")
        .eq("event_id", eventId),
      supabase
        .from("registrations")
        .select("id, family_id, registration_status, created_at")
        .eq("event_id", eventId)
        .not("registration_status", "in", "(REJECTED,VOID)"),
      supabase
        .from("participants")
        .select("id, family_id, registration_id, member_order, name, ticket_serial, age_category_label_bn, phone, special_needs")
        .eq("event_id", eventId),
      supabase
        .from("event_checkins")
        .select("participant_id, check_type")
        .eq("event_id", eventId)
        .in("check_type", ["BUS_GOING", "BUS_RETURN"]),
      supabase.from("buildings").select("id, name_bn, is_other").eq("event_id", eventId),
    ]);

  if (busRes.error || allocRes.error || famRes.error || regRes.error || partRes.error) {
    throw new Error("Failed to load transport overview from Supabase");
  }

  const busesRaw = (busRes.data || []) as TransportBus[];
  const allocs = allocRes.data || [];
  const fams = famRes.data || [];
  const regs = regRes.data || [];
  const parts = partRes.data || [];
  const checks = checkRes.data || [];
  const blds = bldRes.data || [];

  const bldMap = new Map(blds.map((b) => [b.id, b]));
  const resolveBld = (f: (typeof fams)[number]) => {
    if (!f.building_id) return f.custom_building_name || "উল্লেখ নেই (Not Specified)";
    const b = bldMap.get(f.building_id);
    if (!b) return "উল্লেখ নেই (Not Specified)";
    return b.is_other && f.custom_building_name
      ? `${b.name_bn} — ${f.custom_building_name}`
      : b.name_bn;
  };

  const checkinSet = new Set(checks.map((c) => `${c.participant_id}:${c.check_type}`));
  const activeRegIds = new Set(regs.map((r) => r.id));
  const famMap = new Map(fams.map((f) => [f.id, f]));
  const partMap = new Map(parts.map((p) => [p.id, p]));
  const busMap = new Map(busesRaw.map((b) => [b.id, b]));
  const allocByPart = new Map(allocs.map((a) => [a.participant_id, a]));

  const buses = busesRaw.map((bus) => {
    const passengers = allocs
      .filter((a) => a.bus_id === bus.id)
      .map((a) => {
        const p = partMap.get(a.participant_id);
        if (!p || !activeRegIds.has(p.registration_id)) return null;
        const f = famMap.get(p.family_id);
        if (!f) return null;
        return {
          allocation_id: a.id,
          participant_id: p.id,
          family_id: f.id,
          tracking_code: f.tracking_code,
          building_name_bn: resolveBld(f),
          ticket_serial: p.ticket_serial,
          name: p.name,
          age_category_label_bn: p.age_category_label_bn,
          phone: p.phone,
          seat_label: a.seat_label || "",
          needs_special_assistance:
            Boolean(a.needs_special_assistance) || Boolean(p.special_needs),
          assistance_note: a.assistance_note || p.special_needs || "",
          special_needs: p.special_needs || "",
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
      special_assistance_count: passengers.filter((x) => x.needs_special_assistance).length,
      going_count: passengers.filter((x) => x.going_checked).length,
      return_count: passengers.filter((x) => x.return_checked).length,
      passengers,
    };
  });

  const families = regs
    .slice()
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((reg) => {
      const f = famMap.get(reg.family_id)!;
      const members = parts
        .filter((p) => p.registration_id === reg.id)
        .sort((a, b) => a.member_order - b.member_order)
        .map((p) => {
          const al = allocByPart.get(p.id);
          const bus = al ? busMap.get(al.bus_id) : null;
          return {
            participant_id: p.id,
            name: p.name,
            ticket_serial: p.ticket_serial,
            age_category_label_bn: p.age_category_label_bn,
            special_needs: p.special_needs || "",
            bus_id: al?.bus_id ?? null,
            bus_number: bus?.bus_number ?? null,
            needs_special_assistance:
              Boolean(al?.needs_special_assistance) || Boolean(p.special_needs),
            assistance_note: al?.assistance_note || p.special_needs || "",
          };
        });

      return {
        family_id: f.id,
        tracking_code: f.tracking_code,
        building_name_bn: resolveBld(f),
        primary_phone: f.primary_phone,
        registration_status: reg.registration_status,
        member_count: members.length,
        assigned_bus_ids: Array.from(
          new Set(members.map((m) => m.bus_id).filter((id): id is string => Boolean(id)))
        ),
        assigned_bus_labels: Array.from(
          new Set(members.map((m) => m.bus_number).filter((l): l is string => Boolean(l)))
        ),
        has_special_needs: members.some((m) => m.needs_special_assistance),
        members,
      };
    });

  return { buses, families };
}

export async function createTransportBus(
  actor: AdminSessionUser,
  input: Parameters<typeof createMockTransportBus>[1]
): Promise<TransportBus> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return createMockTransportBus(actor, input);
  }

  const eventId = await getActiveEventIdFromSupabase();
  const { data: existing } = await supabase
    .from("transport_buses")
    .select("id, bus_number")
    .eq("event_id", eventId);

  if (
    (existing || []).some(
      (b) => b.bus_number.trim().toLowerCase() === input.bus_number.trim().toLowerCase()
    )
  ) {
    throw new MockStoreError(
      "DUPLICATE_BUS",
      `"${input.bus_number.trim()}" নম্বর বাসটি ইতিপূর্বে যুক্ত রয়েছে।`,
      409
    );
  }

  const { data, error } = await supabase
    .from("transport_buses")
    .insert({ event_id: eventId, ...input, bus_number: input.bus_number.trim() })
    .select("*")
    .single();
  if (error) throw error;

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "BUS_CREATED",
    entity_type: "transport_buses",
    entity_id: data.id,
    details: { bus_number: input.bus_number, capacity: input.capacity, actor_name: actor.name_bn },
  });
  return data as TransportBus;
}

export async function updateTransportBus(
  actor: AdminSessionUser,
  id: string,
  patch: Parameters<typeof updateMockTransportBus>[2]
): Promise<TransportBus> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return updateMockTransportBus(actor, id, patch);
  }

  const eventId = await getActiveEventIdFromSupabase();
  if (patch.capacity !== undefined) {
    const { count } = await supabase
      .from("bus_seat_allocations")
      .select("id", { count: "exact", head: true })
      .eq("bus_id", id);
    if ((count ?? 0) > patch.capacity) {
      throw new MockStoreError(
        "CAPACITY_TOO_SMALL",
        `এই বাসে ইতিপূর্বে ${count} জন যাত্রী বরাদ্দ আছেন; আসন সংখ্যা তার চেয়ে কম করা যাবে না।`,
        400
      );
    }
  }

  const { data, error } = await supabase
    .from("transport_buses")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "BUS_UPDATED",
    entity_type: "transport_buses",
    entity_id: id,
    details: { patch, actor_name: actor.name_bn },
  });
  return data as TransportBus;
}

export async function allocateFamilyToBus(
  actor: AdminSessionUser,
  input: Parameters<typeof allocateFamilyToMockBus>[1]
) {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return allocateFamilyToMockBus(actor, input);
  }

  const eventId = await getActiveEventIdFromSupabase();
  const { data: bus } = await supabase
    .from("transport_buses")
    .select("*")
    .eq("id", input.bus_id)
    .single();
  if (!bus || !bus.is_active) {
    throw new MockStoreError("INVALID_BUS", "সঠিক ও সক্রিয় বাস নির্বাচন করুন।", 400);
  }

  const { data: members } = await supabase
    .from("participants")
    .select("id, special_needs, registrations!inner(registration_status)")
    .eq("family_id", input.family_id)
    .not("registrations.registration_status", "in", "(REJECTED,VOID)");

  const targetMembers = (members || []).filter(
    (m) => !input.participant_ids?.length || input.participant_ids.includes(m.id)
  );
  if (targetMembers.length === 0) {
    throw new MockStoreError("NO_MEMBERS", "বরাদ্দের জন্য কোনো বৈধ সদস্য পাওয়া যায়নি।", 400);
  }

  const targetIds = targetMembers.map((m) => m.id);
  const { data: curAllocs } = await supabase
    .from("bus_seat_allocations")
    .select("participant_id")
    .eq("bus_id", bus.id);
  const occupiedOthers = (curAllocs || []).filter(
    (a) => !targetIds.includes(a.participant_id)
  ).length;

  if (occupiedOthers + targetMembers.length > bus.capacity) {
    const remaining = Math.max(0, bus.capacity - occupiedOthers);
    throw new MockStoreError(
      "BUS_CAPACITY_EXCEEDED",
      `${bus.bus_number} বাসে মাত্র ${remaining}টি আসন খালি আছে, কিন্তু ${targetMembers.length} জন সদস্য বরাদ্দ করতে হবে।`,
      409
    );
  }

  await supabase
    .from("bus_seat_allocations")
    .upsert(
      targetMembers.map((m) => ({
        event_id: eventId,
        bus_id: bus.id,
        family_id: input.family_id,
        participant_id: m.id,
        needs_special_assistance:
          Boolean(input.needs_special_assistance) || Boolean(m.special_needs),
        assistance_note: input.assistance_note || m.special_needs || "",
        allocated_by_user_id: actor.id,
        allocated_by_name: actor.name_bn,
        updated_at: new Date().toISOString(),
      })),
      { onConflict: "participant_id" }
    );

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "BUS_SEATS_ALLOCATED",
    entity_type: "bus_seat_allocations",
    entity_id: bus.id,
    details: { bus_number: bus.bus_number, allocated_count: targetMembers.length },
  });

  return { allocated_count: targetMembers.length, bus_number: bus.bus_number };
}

export async function unassignFromBus(
  actor: AdminSessionUser,
  input: { family_id?: string; participant_id?: string }
): Promise<void> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    unassignFromMockBus(actor, input);
    return;
  }

  const eventId = await getActiveEventIdFromSupabase();
  if (input.participant_id) {
    await supabase
      .from("bus_seat_allocations")
      .delete()
      .eq("participant_id", input.participant_id);
  } else if (input.family_id) {
    await supabase
      .from("bus_seat_allocations")
      .delete()
      .eq("family_id", input.family_id);
  }

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "BUS_SEATS_UNASSIGNED",
    entity_type: "bus_seat_allocations",
    entity_id: input.participant_id || input.family_id || null,
    details: input,
  });
}

export async function getCheckinBootstrap(): Promise<CheckinBootstrapData> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return getMockCheckinBootstrap();
  }

  const eventId = await getEventIdShared(supabase);
  const [regsRes, famsRes, partsRes, tixRes, qrRes, invRes, busRes, allocRes, checksRes, bldsRes] =
    await Promise.all([
      supabase
        .from("registrations")
        .select("id, family_id, channel, registration_status")
        .eq("event_id", eventId)
        .not("registration_status", "in", "(REJECTED,VOID)"),
      supabase
        .from("families")
        .select("id, tracking_code, building_id, custom_building_name")
        .eq("event_id", eventId),
      supabase
        .from("participants")
        .select("id, family_id, registration_id, member_order, name, age_category_label_bn, food_preference, tshirt_size, phone, special_needs, ticket_serial, ticket_code")
        .eq("event_id", eventId)
        .order("member_order", { ascending: true }),
      supabase.from("tickets").select("participant_id, status").eq("event_id", eventId),
      supabase.from("qr_tokens").select("participant_id, token_hash, status").eq("event_id", eventId),
      supabase.from("ticket_inventory").select("participant_id, ticket_seq, ticket_code").eq("event_id", eventId),
      supabase.from("transport_buses").select("*").eq("event_id", eventId).order("display_order", { ascending: true }),
      supabase.from("bus_seat_allocations").select("*").eq("event_id", eventId),
      supabase.from("event_checkins").select("*").eq("event_id", eventId),
      supabase.from("buildings").select("id, name_bn, is_other").eq("event_id", eventId),
    ]);

  const famMap = new Map((famsRes.data || []).map((f) => [f.id, f]));
  const bldMap = new Map((bldsRes.data || []).map((b) => [b.id, b]));
  const tickMap = new Map((tixRes.data || []).map((t) => [t.participant_id, t]));
  const qrMap = new Map((qrRes.data || []).map((q) => [q.participant_id, q]));
  const invMap = new Map((invRes.data || []).map((i) => [i.participant_id, i]));
  const busMap = new Map((busRes.data || []).map((b) => [b.id, b]));
  const allocMap = new Map((allocRes.data || []).map((a) => [a.participant_id, a]));

  const checksByPart = new Map<string, OperationalCheckinParticipant["checks"]>();
  for (const ck of checksRes.data || []) {
    const cur = checksByPart.get(ck.participant_id) ?? {};
    cur[ck.check_type as keyof typeof CHECK_TYPE_LABELS_BN] = {
      operator_name: ck.operator_name,
      device_timestamp: ck.device_timestamp,
      synced_at: ck.synced_at,
    };
    checksByPart.set(ck.participant_id, cur);
  }

  const participants: OperationalCheckinParticipant[] = [];
  const allParts = partsRes.data || [];
  for (const reg of regsRes.data || []) {
    const fam = famMap.get(reg.family_id);
    if (!fam) continue;
    const buildingName = resolveBuildingDisplayName(
      bldMap,
      fam.building_id,
      fam.custom_building_name
    );

    const regParts = allParts.filter((p) => p.registration_id === reg.id);
    for (const p of regParts) {
      const t = tickMap.get(p.id);
      if (t?.status === "REVOKED") continue;
      const q = qrMap.get(p.id);
      const inv = invMap.get(p.id);
      const serial = p.ticket_serial ?? inv?.ticket_seq ?? 0;
      const ticketCode = p.ticket_code ?? inv?.ticket_code ?? undefined;
      const isPaperBook =
        !ticketCode && (reg.channel === "OFFLINE_BOOK" || serial > 500);
      const alloc = allocMap.get(p.id);
      const bus = alloc ? busMap.get(alloc.bus_id) : null;

      participants.push({
        participant_id: p.id,
        family_id: fam.id,
        tracking_code: fam.tracking_code,
        building_name_bn: buildingName,
        ticket_serial: serial,
        ticket_code: ticketCode,
        name: p.name,
        age_category_label_bn: p.age_category_label_bn,
        food_preference: p.food_preference,
        tshirt_size: p.tshirt_size,
        phone_last4: (p.phone || "").slice(-4),
        special_needs: p.special_needs || "",
        channel: reg.channel,
        is_paper_book: isPaperBook,
        qr_token_hash: isPaperBook ? null : q?.token_hash ?? null,
        ticket_status: t?.status === "REVOKED" ? "REVOKED" : "ACTIVE",
        registration_status: reg.registration_status,
        bus_id: bus?.id ?? null,
        bus_number: bus?.bus_number ?? null,
        bus_name_bn: bus?.bus_name_bn ?? null,
        needs_special_assistance:
          Boolean(alloc?.needs_special_assistance) ||
          Boolean((p.special_needs || "").trim()),
        checks: checksByPart.get(p.id) ?? {},
      });
    }
  }

  const sortedParticipants = participants.sort((a, b) => a.ticket_serial - b.ticket_serial);
  const partLookup = new Map(sortedParticipants.map((p) => [p.participant_id, p]));
  const recentRedemptions = (checksRes.data || [])
    .slice()
    .sort((a, b) => String(b.synced_at || b.device_timestamp).localeCompare(String(a.synced_at || a.device_timestamp)))
    .slice(0, 20)
    .map((ck) => {
      const p = partLookup.get(ck.participant_id);
      return {
        id: ck.id,
        participant_name: p?.name || "",
        ticket_serial: p?.ticket_serial ?? 0,
        check_type: ck.check_type,
        operator_name: ck.operator_name,
        device_timestamp: ck.device_timestamp,
      };
    });

  return {
    participants: sortedParticipants,
    buses: ((busRes.data || []) as TransportBus[])
      .filter((b) => b.is_active)
      .map((b) => ({
        id: b.id,
        bus_number: b.bus_number,
        bus_name_bn: b.bus_name_bn,
        pickup_point_bn: b.pickup_point_bn,
        reporting_time_bn: b.reporting_time_bn,
        capacity: b.capacity,
      })),
    food_summary: computeFoodSummary(sortedParticipants),
    attendance_summary: {
      total_active_participants: sortedParticipants.length,
      gate_arrivals: sortedParticipants.filter((p) => Boolean(p.checks.GATE_ARRIVAL)).length,
      bus_going: sortedParticipants.filter((p) => Boolean(p.checks.BUS_GOING)).length,
      bus_return: sortedParticipants.filter((p) => Boolean(p.checks.BUS_RETURN)).length,
    },
    recent_redemptions: recentRedemptions,
    synced_at: new Date().toISOString(),
  };
}

export async function syncCheckinOperations(
  actor: AdminSessionUser,
  ops: OfflineSyncOperationInput[]
): Promise<OfflineSyncOperationResult[]> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return syncMockCheckinOperations(actor, ops);
  }

  const eventId = await getEventIdShared(supabase);
  const now = new Date().toISOString();
  const results: OfflineSyncOperationResult[] = [];

  for (const op of ops) {
    const { data: byOp } = await supabase
      .from("event_checkins")
      .select("operator_name, device_timestamp")
      .eq("client_op_id", op.client_op_id)
      .limit(1)
      .maybeSingle();

    if (byOp) {
      results.push({
        client_op_id: op.client_op_id,
        participant_id: op.participant_id,
        check_type: op.check_type,
        outcome: "IDEMPOTENT_REPLAY",
        message_bn: `${CHECK_TYPE_LABELS_BN[op.check_type]} ইতিপূর্বে সিঙ্ক হয়েছে।`,
        existing_operator: byOp.operator_name,
        existing_timestamp: byOp.device_timestamp,
      });
      continue;
    }

    const [partRes, tickRes, allocRes] = await Promise.all([
      supabase
        .from("participants")
        .select("id, name, ticket_serial, food_preference, registration_id, registrations!inner(registration_status)")
        .eq("id", op.participant_id)
        .maybeSingle(),
      supabase
        .from("tickets")
        .select("status")
        .eq("participant_id", op.participant_id)
        .maybeSingle(),
      supabase
        .from("bus_seat_allocations")
        .select("bus_id")
        .eq("participant_id", op.participant_id)
        .maybeSingle(),
    ]);

    const part = partRes.data;
    const regStatus = (part?.registrations as { registration_status?: string } | undefined)?.registration_status;
    if (
      !part ||
      !regStatus ||
      regStatus === "REJECTED" ||
      regStatus === "VOID" ||
      tickRes.data?.status === "REVOKED"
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

    const { data: dupCheck } = await supabase
      .from("event_checkins")
      .select("operator_name, device_timestamp")
      .eq("participant_id", op.participant_id)
      .eq("check_type", op.check_type)
      .maybeSingle();

    if (dupCheck) {
      results.push({
        client_op_id: op.client_op_id,
        participant_id: op.participant_id,
        check_type: op.check_type,
        outcome: "DUPLICATE_CONFLICT",
        message_bn: `ডুপ্লিকেট রোধ: ${CHECK_TYPE_LABELS_BN[op.check_type]} ইতিপূর্বে ${dupCheck.operator_name} কর্তৃক সম্পন্ন হয়েছে।`,
        existing_operator: dupCheck.operator_name,
        existing_timestamp: dupCheck.device_timestamp,
      });
      continue;
    }

    const { data: inserted, error: insErr } = await supabase
      .from("event_checkins")
      .insert({
        event_id: eventId,
        participant_id: op.participant_id,
        check_type: op.check_type,
        client_op_id: op.client_op_id,
        bus_id: op.bus_id ?? allocRes.data?.bus_id ?? null,
        food_preference_snapshot: op.check_type.startsWith("FOOD_") ? part.food_preference : "",
        operator_user_id: actor.id,
        operator_name: actor.name_bn,
        device_timestamp: op.device_timestamp || now,
        synced_at: now,
      })
      .select("id")
      .single();

    if (insErr) {
      results.push({
        client_op_id: op.client_op_id,
        participant_id: op.participant_id,
        check_type: op.check_type,
        outcome: "DUPLICATE_CONFLICT",
        message_bn: `${CHECK_TYPE_LABELS_BN[op.check_type]} ইতিপূর্বে রেকর্ড হয়েছে।`,
      });
      continue;
    }

    await supabase.from("audit_logs").insert({
      event_id: eventId,
      actor_type: actor.role,
      actor_id: actor.id,
      action: `CHECKIN_${op.check_type}`,
      entity_type: "event_checkins",
      entity_id: inserted?.id ?? null,
      details: { participant_name: part.name, ticket_serial: part.ticket_serial, client_op_id: op.client_op_id },
    });

    results.push({
      client_op_id: op.client_op_id,
      participant_id: op.participant_id,
      check_type: op.check_type,
      outcome: "SYNCED_NEW",
      message_bn: `${CHECK_TYPE_LABELS_BN[op.check_type]} সফলভাবে রেকর্ড হয়েছে।`,
    });
  }

  return results;
}

export async function generateAdminReport(
  actor: AdminSessionUser,
  key: AdminReportKey
): Promise<GeneratedReportResult> {
  const canFinance = hasFinancialAccess(actor);
  const financeOnlyKeys: AdminReportKey[] = [
    "payments",
    "dues",
    "collector_ledger",
    "cash_handovers",
    "donations",
    "expenses",
    "ticket_financials",
    "online_vs_paperbook",
    "sponsorships",
    "consolidated_income",
    "financial_statement",
  ];
  if (financeOnlyKeys.includes(key) && !canFinance) {
    throw new MockStoreError(
      "FORBIDDEN_FINANCE",
      "আর্থিক রিপোর্ট দেখার বা এক্সপোর্ট করার অনুমতি আপনার নেই।",
      403
    );
  }

  // Unified dual-mode Phase 3 & Phase 4 financial reports
  if (key === "ticket_financials") {
    const regs = await listAdminRegistrations(actor, {});
    const activeRegs = regs.filter(
      (r) => r.registration_status !== "REJECTED" && r.registration_status !== "VOID"
    );
    const rows: Array<Array<string | number>> = [];
    for (const r of activeRegs) {
      for (const p of r.participants) {
        rows.push([
          p.ticket_code || `SSDUP-${String(p.ticket_serial).padStart(4, "0")}`,
          p.name,
          r.tracking_code,
          r.building_name_bn,
          r.channel,
          p.age_category_label_bn,
          p.fee_snapshot,
          getPaymentStatusLabelBn(r.payment_status),
          r.paid_amount,
          r.due_amount,
          p.ticket_inventory_status || "SOLD",
        ]);
      }
    }
    return {
      key,
      title_bn: "টিকিট-ভিত্তিক আর্থিক রিপোর্ট (SSDUP-0001..0500)",
      columns: [
        "টিকিট আইডি",
        "অংশগ্রহণকারীর নাম",
        "পরিবার কোড",
        "বিল্ডিং",
        "বিক্রয় চ্যানেল",
        "বয়স ক্যাটাগরি",
        "টিকিট ফি",
        "পরিবার পেমেন্ট অবস্থা",
        "পরিবার মোট জমা",
        "পরিবার বকেয়া",
        "ইনভেন্টরি অবস্থা",
      ],
      rows,
    };
  }

  if (key === "online_vs_paperbook") {
    const analytics = await getFinanceAnalytics(actor, {});
    return {
      key,
      title_bn: "অনলাইন বনাম পেপারবুক / বুথ টিকিট বিক্রয় রিপোর্ট",
      columns: [
        "বিক্রয় চ্যানেল",
        "পরিবার সংখ্যা",
        "টিকিট সংখ্যা",
        "প্রত্যাশিত ফি",
        "আদায়কৃত ফি",
        "বকেয়া ফি",
      ],
      rows: analytics.channel_revenue.map((c) => [
        c.label_bn,
        c.family_count,
        c.ticket_count,
        c.expected_amount,
        c.collected_amount,
        c.due_amount,
      ]),
    };
  }

  if (key === "sponsorships") {
    const sponsorships = await listSponsorships();
    return {
      key,
      title_bn: "স্পন্সরশিপ প্রতিশ্রুতি ও আদায় রিপোর্ট",
      columns: [
        "কোড",
        "স্পন্সর / প্রতিষ্ঠান",
        "ক্যাটাগরি",
        "মোবাইল",
        "প্রতিশ্রুত",
        "যাচাইকৃত প্রাপ্ত",
        "অপেক্ষমাণ",
        "বকেয়া",
        "অবস্থা",
      ],
      rows: sponsorships.map((sp) => [
        sp.sponsorship_code,
        sp.sponsor_name,
        sp.sponsorship_category,
        sp.mobile || "—",
        sp.committed_amount,
        sp.received_amount,
        sp.pending_amount,
        sp.outstanding_amount,
        sp.status,
      ]),
    };
  }

  if (key === "consolidated_income") {
    const data = await getConsolidatedIncomes();
    return {
      key,
      title_bn: "সমন্বিত যাচাইকৃত আয় বিবরণী",
      columns: [
        "তারিখ",
        "আয়ের উৎস",
        "রিসিট / কোড",
        "বিবরণ / দাতা",
        "মাধ্যম",
        "TrxID / রেফারেন্স",
        "টাকা",
        "এন্ট্রি",
        "যাচাইকারী",
      ],
      rows: data.items.map((it) => [
        it.received_date,
        it.source_label_bn,
        it.receipt_or_code,
        it.title_or_party_bn,
        getPaymentMethodLabelBn(it.method as never),
        it.trx_reference || "—",
        it.amount,
        it.created_by,
        it.verified_by,
      ]),
    };
  }

  if (key === "financial_statement") {
    const analytics = await getFinanceAnalytics(actor, {});
    const k = analytics.kpis;
    return {
      key,
      title_bn: "চূড়ান্ত আর্থিক বিবরণী (Income & Expense Statement)",
      columns: ["বিবরণ", "খাত", "পরিমাণ (৳)"],
      rows: [
        ["টিকিট বিক্রয় (যাচাইকৃত আদায়)", "আয়", k.total_ticket_collected],
        ["অনুদান (যাচাইকৃত)", "আয়", k.total_donations],
        ["স্পন্সরশিপ (যাচাইকৃত প্রাপ্ত)", "আয়", k.total_sponsorship_received],
        ["অন্যান্য যাচাইকৃত আয়", "আয়", k.total_other_income],
        ["সর্বমোট যাচাইকৃত আয়", "মোট আয়", k.total_gross_income],
        ...analytics.expense_by_category.map((c) => [
          `খরচ — ${c.label_bn} (${c.count}টি)`,
          "ব্যয়",
          c.amount,
        ]),
        ["সর্বমোট অনুমোদিত খরচ", "মোট ব্যয়", k.total_approved_expenses],
        ["নিট উদ্বৃত্ত / ঘাটতি", "নিট স্থিতি", k.net_surplus],
        ["সংগ্রহকারীর হাতে নগদ (Cash in Hand)", "তহবিল তথ্য", k.cash_in_hand],
        ["বিকাশ + নগদ + ব্যাংক নিট প্রবাহ", "তহবিল তথ্য", k.mfs_bank_balance],
        [
          "স্পন্সরশিপ প্রতিশ্রুত বকেয়া (অনাদায়ী)",
          "তথ্য (আয়ে গণ্য নয়)",
          k.total_sponsorship_outstanding,
        ],
        [
          "অপেক্ষমাণ খরচ অনুমোদন",
          "তথ্য (ব্যয়ে গণ্য নয়)",
          k.total_pending_expenses_amount,
        ],
      ],
      summary_note_bn: `মোট আয় ${formatBdt(k.total_gross_income)} • মোট ব্যয় ${formatBdt(k.total_approved_expenses)} • নিট ${formatBdt(k.net_surplus)}`,
    };
  }

  if (key === "donations") {
    const donations = await listDonations();
    return {
      key,
      title_bn: "অনুদান ও স্পন্সরশিপ রিপোর্ট",
      columns: [
        "রিসিট নং",
        "দাতার নাম",
        "ধরন",
        "মাধ্যম",
        "টাকা",
        "যাচাই অবস্থা",
        "রেফারেন্স",
        "অবস্থা",
        "তারিখ",
      ],
      rows: donations.map((d) => [
        d.receipt_no || "—",
        d.donor_name,
        d.category,
        getPaymentMethodLabelBn(d.method),
        d.amount,
        d.verification_status || "VERIFIED",
        d.reference || "—",
        d.status,
        d.donation_date || d.created_at.slice(0, 10),
      ]),
    };
  }

  if (key === "expenses") {
    const expenses = await listExpenses();
    return {
      key,
      title_bn: "খরচ ও অনুমোদন (Expense) রিপোর্ট",
      columns: [
        "কোড",
        "ক্যাটাগরি",
        "শিরোনাম",
        "ভেন্ডর",
        "মাধ্যম",
        "টাকা",
        "পরিশোধকারী",
        "ভাউচার",
        "অনুমোদন অবস্থা",
        "অবস্থা",
        "তারিখ",
      ],
      rows: expenses.map((e) => [
        e.expense_code || "—",
        e.category_name_bn || e.category,
        e.title_bn,
        e.paid_to_vendor || "—",
        e.payment_method || "CASH",
        e.amount,
        e.paid_by,
        e.voucher_no || "—",
        e.approval_status || "APPROVED",
        e.status,
        e.expense_date || e.created_at.slice(0, 10),
      ]),
    };
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return generateMockReport(actor, key);
  }

  const eventId = await getEventIdShared(supabase);

  if (key === "families") {
    const regs = await sbListAdminRegistrations(supabase, { includeFinance: canFinance });
    return {
      key,
      title_bn: "পরিবার নিবন্ধন রিপোর্ট",
      columns: canFinance
        ? ["ট্র্যাকিং কোড", "বিল্ডিং / বাসা", "ফোন", "সদস্য সংখ্যা", "চ্যানেল", "নিবন্ধন অবস্থা", "পেমেন্ট অবস্থা", "মোট ফি", "জমা", "বকেয়া"]
        : ["ট্র্যাকিং কোড", "বিল্ডিং / বাসা", "ফোন", "সদস্য সংখ্যা", "চ্যানেল", "নিবন্ধন অবস্থা"],
      rows: regs.map((r) =>
        canFinance
          ? [r.tracking_code, r.building_name_bn, r.primary_phone, r.participants.length, r.channel, getRegistrationStatusLabelBn(r.registration_status), getPaymentStatusLabelBn(r.payment_status), r.total_amount, r.paid_amount, r.due_amount]
          : [r.tracking_code, r.building_name_bn, r.primary_phone, r.participants.length, r.channel, getRegistrationStatusLabelBn(r.registration_status)]
      ),
    };
  }

  if (key === "participants" || key === "age_breakdown" || key === "food_breakdown" || key === "tshirt_breakdown") {
    const regs = await sbListAdminRegistrations(supabase, { includeFinance: canFinance });
    const activeRegs = regs.filter(
      (r) => r.registration_status !== "REJECTED" && r.registration_status !== "VOID"
    );
    const activeParticipants = activeRegs.flatMap((r) =>
      r.participants.map((p) => ({ ...p, tracking_code: r.tracking_code, building_name_bn: r.building_name_bn }))
    );

    if (key === "participants") {
      return {
        key,
        title_bn: "সকল অংশগ্রহণকারীর তালিকা",
        columns: ["সিরিয়াল", "নাম", "ট্র্যাকিং কোড", "বিল্ডিং", "বয়স ক্যাটাগরি", "খাবার", "টি-শার্ট", "ফোন", "বিশেষ প্রয়োজন"],
        rows: activeParticipants
          .sort((a, b) => a.ticket_serial - b.ticket_serial)
          .map((p) => [
            p.ticket_code || String(p.ticket_serial).padStart(3, "0"),
            p.name,
            p.tracking_code,
            p.building_name_bn,
            p.age_category_label_bn,
            p.food_preference,
            p.tshirt_size === "NONE" ? "—" : p.tshirt_size,
            p.phone,
            p.special_needs || "—",
          ]),
      };
    }

    if (key === "age_breakdown") {
      const { data: tiers } = await supabase
        .from("fee_structures")
        .select("code, label_bn")
        .eq("event_id", eventId)
        .eq("is_active", true)
        .order("sort_order", { ascending: true });
      const counts = new Map((tiers || []).map((t) => [t.code, { label: t.label_bn, count: 0, fee: 0 }]));
      for (const p of activeParticipants) {
        const cur = counts.get(p.age_category_code) || { label: p.age_category_label_bn, count: 0, fee: 0 };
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

    const sizes: Array<"S" | "M" | "L" | "XL" | "XXL" | "NONE"> = ["S", "M", "L", "XL", "XXL", "NONE"];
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
    const pays = await sbListPayments(supabase, "ALL");
    return {
      key,
      title_bn: "সকল পেমেন্ট রিপোর্ট",
      columns: ["ট্র্যাকিং কোড", "প্রধান নাম", "মাধ্যম", "টাকা", "TrxID", "অবস্থা", "সংগ্রহকারী", "যাচাইকারী", "তারিখ"],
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
    const dueRegs = (await sbListAdminRegistrations(supabase, { includeFinance: true })).filter(
      (r) => r.registration_status !== "REJECTED" && r.registration_status !== "VOID" && r.due_amount > 0
    );
    return {
      key,
      title_bn: "বকেয়া (Due) পেমেন্ট রিপোর্ট",
      columns: ["ট্র্যাকিং কোড", "বিল্ডিং", "প্রধান নাম", "ফোন", "মোট ফি", "পরিশোধিত", "বকেয়া", "পেমেন্ট অবস্থা"],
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

  if (key === "collector_ledger" || key === "cash_handovers") {
    const data = await sbGetCashLedgerData(supabase);
    if (key === "collector_ledger") {
      return {
        key,
        title_bn: "সংগ্রহকারী ভিত্তিক ক্যাশ লেজার রিপোর্ট",
        columns: ["সংগ্রহকারীর নাম", "মোট নগদ সংগ্রহ", "অনুমোদিত হ্যান্ডওভার", "অপেক্ষমাণ হ্যান্ডওভার", "হাতে জমা (Cash in Hand)"],
        rows: data.collectorBalances.map((b) => [b.collector_name_bn, b.total_collected, b.total_handed_over_confirmed, b.pending_handover, b.cash_in_hand]),
      };
    }
    return {
      key,
      title_bn: "ক্যাশ হ্যান্ডওভার রিপোর্ট",
      columns: ["প্রেরক", "গ্রহণকারী", "টাকা", "অবস্থা", "অনুমোদনকারী", "তারিখ"],
      rows: data.handovers.map((h) => [h.from_name_bn, h.to_name_bn, h.amount, h.status, h.confirmed_by_name || "—", h.created_at]),
    };
  }

  if (key === "bus_manifest") {
    const overview = await getTransportOverview();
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
      columns: ["বাস নম্বর", "বাসের নাম", "পিকআপ", "রিপোর্টিং", "সিরিয়াল", "যাত্রীর নাম", "ট্র্যাকিং", "বিল্ডিং", "জরুরি ফোন", "বিশেষ সহায়তা", "যাওয়া উপস্থিতি", "ফেরা উপস্থিতি"],
      rows,
    };
  }

  if (key === "attendance" || key === "food_distribution") {
    const boot = await getCheckinBootstrap();
    if (key === "attendance") {
      return {
        key,
        title_bn: "উপস্থিতি (Attendance) রিপোর্ট",
        columns: ["সিরিয়াল", "নাম", "ট্র্যাকিং", "বাস", "গেট আগমন", "বাস যাওয়া", "বাস ফেরা"],
        rows: boot.participants.map((p) => [
          p.ticket_code || String(p.ticket_serial).padStart(3, "0"),
          p.name,
          p.tracking_code,
          p.bus_number || "অবরাদ্দকৃত নয়",
          p.checks.GATE_ARRIVAL ? `হ্যাঁ (${p.checks.GATE_ARRIVAL.operator_name})` : "না",
          p.checks.BUS_GOING ? `হ্যাঁ (${p.checks.BUS_GOING.operator_name})` : "না",
          p.checks.BUS_RETURN ? `হ্যাঁ (${p.checks.BUS_RETURN.operator_name})` : "না",
        ]),
      };
    }
    const f = boot.food_summary;
    return {
      key,
      title_bn: "খাবার বিতরণ ও টোকেন রিপোর্ট",
      columns: ["খাবারের পর্ব", "মোট বরাদ্দ", "বিতরণ সম্পন্ন", "অবশিষ্ট (Remaining)"],
      rows: [
        ["সকালের নাশতা", f.breakfast.total_eligible, f.breakfast.redeemed, f.breakfast.remaining],
        ["দুপুরের খাবার (আমিষ)", f.lunch_amish.total_eligible, f.lunch_amish.redeemed, f.lunch_amish.remaining],
        ["দুপুরের খাবার (নিরামিষ)", f.lunch_veg.total_eligible, f.lunch_veg.redeemed, f.lunch_veg.remaining],
        ["বিকেলের নাশতা", f.snacks.total_eligible, f.snacks.redeemed, f.snacks.remaining],
      ],
    };
  }

  if (key === "raffle_winners") {
    const { data: lucky } = await supabase
      .from("entertainment_activities")
      .select("config_json")
      .eq("event_id", eventId)
      .eq("activity_type", "LUCKY_DRAW")
      .maybeSingle();
    const winners = Array.isArray(lucky?.config_json?.winners)
      ? (lucky.config_json.winners as Array<{
          prize_bn: string;
          ticket_serial: string | number;
          winner_name_bn: string;
          ticket_type_bn: string;
          drawn_at: string;
        }>)
      : [];
    return {
      key,
      title_bn: "র‍্যাফল ড্র বিজয়ী তালিকা রিপোর্ট",
      columns: ["পুরস্কার", "সিরিয়াল নং", "বিজয়ীর নাম", "টিকিটের ধরন", "নির্বাচনের সময়"],
      rows: winners.map((w) => [w.prize_bn, w.ticket_serial, w.winner_name_bn, w.ticket_type_bn, w.drawn_at]),
    };
  }

  const pb = await sbGetPaperBookOverview(supabase);
  return {
    key: "paper_book",
    title_bn: "একীভূত টিকিট ইনভেন্টরি ও পেপার বুক রিপোর্ট (SSDUP-0001..0500)",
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
