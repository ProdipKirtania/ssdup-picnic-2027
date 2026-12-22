import {
  createMockBuilding,
  getMockBuildingSummaryReport,
  listMockBuildings,
  MockStoreError,
  updateMockBuilding,
} from "@/lib/mock/store";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { AdminSessionUser, BuildingSummaryReportRow } from "@/types/admin";
import type { BuildingOption } from "@/types/picnic";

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

export async function getActiveBuildings(): Promise<BuildingOption[]> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return listMockBuildings(false);
  }

  const eventId = await getActiveEventIdFromSupabase();
  const { data, error } = await supabase
    .from("buildings")
    .select("*")
    .eq("event_id", eventId)
    .eq("is_active", true)
    .order("display_order", { ascending: true });
  if (error) throw error;
  return (data || []) as BuildingOption[];
}

export async function getAdminBuildings(): Promise<BuildingOption[]> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return listMockBuildings(true);
  }

  const eventId = await getActiveEventIdFromSupabase();
  const { data, error } = await supabase
    .from("buildings")
    .select("*")
    .eq("event_id", eventId)
    .order("display_order", { ascending: true });
  if (error) throw error;
  return (data || []) as BuildingOption[];
}

export async function createBuilding(
  actor: AdminSessionUser,
  input: { name_bn: string; display_order?: number; is_active?: boolean }
): Promise<BuildingOption> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return createMockBuilding(actor, input);
  }

  const eventId = await getActiveEventIdFromSupabase();
  const trimmedName = input.name_bn.trim();

  const { data: existing } = await supabase
    .from("buildings")
    .select("id, name_bn")
    .eq("event_id", eventId);

  if (
    (existing || []).some(
      (b) => b.name_bn.trim().toLowerCase() === trimmedName.toLowerCase()
    )
  ) {
    throw new MockStoreError(
      "DUPLICATE_BUILDING",
      `"${trimmedName}" নামের বিল্ডিং ইতিপূর্বে যুক্ত রয়েছে।`,
      409
    );
  }

  const { data, error } = await supabase
    .from("buildings")
    .insert({
      event_id: eventId,
      name_bn: trimmedName,
      is_other: false,
      is_active: input.is_active ?? true,
      display_order: input.display_order ?? (existing?.length ?? 0) + 1,
    })
    .select("*")
    .single();
  if (error) throw error;

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "BUILDING_CREATED",
    entity_type: "buildings",
    entity_id: data.id,
    details: { name_bn: trimmedName, actor_name: actor.name_bn },
  });
  return data as BuildingOption;
}

export async function updateBuilding(
  actor: AdminSessionUser,
  id: string,
  patch: Partial<{ name_bn: string; display_order: number; is_active: boolean }>
): Promise<BuildingOption> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return updateMockBuilding(actor, id, patch);
  }

  const eventId = await getActiveEventIdFromSupabase();
  if (patch.name_bn !== undefined) {
    const trimmed = patch.name_bn.trim();
    const { data: allB } = await supabase
      .from("buildings")
      .select("id, name_bn")
      .eq("event_id", eventId);
    if (
      (allB || []).some(
        (b) =>
          b.id !== id && b.name_bn.trim().toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      throw new MockStoreError(
        "DUPLICATE_BUILDING",
        `"${trimmed}" নামের বিল্ডিং ইতিপূর্বে রয়েছে।`,
        409
      );
    }
  }

  const { data, error } = await supabase
    .from("buildings")
    .update({
      ...patch,
      ...(patch.name_bn ? { name_bn: patch.name_bn.trim() } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "BUILDING_UPDATED",
    entity_type: "buildings",
    entity_id: id,
    details: { patch, actor_name: actor.name_bn },
  });
  return data as BuildingOption;
}

export async function getBuildingSummaryReport(): Promise<
  BuildingSummaryReportRow[]
> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return getMockBuildingSummaryReport();
  }

  const eventId = await getActiveEventIdFromSupabase();
  const [bRes, fRes, rRes, pRes] = await Promise.all([
    supabase
      .from("buildings")
      .select("*")
      .eq("event_id", eventId)
      .order("display_order", { ascending: true }),
    supabase
      .from("families")
      .select("id, building_id")
      .eq("event_id", eventId),
    supabase
      .from("registrations")
      .select("id, family_id, registration_status, payment_status")
      .eq("event_id", eventId),
    supabase
      .from("participants")
      .select("id, registration_id")
      .eq("event_id", eventId),
  ]);

  if (bRes.error || fRes.error || rRes.error || pRes.error) {
    throw new Error("Failed to compute building summary report");
  }

  const buildings = (bRes.data || []) as BuildingOption[];
  const familyBuildingMap = new Map<string, string | null>(
    (fRes.data || []).map((f) => [f.id, f.building_id ?? null])
  );
  const participantCountByReg = new Map<string, number>();
  for (const p of pRes.data || []) {
    participantCountByReg.set(
      p.registration_id,
      (participantCountByReg.get(p.registration_id) || 0) + 1
    );
  }

  const countsMap = new Map<
    string,
    {
      total_families: number;
      total_participants: number;
      paid_participants: number;
      pending_participants: number;
    }
  >();

  for (const r of rRes.data || []) {
    if (
      r.registration_status === "REJECTED" ||
      r.registration_status === "VOID"
    ) {
      continue;
    }
    const key = familyBuildingMap.get(r.family_id) || "NOT_SPECIFIED";
    const cur = countsMap.get(key) || {
      total_families: 0,
      total_participants: 0,
      paid_participants: 0,
      pending_participants: 0,
    };
    const count = participantCountByReg.get(r.id) || 0;
    cur.total_families += 1;
    cur.total_participants += count;
    if (r.payment_status === "PAID" || r.payment_status === "FREE") {
      cur.paid_participants += count;
    } else if (
      r.payment_status === "PENDING_VERIFICATION" ||
      r.payment_status === "UNPAID" ||
      r.payment_status === "PARTIAL"
    ) {
      cur.pending_participants += count;
    }
    countsMap.set(key, cur);
  }

  const rows: BuildingSummaryReportRow[] = buildings.map((b) => ({
    filter_key: b.id,
    building_id: b.id,
    building_name_bn: b.name_bn,
    is_other: b.is_other,
    is_active: b.is_active,
    ...(countsMap.get(b.id) ?? {
      total_families: 0,
      total_participants: 0,
      paid_participants: 0,
      pending_participants: 0,
    }),
  }));

  const legacy = countsMap.get("NOT_SPECIFIED");
  if (legacy && legacy.total_families > 0) {
    rows.push({
      filter_key: "NOT_SPECIFIED",
      building_id: null,
      building_name_bn: "উল্লেখ নেই (Not Specified)",
      is_other: false,
      is_active: true,
      ...legacy,
    });
  }

  return rows;
}
