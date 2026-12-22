import type { SupabaseClient } from "@supabase/supabase-js";
import type { CheckInType, CheckinBootstrapData, OperationalCheckinParticipant } from "@/types/phase4";

export const CHECK_TYPE_LABELS_BN: Record<CheckInType, string> = {
  GATE_ARRIVAL: "ভেন্যু গেট চেক-ইন",
  BUS_GOING: "বাসে যাওয়া চেক-ইন",
  BUS_RETURN: "ফিরতি বাস চেক-ইন",
  FOOD_BREAKFAST: "সকালের নাশতা",
  FOOD_LUNCH: "দুপুরের খাবার",
  FOOD_SNACKS: "বিকেলের নাশতা",
};

export function extractErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === "object" && "message" in err) {
    return String((err as { message: unknown }).message);
  }
  return String(err);
}

export async function getActiveEventIdFromSupabase(
  supabase: SupabaseClient,
  slug = "ananda-bhromon-2027"
): Promise<string> {
  const { data, error } = await supabase
    .from("events")
    .select("id")
    .eq("slug", slug)
    .single();
  if (error || !data) {
    throw new Error("Active event not found in Supabase");
  }
  return data.id;
}

export function resolveBuildingDisplayName(
  buildingsMap: Map<string, { name_bn: string; is_other?: boolean }>,
  buildingId: string | null | undefined,
  customBuildingName: string | null | undefined
): string {
  const custom = (customBuildingName || "").trim();
  if (!buildingId) {
    return custom || "উল্লেখ নেই (Not Specified)";
  }
  const b = buildingsMap.get(buildingId);
  if (!b) return custom || "উল্লেখ নেই (Not Specified)";
  return b.is_other && custom ? `${b.name_bn} — ${custom}` : b.name_bn;
}

export function computeFoodSummary(
  participants: OperationalCheckinParticipant[]
): CheckinBootstrapData["food_summary"] {
  const totalEligible = participants.length;
  const amishEligible = participants.filter((p) => p.food_preference === "আমিষ").length;
  const vegEligible = participants.filter((p) => p.food_preference === "নিরামিষ").length;

  const breakfastRedeemed = participants.filter((p) => Boolean(p.checks.FOOD_BREAKFAST)).length;
  const lunchAmishRedeemed = participants.filter(
    (p) => p.food_preference === "আমিষ" && Boolean(p.checks.FOOD_LUNCH)
  ).length;
  const lunchVegRedeemed = participants.filter(
    (p) => p.food_preference === "নিরামিষ" && Boolean(p.checks.FOOD_LUNCH)
  ).length;
  const snacksRedeemed = participants.filter((p) => Boolean(p.checks.FOOD_SNACKS)).length;

  return {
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
  };
}
