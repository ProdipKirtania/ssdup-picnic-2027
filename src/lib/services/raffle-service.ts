import {
  getMockRaffleOverview,
  lockMockRafflePool,
  MockStoreError,
  redrawMockRaffleWinner,
  resetMockRaffleSession,
  runMockRaffleDraw,
} from "@/lib/mock/store";
import {
  buildRaffleWhatsappAnnouncement,
  computeRafflePoolHash,
  cryptographicShuffle,
} from "@/lib/raffle-engine";
import { getActiveEventIdFromSupabase } from "@/lib/services/supabase-helpers";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { AdminSessionUser } from "@/types/admin";
import type {
  RaffleDrawMode,
  RaffleDrawRecord,
  RaffleEligibleParticipant,
  RaffleOverviewData,
  RafflePoolConfig,
  RaffleWinnerRecord,
} from "@/types/raffle";

async function sbComputeEligibleRafflePool(
  supabase: NonNullable<ReturnType<typeof getSupabaseServerClient>>,
  eventId: string,
  config: RafflePoolConfig
): Promise<{
  pool: RaffleEligibleParticipant[];
  prizeCategories: string[];
  eventTitle: string;
}> {
  const [evRes, invRes, partsRes, regsRes, famsRes, winRes, actRes, memRes, drawRes] =
    await Promise.all([
      supabase.from("events").select("title_bn").eq("id", eventId).single(),
      supabase.from("ticket_inventory").select("*").eq("event_id", eventId),
      supabase.from("participants").select("*").eq("event_id", eventId),
      supabase.from("registrations").select("*").eq("event_id", eventId),
      supabase.from("families").select("id, tracking_code").eq("event_id", eventId),
      supabase
        .from("raffle_winners")
        .select("participant_id, status, draw_id")
        .eq("event_id", eventId),
      supabase
        .from("entertainment_activities")
        .select("config_json")
        .eq("event_id", eventId)
        .eq("activity_type", "LUCKY_DRAW")
        .maybeSingle(),
      supabase.from("committee_members").select("name_bn").eq("event_id", eventId),
      supabase
        .from("raffle_draws")
        .select("id")
        .eq("event_id", eventId)
        .eq("status", "LOCKED")
        .order("created_at", { ascending: false })
        .limit(1),
    ]);

  const partMap = new Map((partsRes.data || []).map((p) => [p.id, p]));
  const regMap = new Map((regsRes.data || []).map((r) => [r.id, r]));
  const famMap = new Map((famsRes.data || []).map((f) => [f.id, f]));
  const lockedDrawId = drawRes.data?.[0]?.id ?? null;
  const activeWinnerIds = new Set(
    (winRes.data || [])
      .filter(
        (w) =>
          w.status === "ACTIVE" ||
          (lockedDrawId && w.draw_id === lockedDrawId && w.status === "REDRAWN_VOID")
      )
      .map((w) => w.participant_id)
  );
  const committeeNames = new Set(
    (memRes.data || []).map((m) => String(m.name_bn || "").trim().toLowerCase())
  );

  const pool: RaffleEligibleParticipant[] = [];
  for (const inv of invRes.data || []) {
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
    if (!config.include_under_3 && p.age_category_code === "UNDER_3") continue;
    if (!config.include_committee && committeeNames.has(p.name.trim().toLowerCase())) {
      continue;
    }
    if (activeWinnerIds.has(p.id)) continue;

    const fam = famMap.get(p.family_id);
    pool.push({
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

  const rawCats = actRes.data?.config_json?.prize_categories;
  const prizeCategories =
    Array.isArray(rawCats) && rawCats.length > 0
      ? (rawCats as string[])
      : [
          "প্রথম মেগা পুরস্কার",
          "দ্বিতীয় পুরস্কার",
          "তৃতীয় পুরস্কার",
          "বিশেষ সান্ত্বনা পুরস্কার",
        ];

  return {
    pool: pool.sort((a, b) => a.ticket_serial - b.ticket_serial),
    prizeCategories,
    eventTitle: evRes.data?.title_bn || "সার্বজনীন আনন্দ ভ্রমণ ২০২৭",
  };
}

async function sbSyncLuckyDrawWinners(
  supabase: NonNullable<ReturnType<typeof getSupabaseServerClient>>,
  eventId: string
): Promise<void> {
  const { data: activeWinners } = await supabase
    .from("raffle_winners")
    .select("*")
    .eq("event_id", eventId)
    .eq("status", "ACTIVE")
    .order("prize_rank", { ascending: true });

  const { data: lucky } = await supabase
    .from("entertainment_activities")
    .select("id, config_json")
    .eq("event_id", eventId)
    .eq("activity_type", "LUCKY_DRAW")
    .maybeSingle();

  if (lucky) {
    const nextConfig = {
      ...(lucky.config_json || {}),
      winners: (activeWinners || []).map((w) => ({
        id: w.id,
        prize_bn: w.prize_title_bn,
        ticket_serial: w.ticket_code,
        winner_name_bn: w.winner_name_bn,
        ticket_type_bn: w.ticket_type_bn,
        drawn_at: w.drawn_at,
      })),
    };
    await supabase
      .from("entertainment_activities")
      .update({ config_json: nextConfig, updated_at: new Date().toISOString() })
      .eq("id", lucky.id);
  }
}

export async function getRaffleOverview(
  overrideConfig?: Partial<RafflePoolConfig>
): Promise<RaffleOverviewData> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return getMockRaffleOverview(overrideConfig);
  }

  const eventId = await getActiveEventIdFromSupabase(supabase);
  const { data: draws } = await supabase
    .from("raffle_draws")
    .select("*")
    .eq("event_id", eventId)
    .eq("status", "LOCKED")
    .order("created_at", { ascending: false })
    .limit(1);

  const rawDraw = draws?.[0] ?? null;
  const activeDraw: RaffleDrawRecord | null = rawDraw
    ? {
        id: rawDraw.id,
        event_id: rawDraw.event_id,
        draw_mode: rawDraw.draw_mode,
        config: {
          include_under_3: rawDraw.include_under_3,
          include_committee: rawDraw.include_committee,
          include_unpaid: rawDraw.include_unpaid,
        },
        pool_hash_sha256: rawDraw.pool_hash_sha256,
        eligible_count: rawDraw.eligible_count,
        status: rawDraw.status,
        created_by_name: rawDraw.created_by_name,
        created_at: rawDraw.created_at,
      }
    : null;

  const config: RafflePoolConfig = {
    include_under_3:
      overrideConfig?.include_under_3 ?? activeDraw?.config.include_under_3 ?? false,
    include_committee:
      overrideConfig?.include_committee ?? activeDraw?.config.include_committee ?? true,
    include_unpaid:
      overrideConfig?.include_unpaid ?? activeDraw?.config.include_unpaid ?? false,
  };

  const { pool, prizeCategories, eventTitle } = await sbComputeEligibleRafflePool(
    supabase,
    eventId,
    config
  );

  let winnersQuery = supabase
    .from("raffle_winners")
    .select("*")
    .eq("event_id", eventId);
  if (activeDraw) {
    winnersQuery = winnersQuery.eq("draw_id", activeDraw.id);
  }
  const { data: rawWinners } = await winnersQuery;
  const allWinners = (rawWinners || []) as RaffleWinnerRecord[];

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
      eventTitle,
      activeWinners
    ),
  };
}

export async function lockRafflePool(
  actor: AdminSessionUser,
  drawMode: RaffleDrawMode,
  config: RafflePoolConfig
): Promise<RaffleOverviewData> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return lockMockRafflePool(actor, drawMode, config);
  }

  const eventId = await getActiveEventIdFromSupabase(supabase);
  await supabase
    .from("raffle_draws")
    .update({ status: "COMPLETED" })
    .eq("event_id", eventId)
    .eq("status", "LOCKED");

  const { pool } = await sbComputeEligibleRafflePool(supabase, eventId, config);
  if (pool.length === 0) {
    throw new MockStoreError(
      "EMPTY_RAFFLE_POOL",
      "বর্তমান শর্তে র‍্যাফল ড্রয়ের জন্য কোনো যোগ্য টিকিট পাওয়া যায়নি।",
      400
    );
  }

  const poolHash = computeRafflePoolHash(pool);
  const { data: drawRow, error } = await supabase
    .from("raffle_draws")
    .insert({
      event_id: eventId,
      draw_mode: drawMode,
      include_under_3: config.include_under_3,
      include_committee: config.include_committee,
      include_unpaid: config.include_unpaid,
      pool_hash_sha256: poolHash,
      eligible_count: pool.length,
      status: "LOCKED",
      created_by_name: actor.name_bn,
    })
    .select("*")
    .single();
  if (error) throw error;

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "RAFFLE_POOL_LOCKED",
    entity_type: "raffle_draws",
    entity_id: drawRow.id,
    details: { draw_mode: drawMode, eligible_count: pool.length, pool_hash_sha256: poolHash },
  });

  return getRaffleOverview(config);
}

export async function runRaffleDraw(
  actor: AdminSessionUser,
  input: {
    prize_title_bn?: string;
    count?: number;
    draw_mode?: RaffleDrawMode;
  }
): Promise<{ newly_drawn: RaffleWinnerRecord[]; overview: RaffleOverviewData }> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return runMockRaffleDraw(actor, input);
  }

  const eventId = await getActiveEventIdFromSupabase(supabase);
  const overview0 = await getRaffleOverview();
  const activeDraw = overview0.active_draw;
  if (!activeDraw) {
    throw new MockStoreError(
      "NO_LOCKED_POOL",
      "ড্র শুরু করার আগে অনুগ্রহ করে যোগ্য টিকিট পুল লক করুন।",
      400
    );
  }

  const { pool, prizeCategories } = await sbComputeEligibleRafflePool(
    supabase,
    eventId,
    activeDraw.config
  );
  if (pool.length === 0) {
    throw new MockStoreError(
      "POOL_EXHAUSTED",
      "যোগ্য পুলের সকল টিকিট ইতিমধ্যেই বিজয়ী হয়েছে বা আর অবশিষ্ট নেই।",
      409
    );
  }

  const shuffled = cryptographicShuffle(pool);
  const mode = input.draw_mode ?? activeDraw.draw_mode;
  const existingCount = overview0.winners.length;
  const rowsToInsert: Array<Omit<RaffleWinnerRecord, "id" | "drawn_at"> & { event_id: string }> = [];

  if (mode === "TIER_ALL") {
    const existingPrizes = new Set(overview0.winners.map((w) => w.prize_title_bn));
    const pending = prizeCategories.filter((p) => !existingPrizes.has(p));
    const targets = pending.length > 0 ? pending : prizeCategories;
    const drawN = Math.min(targets.length, shuffled.length);
    for (let i = 0; i < drawN; i++) {
      const w = shuffled[i];
      rowsToInsert.push({
        event_id: eventId,
        draw_id: activeDraw.id,
        prize_rank: existingCount + i + 1,
        prize_title_bn: targets[i],
        participant_id: w.participant_id,
        ticket_inventory_id: w.ticket_inventory_id,
        ticket_code: w.ticket_code,
        ticket_serial: w.ticket_serial,
        winner_name_bn: w.name,
        tracking_code: w.tracking_code,
        ticket_type_bn:
          w.channel === "OFFLINE_PREPRINTED" || w.channel === "OFFLINE_BOOK"
            ? "ফিজিক্যাল/প্রি-প্রিন্টেড"
            : "ডিজিটাল",
        status: "ACTIVE",
        redraw_reason: "",
        drawn_by_name: actor.name_bn,
      });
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
    const prizeTitle = input.prize_title_bn?.trim() || prizeCategories[0];
    for (let i = 0; i < reqCount; i++) {
      const w = shuffled[i];
      rowsToInsert.push({
        event_id: eventId,
        draw_id: activeDraw.id,
        prize_rank: existingCount + i + 1,
        prize_title_bn: reqCount > 1 ? `${prizeTitle} (#${i + 1})` : prizeTitle,
        participant_id: w.participant_id,
        ticket_inventory_id: w.ticket_inventory_id,
        ticket_code: w.ticket_code,
        ticket_serial: w.ticket_serial,
        winner_name_bn: w.name,
        tracking_code: w.tracking_code,
        ticket_type_bn:
          w.channel === "OFFLINE_PREPRINTED" || w.channel === "OFFLINE_BOOK"
            ? "ফিজিক্যাল/প্রি-প্রিন্টেড"
            : "ডিজিটাল",
        status: "ACTIVE",
        redraw_reason: "",
        drawn_by_name: actor.name_bn,
      });
    }
  }

  const { data: inserted, error } = await supabase
    .from("raffle_winners")
    .insert(rowsToInsert)
    .select("*");
  if (error) throw error;

  await sbSyncLuckyDrawWinners(supabase, eventId);
  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "RAFFLE_DRAW_EXECUTED",
    entity_type: "raffle_winners",
    entity_id: activeDraw.id,
    details: { mode, count: rowsToInsert.length },
  });

  return {
    newly_drawn: (inserted || []) as RaffleWinnerRecord[],
    overview: await getRaffleOverview(activeDraw.config),
  };
}

export async function redrawRaffleWinner(
  actor: AdminSessionUser,
  winnerId: string,
  reason: string
): Promise<{ replacement: RaffleWinnerRecord; overview: RaffleOverviewData }> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return redrawMockRaffleWinner(actor, winnerId, reason);
  }

  const eventId = await getActiveEventIdFromSupabase(supabase);
  const { data: target, error: tErr } = await supabase
    .from("raffle_winners")
    .select("*")
    .eq("id", winnerId)
    .eq("status", "ACTIVE")
    .single();
  if (tErr || !target) {
    throw new MockStoreError("NOT_FOUND", "সক্রিয় বিজয়ী রেকর্ডটি পাওয়া যায়নি।", 404);
  }

  const { data: drawRow } = await supabase
    .from("raffle_draws")
    .select("*")
    .eq("id", target.draw_id)
    .single();
  if (!drawRow) {
    throw new MockStoreError("DRAW_NOT_FOUND", "ড্র সেশন পাওয়া যায়নি।", 404);
  }

  await supabase
    .from("raffle_winners")
    .update({ status: "REDRAWN_VOID", redraw_reason: reason })
    .eq("id", winnerId);

  const { data: prevDrawWinners } = await supabase
    .from("raffle_winners")
    .select("participant_id")
    .eq("draw_id", drawRow.id);
  const excludedIds = new Set((prevDrawWinners || []).map((w) => w.participant_id));

  const config: RafflePoolConfig = {
    include_under_3: drawRow.include_under_3,
    include_committee: drawRow.include_committee,
    include_unpaid: drawRow.include_unpaid,
  };
  const { pool } = await sbComputeEligibleRafflePool(supabase, eventId, config);
  const candidates = pool.filter((p) => !excludedIds.has(p.participant_id));
  if (candidates.length === 0) {
    throw new MockStoreError(
      "POOL_EXHAUSTED",
      "পুনঃড্র করার মতো আর কোনো যোগ্য টিকিট অবশিষ্ট নেই।",
      409
    );
  }

  const chosen = cryptographicShuffle(candidates)[0];
  const { data: inserted, error: iErr } = await supabase
    .from("raffle_winners")
    .insert({
      event_id: eventId,
      draw_id: drawRow.id,
      prize_rank: target.prize_rank,
      prize_title_bn: target.prize_title_bn,
      participant_id: chosen.participant_id,
      ticket_inventory_id: chosen.ticket_inventory_id,
      ticket_code: chosen.ticket_code,
      ticket_serial: chosen.ticket_serial,
      winner_name_bn: chosen.name,
      tracking_code: chosen.tracking_code,
      ticket_type_bn:
        chosen.channel === "OFFLINE_PREPRINTED" || chosen.channel === "OFFLINE_BOOK"
          ? "ফিজিক্যাল/প্রি-প্রিন্টেড"
          : "ডিজিটাল",
      status: "ACTIVE",
      redraw_reason: "",
      drawn_by_name: actor.name_bn,
    })
    .select("*")
    .single();
  if (iErr || !inserted) throw iErr;

  await sbSyncLuckyDrawWinners(supabase, eventId);
  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "RAFFLE_REDRAWN",
    entity_type: "raffle_winners",
    entity_id: inserted.id,
    details: { voided_ticket_code: target.ticket_code, replacement_ticket_code: chosen.ticket_code, reason },
  });

  return {
    replacement: inserted as RaffleWinnerRecord,
    overview: await getRaffleOverview(config),
  };
}

export async function resetRaffleSession(
  actor: AdminSessionUser,
  reason: string
): Promise<RaffleOverviewData> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return resetMockRaffleSession(actor, reason);
  }
  const eventId = await getActiveEventIdFromSupabase(supabase);
  await supabase
    .from("raffle_draws")
    .update({ status: "CANCELLED" })
    .eq("event_id", eventId)
    .eq("status", "LOCKED");
  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "RAFFLE_SESSION_RESET",
    entity_type: "raffle_draws",
    details: { reason },
  });
  return getRaffleOverview();
}
