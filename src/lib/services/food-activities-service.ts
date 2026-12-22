import crypto from "crypto";
import { hydratePublicFoodActivities } from "@/lib/mock/food-activities-default";
import {
  createMockEntertainmentActivity,
  createMockFoodItem,
  createMockPicnicGame,
  createMockScheduleItem,
  deleteMockEntertainmentActivity,
  deleteMockFoodItem,
  deleteMockPicnicGame,
  deleteMockScheduleItem,
  getMockAdminFoodActivities,
  getMockPublicFoodActivities,
  MockStoreError,
  pickMockLuckyDrawWinner,
  updateMockEntertainmentActivity,
  updateMockFoodItem,
  updateMockFoodSection,
  updateMockPicnicGame,
  updateMockScheduleItem,
} from "@/lib/mock/store";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { AdminSessionUser } from "@/types/admin";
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

export async function getPublicFoodActivitiesData(): Promise<PublicFoodActivitiesData> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return getMockPublicFoodActivities();
  }

  const eventId = await getActiveEventIdFromSupabase();
  const [secRes, itemRes, gameRes, actRes, schRes] = await Promise.all([
    supabase
      .from("food_menu_sections")
      .select("*")
      .eq("event_id", eventId)
      .order("display_order", { ascending: true }),
    supabase
      .from("food_menu_items")
      .select("*")
      .eq("event_id", eventId)
      .eq("publication_status", "PUBLISHED")
      .eq("is_active", true)
      .order("display_order", { ascending: true }),
    supabase
      .from("picnic_games")
      .select("*")
      .eq("event_id", eventId)
      .eq("publication_status", "PUBLISHED")
      .eq("is_active", true)
      .order("display_order", { ascending: true }),
    supabase
      .from("entertainment_activities")
      .select("*")
      .eq("event_id", eventId)
      .eq("publication_status", "PUBLISHED")
      .eq("is_active", true)
      .order("display_order", { ascending: true }),
    supabase
      .from("event_schedule_items")
      .select("*")
      .eq("event_id", eventId)
      .eq("publication_status", "PUBLISHED")
      .eq("is_active", true)
      .order("display_order", { ascending: true }),
  ]);

  if (
    secRes.error ||
    itemRes.error ||
    gameRes.error ||
    actRes.error ||
    schRes.error
  ) {
    throw new Error("Failed to load food & activities from Supabase");
  }

  return hydratePublicFoodActivities(
    (secRes.data || []) as FoodMenuSection[],
    (itemRes.data || []) as FoodMenuItem[],
    (gameRes.data || []) as PicnicGame[],
    (actRes.data || []) as EntertainmentActivity[],
    (schRes.data || []) as EventScheduleItem[],
    "supabase"
  );
}

export async function getAdminFoodActivitiesData(): Promise<AdminFoodActivitiesData> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return getMockAdminFoodActivities();
  }

  const eventId = await getActiveEventIdFromSupabase();
  const [secRes, itemRes, gameRes, actRes, schRes] = await Promise.all([
    supabase
      .from("food_menu_sections")
      .select("*")
      .eq("event_id", eventId)
      .order("display_order", { ascending: true }),
    supabase
      .from("food_menu_items")
      .select("*")
      .eq("event_id", eventId)
      .order("display_order", { ascending: true }),
    supabase
      .from("picnic_games")
      .select("*")
      .eq("event_id", eventId)
      .order("display_order", { ascending: true }),
    supabase
      .from("entertainment_activities")
      .select("*")
      .eq("event_id", eventId)
      .order("display_order", { ascending: true }),
    supabase
      .from("event_schedule_items")
      .select("*")
      .eq("event_id", eventId)
      .order("display_order", { ascending: true }),
  ]);

  if (
    secRes.error ||
    itemRes.error ||
    gameRes.error ||
    actRes.error ||
    schRes.error
  ) {
    throw new Error("Failed to load admin food & activities from Supabase");
  }

  return {
    food_sections: (secRes.data || []) as FoodMenuSection[],
    food_items: (itemRes.data || []) as FoodMenuItem[],
    games: (gameRes.data || []) as PicnicGame[],
    activities: (actRes.data || []) as EntertainmentActivity[],
    schedule: (schRes.data || []) as EventScheduleItem[],
    source: "supabase",
  };
}

export async function updateFoodSection(
  actor: AdminSessionUser,
  id: string,
  patch: Partial<{
    title_bn: string;
    subtitle_bn: string;
    approval_status: PublicationStatus;
    pending_note_bn: string;
  }>
): Promise<FoodMenuSection> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return updateMockFoodSection(actor, id, patch);
  }

  const eventId = await getActiveEventIdFromSupabase();
  const { data, error } = await supabase
    .from("food_menu_sections")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "FOOD_SECTION_UPDATED",
    entity_type: "food_menu_sections",
    entity_id: id,
    details: { patch, actor_name: actor.name_bn },
  });
  return data as FoodMenuSection;
}

export async function createFoodItem(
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
): Promise<FoodMenuItem> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return createMockFoodItem(actor, input);
  }

  const eventId = await getActiveEventIdFromSupabase();
  const { data, error } = await supabase
    .from("food_menu_items")
    .insert({
      event_id: eventId,
      section_key: input.section_key,
      name_bn: input.name_bn,
      description_bn: input.description_bn,
      image_url: input.image_url || null,
      publication_status: input.publication_status,
      display_order: input.display_order,
      is_active: input.is_active,
    })
    .select("*")
    .single();
  if (error) throw error;

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "FOOD_ITEM_CREATED",
    entity_type: "food_menu_items",
    entity_id: data.id,
    details: { name_bn: input.name_bn, actor_name: actor.name_bn },
  });
  return data as FoodMenuItem;
}

export async function updateFoodItem(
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
): Promise<FoodMenuItem> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return updateMockFoodItem(actor, id, patch);
  }

  const eventId = await getActiveEventIdFromSupabase();
  const { data, error } = await supabase
    .from("food_menu_items")
    .update({
      ...patch,
      ...(patch.image_url === "" ? { image_url: null } : {}),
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
    action: "FOOD_ITEM_UPDATED",
    entity_type: "food_menu_items",
    entity_id: id,
    details: { patch, actor_name: actor.name_bn },
  });
  return data as FoodMenuItem;
}

export async function deleteFoodItem(
  actor: AdminSessionUser,
  id: string
): Promise<void> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    deleteMockFoodItem(actor, id);
    return;
  }

  const eventId = await getActiveEventIdFromSupabase();
  const { error } = await supabase.from("food_menu_items").delete().eq("id", id);
  if (error) throw error;

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "FOOD_ITEM_DELETED",
    entity_type: "food_menu_items",
    entity_id: id,
    details: { actor_name: actor.name_bn },
  });
}

export async function createPicnicGame(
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
): Promise<PicnicGame> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return createMockPicnicGame(actor, input);
  }

  const eventId = await getActiveEventIdFromSupabase();
  const { data, error } = await supabase
    .from("picnic_games")
    .insert({
      event_id: eventId,
      ...input,
      image_url: input.image_url || null,
    })
    .select("*")
    .single();
  if (error) throw error;

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "GAME_CREATED",
    entity_type: "picnic_games",
    entity_id: data.id,
    details: { name_bn: input.name_bn, actor_name: actor.name_bn },
  });
  return data as PicnicGame;
}

export async function updatePicnicGame(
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
): Promise<PicnicGame> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return updateMockPicnicGame(actor, id, patch);
  }

  const eventId = await getActiveEventIdFromSupabase();
  const { data, error } = await supabase
    .from("picnic_games")
    .update({
      ...patch,
      ...(patch.image_url === "" ? { image_url: null } : {}),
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
    action: "GAME_UPDATED",
    entity_type: "picnic_games",
    entity_id: id,
    details: { patch, actor_name: actor.name_bn },
  });
  return data as PicnicGame;
}

export async function deletePicnicGame(
  actor: AdminSessionUser,
  id: string
): Promise<void> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    deleteMockPicnicGame(actor, id);
    return;
  }

  const eventId = await getActiveEventIdFromSupabase();
  const { error } = await supabase.from("picnic_games").delete().eq("id", id);
  if (error) throw error;

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "GAME_DELETED",
    entity_type: "picnic_games",
    entity_id: id,
    details: { actor_name: actor.name_bn },
  });
}

export async function createEntertainmentActivity(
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
): Promise<EntertainmentActivity> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return createMockEntertainmentActivity(actor, input);
  }

  const eventId = await getActiveEventIdFromSupabase();
  const { data, error } = await supabase
    .from("entertainment_activities")
    .insert({
      event_id: eventId,
      ...input,
      image_url: input.image_url || null,
      config_json: input.config_json ?? {},
    })
    .select("*")
    .single();
  if (error) throw error;

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "ACTIVITY_CREATED",
    entity_type: "entertainment_activities",
    entity_id: data.id,
    details: { title_bn: input.title_bn, actor_name: actor.name_bn },
  });
  return data as EntertainmentActivity;
}

export async function updateEntertainmentActivity(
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
): Promise<EntertainmentActivity> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return updateMockEntertainmentActivity(actor, id, patch);
  }

  const eventId = await getActiveEventIdFromSupabase();
  const { data, error } = await supabase
    .from("entertainment_activities")
    .update({
      ...patch,
      ...(patch.image_url === "" ? { image_url: null } : {}),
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
    action: "ACTIVITY_UPDATED",
    entity_type: "entertainment_activities",
    entity_id: id,
    details: { patch, actor_name: actor.name_bn },
  });
  return data as EntertainmentActivity;
}

export async function deleteEntertainmentActivity(
  actor: AdminSessionUser,
  id: string
): Promise<void> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    deleteMockEntertainmentActivity(actor, id);
    return;
  }

  const eventId = await getActiveEventIdFromSupabase();
  const { error } = await supabase
    .from("entertainment_activities")
    .delete()
    .eq("id", id);
  if (error) throw error;

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "ACTIVITY_DELETED",
    entity_type: "entertainment_activities",
    entity_id: id,
    details: { actor_name: actor.name_bn },
  });
}

export async function createScheduleItem(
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
): Promise<EventScheduleItem> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return createMockScheduleItem(actor, input);
  }

  const eventId = await getActiveEventIdFromSupabase();
  const rangeDisplay =
    input.time_range_display.trim() ||
    (input.end_time_label.trim()
      ? `${input.start_time_label.trim()}–${input.end_time_label.trim()}`
      : input.start_time_label.trim());

  const { data, error } = await supabase
    .from("event_schedule_items")
    .insert({
      event_id: eventId,
      ...input,
      time_range_display: rangeDisplay,
    })
    .select("*")
    .single();
  if (error) throw error;

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "SCHEDULE_CREATED",
    entity_type: "event_schedule_items",
    entity_id: data.id,
    details: { title_bn: input.title_bn, actor_name: actor.name_bn },
  });
  return data as EventScheduleItem;
}

export async function updateScheduleItem(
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
): Promise<EventScheduleItem> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return updateMockScheduleItem(actor, id, patch);
  }

  const eventId = await getActiveEventIdFromSupabase();
  const { data, error } = await supabase
    .from("event_schedule_items")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "SCHEDULE_UPDATED",
    entity_type: "event_schedule_items",
    entity_id: id,
    details: { patch, actor_name: actor.name_bn },
  });
  return data as EventScheduleItem;
}

export async function deleteScheduleItem(
  actor: AdminSessionUser,
  id: string
): Promise<void> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    deleteMockScheduleItem(actor, id);
    return;
  }

  const eventId = await getActiveEventIdFromSupabase();
  const { error } = await supabase
    .from("event_schedule_items")
    .delete()
    .eq("id", id);
  if (error) throw error;

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "SCHEDULE_DELETED",
    entity_type: "event_schedule_items",
    entity_id: id,
    details: { actor_name: actor.name_bn },
  });
}

export async function pickLuckyDrawWinner(
  actor: AdminSessionUser,
  activityId: string,
  prizeBn: string
): Promise<{ activity: EntertainmentActivity; winner: LuckyDrawWinnerEntry }> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return pickMockLuckyDrawWinner(actor, activityId, prizeBn);
  }

  const eventId = await getActiveEventIdFromSupabase();
  const { data: actData, error: actErr } = await supabase
    .from("entertainment_activities")
    .select("*")
    .eq("id", activityId)
    .single();
  if (actErr || !actData) {
    throw new MockStoreError("NOT_FOUND", "র‍্যাফল ড্র আয়োজনটি পাওয়া যায়নি।", 404);
  }

  const activity = actData as EntertainmentActivity;
  const existingWinners = activity.config_json?.winners ?? [];
  const wonSet = new Set(existingWinners.map((w) => w.ticket_serial));

  const { data: parts, error: pErr } = await supabase
    .from("participants")
    .select("id, name, ticket_serial, registrations!inner(channel, registration_status)")
    .eq("event_id", eventId)
    .not("registrations.registration_status", "in", "(REJECTED,VOID)")
    .gt("ticket_serial", 0);

  if (pErr) throw pErr;

  type ParticipantRow = {
    id: string;
    name: string;
    ticket_serial: number;
    registrations: { channel: string; registration_status: string };
  };

  const eligible = ((parts || []) as unknown as ParticipantRow[]).filter(
    (p) => !wonSet.has(String(p.ticket_serial).padStart(3, "0"))
  );

  if (eligible.length === 0) {
    throw new MockStoreError(
      "NO_ELIGIBLE_PARTICIPANTS",
      "র‍্যাফল ড্রয়ের জন্য এই মুহূর্তে কোনো অব্যবহৃত বৈধ নিবন্ধিত টিকিট পাওয়া যায়নি।",
      400
    );
  }

  const picked = eligible[crypto.randomInt(0, eligible.length)];
  const ticketTypeBn =
    picked.registrations?.channel === "OFFLINE_BOOK"
      ? "পেপার বুক টিকিট"
      : "ডিজিটাল টিকিট";

  const winner: LuckyDrawWinnerEntry = {
    id: crypto.randomUUID(),
    prize_bn: prizeBn,
    ticket_serial: String(picked.ticket_serial).padStart(3, "0"),
    winner_name_bn: picked.name,
    ticket_type_bn: ticketTypeBn,
    drawn_at: new Date().toISOString(),
  };

  const updatedConfig: ActivityConfigJson = {
    ...(activity.config_json ?? {}),
    winners: [...existingWinners, winner],
  };

  const { data: updatedAct, error: updErr } = await supabase
    .from("entertainment_activities")
    .update({
      config_json: updatedConfig,
      updated_at: new Date().toISOString(),
    })
    .eq("id", activityId)
    .select("*")
    .single();
  if (updErr) throw updErr;

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "LUCKY_DRAW_WINNER_SELECTED",
    entity_type: "entertainment_activities",
    entity_id: activityId,
    details: { winner, actor_name: actor.name_bn },
  });

  return { activity: updatedAct as EntertainmentActivity, winner };
}
