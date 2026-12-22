import type { FeeTier } from "@/types/picnic";

export interface AgeResolutionResult {
  matchedTier: FeeTier | null;
  isAmbiguousBoundary: boolean;
  ambiguousReasonBn: string | null;
  candidateCodes: string[];
}

/**
 * Resolves an integer age against configurable `fee_structures`.
 * When `ageBoundariesApproved` is false, ages 3 and 8 are NOT silently assumed:
 * they are flagged as pending committee boundary clarification so the user can
 * explicitly select the applicable category.
 */
export function resolveAgeCategory(
  age: number | null | undefined,
  tiers: FeeTier[],
  ageBoundariesApproved: boolean
): AgeResolutionResult {
  if (age === null || age === undefined || Number.isNaN(age)) {
    return {
      matchedTier: null,
      isAmbiguousBoundary: false,
      ambiguousReasonBn: null,
      candidateCodes: [],
    };
  }

  if (!ageBoundariesApproved && age === 3) {
    return {
      matchedTier: null,
      isAmbiguousBoundary: true,
      ambiguousReasonBn:
        "বয়স ৩ বছরের সীমা কমিটির অনুমোদনের অপেক্ষায় রয়েছে ('অনূর্ধ্ব ৩' নাকি '৪–৮ বছর')। অনুগ্রহ করে নিচে থেকে সঠিক ফি ক্যাটাগরি নির্বাচন করুন।",
      candidateCodes: ["UNDER_3", "AGE_4_8"],
    };
  }

  if (!ageBoundariesApproved && age === 8) {
    return {
      matchedTier: null,
      isAmbiguousBoundary: true,
      ambiguousReasonBn:
        "বয়স ৮ বছরের সীমায় ওভারল্যাপ রয়েছে ('৪–৮ বছর' নাকি '৮+')। অনুগ্রহ করে নিচে থেকে প্রযোজ্য ফি ক্যাটাগরি নির্বাচন করুন।",
      candidateCodes: ["AGE_4_8", "AGE_8_PLUS"],
    };
  }

  const matched = tiers.find((tier) => {
    const minOk = tier.min_age === null || age >= tier.min_age;
    const maxOk = tier.max_age === null || age <= tier.max_age;
    return minOk && maxOk;
  });

  return {
    matchedTier: matched ?? null,
    isAmbiguousBoundary: false,
    ambiguousReasonBn: null,
    candidateCodes: matched ? [matched.code] : [],
  };
}

export function calculateFamilyTotal(
  memberCategoryCodes: string[],
  tiers: FeeTier[]
): number {
  const tierMap = new Map(tiers.map((t) => [t.code, t]));
  return memberCategoryCodes.reduce((sum, code) => {
    const tier = tierMap.get(code);
    return sum + (tier ? tier.fee_amount : 0);
  }, 0);
}
