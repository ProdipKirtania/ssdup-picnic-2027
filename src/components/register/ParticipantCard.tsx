"use client";

import {
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Pencil,
  Phone,
  Trash2,
  User,
  Utensils,
} from "lucide-react";
import { ParticipantPhotoCapture } from "@/components/ParticipantPhotoCapture";
import { formatBdt, normalizeBdPhone, normalizeDigits, toBengaliDigits } from "@/lib/bengali";
import { resolveAgeCategory } from "@/lib/fee";
import type { FeeTier, FoodPreference, TShirtSize } from "@/types/picnic";

export interface MemberDraft {
  localId: string;
  name: string;
  ageInput: string;
  age_category_code: string;
  food_preference: FoodPreference;
  usePrimaryPhone: boolean;
  phone: string;
  usePrimaryAddress: boolean;
  address: string;
  tshirt_size: TShirtSize;
  special_needs: string;
  remarks: string;
  photo_url: string | null;
  showExtra: boolean;
}

interface ParticipantCardProps {
  index: number;
  member: MemberDraft;
  isPrimaryMember: boolean;
  primaryPhone: string;
  primaryAddress: string;
  canRemove: boolean;
  isExpanded: boolean;
  feeTiers: FeeTier[];
  clientRequestId: string;
  errors: Record<string, string>;
  onToggleExpand: () => void;
  onRemove: () => void;
  onChange: (patch: Partial<MemberDraft>) => void;
  onAgeChange: (rawAge: string) => void;
}

export function ParticipantCard({
  index,
  member,
  isPrimaryMember,
  primaryPhone,
  primaryAddress,
  canRemove,
  isExpanded,
  feeTiers,
  clientRequestId,
  errors,
  onToggleExpand,
  onRemove,
  onChange,
  onAgeChange,
}: ParticipantCardProps) {
  const tierMap = new Map(feeTiers.map((t) => [t.code, t]));
  const selectedTier = tierMap.get(member.age_category_code) || null;
  const parsedAge = member.ageInput.trim()
    ? Number.parseInt(normalizeDigits(member.ageInput), 10)
    : null;
  const expectedResolution =
    parsedAge !== null && !Number.isNaN(parsedAge)
      ? resolveAgeCategory(parsedAge, feeTiers, true)
      : null;

  const hasMemberError = Boolean(
    errors[`member_${index}_name`] ||
      errors[`member_${index}_age`] ||
      errors[`member_${index}_category`] ||
      errors[`member_${index}_phone`] ||
      errors[`member_${index}_address`]
  );

  // Compact summary view (used for completed family cards when editing another card)
  if (!isExpanded) {
    return (
      <section
        aria-label={`সদস্য ${toBengaliDigits(index + 1)} সংক্ষিপ্ত কার্ড`}
        className={`rounded-2xl border bg-white p-4 shadow-xs transition ${
          hasMemberError
            ? "border-red-400 bg-red-50/30"
            : "border-[#78A98B]/60 hover:border-[#286B50]"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#286B50] text-xs font-bold text-white">
              {toBengaliDigits(index + 1)}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="truncate text-base font-bold text-[#26352D]">
                  {member.name.trim() || `অংশগ্রহণকারী ${toBengaliDigits(index + 1)}`}
                </h3>
                {isPrimaryMember && (
                  <span className="rounded-full bg-[#DFF0E3] px-2 py-0.5 text-[11px] font-bold text-[#286B50]">
                    প্রধান সদস্য
                  </span>
                )}
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                <span>
                  বয়স:{" "}
                  <strong className="text-slate-900">
                    {member.ageInput.trim()
                      ? `${toBengaliDigits(member.ageInput)} বছর`
                      : "উল্লেখিত নয়"}
                  </strong>
                </span>
                <span>•</span>
                <span>{selectedTier ? selectedTier.label_bn : "ক্যাটাগরি বাকি"}</span>
                <span>•</span>
                <span>{member.food_preference}</span>
                {member.photo_url && (
                  <>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#286B50]">
                      <Camera className="h-3.5 w-3.5" />
                      ছবি যুক্ত
                    </span>
                  </>
                )}
              </div>

              {hasMemberError && (
                <p className="mt-1 text-xs font-bold text-[#B91C1C]">
                  তথ্য অসম্পূর্ণ — অনুগ্রহ করে সম্পাদনা করে পূরণ করুন।
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-xl bg-[#FFF8E9] px-3 py-1.5 text-xs font-bold text-[#286B50] ring-1 ring-[#F5C65D]/60">
              {selectedTier ? formatBdt(selectedTier.fee_amount, true) : "৳—"}
            </span>
            <button
              type="button"
              onClick={onToggleExpand}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#286B50]/35 bg-[#DFF0E3]/60 px-3 text-xs font-bold text-[#286B50] hover:bg-[#DFF0E3]"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>সম্পাদনা</span>
            </button>
            {canRemove && (
              <button
                type="button"
                onClick={onRemove}
                aria-label={`সদস্য ${toBengaliDigits(index + 1)} বাদ দিন`}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-red-200 text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label={`সদস্য ${toBengaliDigits(index + 1)} ফর্ম`}
      className="rounded-2xl border-2 border-[#286B50]/35 bg-white p-4 shadow-sm sm:p-5"
    >
      {/* Card Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#DFF0E3] pb-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#286B50] text-xs font-bold text-white">
            {toBengaliDigits(index + 1)}
          </span>
          <div>
            <h3 className="text-base font-bold text-[#286B50]">
              সদস্য {toBengaliDigits(index + 1)}
              {isPrimaryMember ? " (প্রধান নিবন্ধনকারী)" : ""}
            </h3>
            {selectedTier && (
              <p className="text-[11px] font-semibold text-slate-600">
                ক্যাটাগরি: {selectedTier.label_bn} • {selectedTier.age_range_note_bn}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-xl bg-[#FFF8E9] px-3 py-1.5 text-xs font-bold text-[#286B50] ring-1 ring-[#F5C65D]/70">
            {selectedTier
              ? formatBdt(selectedTier.fee_amount, true)
              : "বয়স লিখুন"}
          </span>

          {canRemove && (
            <button
              type="button"
              onClick={onRemove}
              aria-label={`সদস্য ${toBengaliDigits(index + 1)} মুছুন`}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-red-200 text-red-600 hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="space-y-4">
        {/* Full Name */}
        <div>
          <label
            htmlFor={`member-${index}-name`}
            className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-[#26352D]"
          >
            <User className="h-4 w-4 text-[#286B50]" />
            <span>
              অংশগ্রহণকারীর পূর্ণ নাম <span className="text-[#B91C1C]">*</span>
            </span>
          </label>
          <input
            id={`member-${index}-name`}
            type="text"
            value={member.name}
            onChange={(e) => onChange({ name: e.target.value })}
            placeholder="পূর্ণ নাম লিখুন (যেমন: অনির্বাণ রায়)"
            className="min-h-[48px] w-full rounded-xl border border-[#78A98B] bg-white px-3.5 text-base text-[#26352D] placeholder:text-slate-400 focus:border-[#286B50] focus:outline-none focus:ring-2 focus:ring-[#286B50]/20"
          />
          {errors[`member_${index}_name`] && (
            <p className="mt-1 text-xs font-semibold text-[#B91C1C]">
              {errors[`member_${index}_name`]}
            </p>
          )}
        </div>

        {/* Age (Required) & Auto-Calculated Fee Category */}
        <div className="rounded-xl border border-[#DFF0E3] bg-[#FFF8E9]/60 p-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
            <div className="sm:col-span-5">
              <label
                htmlFor={`member-${index}-age`}
                className="mb-1.5 block text-sm font-bold text-[#26352D]"
              >
                বয়স (পূর্ণ বছর) <span className="text-[#B91C1C]">*</span>
              </label>
              <div className="relative flex items-center">
                <input
                  id={`member-${index}-age`}
                  type="text"
                  inputMode="numeric"
                  value={member.ageInput}
                  onChange={(e) => onAgeChange(e.target.value)}
                  placeholder="যেমন: ৩, ৮, বা ২৫"
                  className="min-h-[48px] w-full rounded-xl border border-[#78A98B] bg-white pl-3.5 pr-14 text-base font-bold text-[#26352D] placeholder:font-normal placeholder:text-slate-400 focus:border-[#286B50] focus:outline-none focus:ring-2 focus:ring-[#286B50]/20"
                />
                <span className="pointer-events-none absolute right-3 text-xs font-bold text-[#286B50]">
                  বছর
                </span>
              </div>
            </div>

            <div className="sm:col-span-7">
              <p className="mb-1.5 text-xs font-bold text-[#286B50]">
                বয়স অনুযায়ী নির্ধারিত ফি ক্যাটাগরি:
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {feeTiers.map((tier) => {
                  const active = member.age_category_code === tier.code;
                  const isExpected = expectedResolution?.matchedTier?.code === tier.code;
                  return (
                    <button
                      key={tier.code}
                      type="button"
                      onClick={() => {
                        if (
                          expectedResolution?.matchedTier &&
                          expectedResolution.matchedTier.code !== tier.code
                        ) {
                          return;
                        }
                        onChange({ age_category_code: tier.code });
                      }}
                      title={tier.age_range_note_bn}
                      aria-pressed={active}
                      className={`flex min-h-[52px] flex-col items-center justify-center rounded-xl border px-1.5 py-1.5 text-center transition ${
                        active
                          ? "border-[#286B50] bg-[#286B50] text-white shadow-xs"
                          : expectedResolution?.matchedTier && !isExpected
                            ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-65"
                            : "border-[#78A98B]/60 bg-white text-[#26352D] hover:border-[#286B50]"
                      }`}
                    >
                      <span className="text-xs font-bold leading-tight">
                        {tier.label_bn}
                      </span>
                      <span
                        className={`text-[11px] font-bold ${
                          active ? "text-[#F5C65D]" : "text-[#286B50]"
                        }`}
                      >
                        {formatBdt(tier.fee_amount, true)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <p className="mt-2 text-[11px] text-slate-600">
            ফি নীতিমালা: <strong>০–৩ বছর = ফ্রি</strong> •{" "}
            <strong>৪–৮ বছর = ৳১,০০০</strong> •{" "}
            <strong>৯+ বছর = ৳১,৫০০</strong> (বয়স লিখলেই স্বয়ংক্রিয়ভাবে ক্যাটাগরি নির্বাচন হবে)।
          </p>

          {(errors[`member_${index}_age`] || errors[`member_${index}_category`]) && (
            <p className="mt-1.5 text-xs font-semibold text-[#B91C1C]">
              {errors[`member_${index}_age`] || errors[`member_${index}_category`]}
            </p>
          )}
        </div>

        {/* Food Preference */}
        <div>
          <p className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-[#26352D]">
            <Utensils className="h-4 w-4 text-[#286B50]" />
            <span>
              খাবারের পছন্দ <span className="text-[#B91C1C]">*</span>
            </span>
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            {(["আমিষ", "নিরামিষ"] as FoodPreference[]).map((pref) => {
              const active = member.food_preference === pref;
              return (
                <button
                  key={pref}
                  type="button"
                  onClick={() => onChange({ food_preference: pref })}
                  aria-pressed={active}
                  className={`flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border px-4 text-sm font-bold transition ${
                    active
                      ? "border-[#286B50] bg-[#286B50] text-white shadow-xs"
                      : "border-slate-300 bg-white text-[#26352D] hover:border-[#286B50]"
                  }`}
                >
                  {active && <CheckCircle2 className="h-4 w-4 text-[#F5C65D]" />}
                  <span>{pref}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Member Phone & Address (Simplified for Family 2+ members) */}
        {isPrimaryMember ? (
          <div className="rounded-xl border border-[#DFF0E3] bg-[#DFF0E3]/35 px-3.5 py-2.5 text-xs text-[#26352D]">
            <p className="flex items-center gap-1.5 font-bold text-[#286B50]">
              <Phone className="h-3.5 w-3.5" />
              <span>যোগাযোগ নম্বর ও ঠিকানা (ধাপ ২ থেকে যুক্ত):</span>
            </p>
            <p className="mt-1">
              মোবাইল:{" "}
              <strong className="font-mono">
                {normalizeBdPhone(primaryPhone) || "উল্লেখ নেই"}
              </strong>{" "}
              • ঠিকানা: <strong>{primaryAddress.trim() || "উল্লেখ নেই"}</strong>
            </p>
          </div>
        ) : (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-[#FFFDF9] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#26352D]">
                সদস্যের মোবাইল নম্বর (ঐচ্ছিক):
              </span>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    usePrimaryPhone: !member.usePrimaryPhone,
                    phone: !member.usePrimaryPhone ? primaryPhone : member.phone,
                  })
                }
                className="min-h-[36px] rounded-lg border border-[#286B50]/30 bg-white px-2.5 text-[11px] font-bold text-[#286B50] hover:bg-[#DFF0E3]/40"
              >
                {member.usePrimaryPhone
                  ? "আলাদা মোবাইল নম্বর দিতে চাই"
                  : "প্রধান মোবাইল নম্বর ব্যবহার করুন"}
              </button>
            </div>

            {member.usePrimaryPhone ? (
              <p className="text-xs text-slate-600">
                প্রধান যোগাযোগ নম্বর ব্যবহৃত হবে:{" "}
                <span className="font-mono font-bold text-[#286B50]">
                  {normalizeBdPhone(primaryPhone)}
                </span>
              </p>
            ) : (
              <div>
                <input
                  id={`member-${index}-phone`}
                  type="tel"
                  inputMode="tel"
                  value={member.phone}
                  onChange={(e) => onChange({ phone: e.target.value })}
                  placeholder="সদস্যের ১১ সংখ্যার মোবাইল নম্বর (017XXXXXXXX)"
                  className="min-h-[46px] w-full rounded-xl border border-[#78A98B] bg-white px-3.5 text-base text-[#26352D] focus:border-[#286B50] focus:outline-none"
                />
                {errors[`member_${index}_phone`] && (
                  <p className="mt-1 text-xs font-semibold text-[#B91C1C]">
                    {errors[`member_${index}_phone`]}
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5">
              <span className="text-xs font-bold text-[#26352D]">
                সদস্যের ঠিকানা (স্বয়ংক্রিয়ভাবে পরিবারের মূল ঠিকানা ব্যবহৃত হয়):
              </span>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    usePrimaryAddress: !member.usePrimaryAddress,
                    address: !member.usePrimaryAddress
                      ? primaryAddress
                      : member.address,
                  })
                }
                className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
              >
                {member.usePrimaryAddress
                  ? "আলাদা ঠিকানা লিখুন"
                  : "পরিবারের মূল ঠিকানা ব্যবহার করুন"}
              </button>
            </div>

            {!member.usePrimaryAddress && (
              <div>
                <input
                  id={`member-${index}-address`}
                  type="text"
                  value={member.address}
                  onChange={(e) => onChange({ address: e.target.value })}
                  placeholder="সদস্যের আলাদা ঠিকানা লিখুন"
                  className="min-h-[46px] w-full rounded-xl border border-[#78A98B] bg-white px-3.5 text-base text-[#26352D] focus:border-[#286B50] focus:outline-none"
                />
                {errors[`member_${index}_address`] && (
                  <p className="mt-1 text-xs font-semibold text-[#B91C1C]">
                    {errors[`member_${index}_address`]}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Optional Extra Fields */}
        <div className="border-t border-slate-100 pt-2">
          <button
            type="button"
            onClick={() => onChange({ showExtra: !member.showExtra })}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-bold text-[#286B50] hover:underline sm:text-sm"
          >
            {member.showExtra ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
            <span>টি-শার্ট সাইজ ও বিশেষ প্রয়োজন (ঐচ্ছিক)</span>
          </button>

          {member.showExtra && (
            <div className="mt-2.5 grid grid-cols-1 gap-3 rounded-xl border border-[#DFF0E3] bg-[#FFF8E9]/50 p-3.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor={`member-${index}-tshirt`}
                  className="mb-1 block text-xs font-bold text-slate-700"
                >
                  টি-শার্ট সাইজ (ঐচ্ছিক)
                </label>
                <select
                  id={`member-${index}-tshirt`}
                  value={member.tshirt_size}
                  onChange={(e) =>
                    onChange({ tshirt_size: e.target.value as TShirtSize })
                  }
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-[#26352D]"
                >
                  <option value="NONE">নির্বাচন করিনি</option>
                  <option value="S">S</option>
                  <option value="M">M</option>
                  <option value="L">L</option>
                  <option value="XL">XL</option>
                  <option value="XXL">XXL</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor={`member-${index}-special`}
                  className="mb-1 block text-xs font-bold text-slate-700"
                >
                  বিশেষ প্রয়োজন (ঐচ্ছিক)
                </label>
                <input
                  id={`member-${index}-special`}
                  type="text"
                  value={member.special_needs}
                  onChange={(e) => onChange({ special_needs: e.target.value })}
                  placeholder="যেমন: হুইলচেয়ার / শিশুর আসন"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-[#26352D]"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor={`member-${index}-remarks`}
                  className="mb-1 block text-xs font-bold text-slate-700"
                >
                  মন্তব্য (ঐচ্ছিক)
                </label>
                <input
                  id={`member-${index}-remarks`}
                  type="text"
                  value={member.remarks}
                  onChange={(e) => onChange({ remarks: e.target.value })}
                  placeholder="অতিরিক্ত কোনো তথ্য থাকলে লিখুন"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-[#26352D]"
                />
              </div>
            </div>
          )}
        </div>

        {/* Optional Participant Photo / Selfie */}
        <ParticipantPhotoCapture
          mode="draft"
          clientRequestId={clientRequestId}
          initialPhotoUrl={member.photo_url}
          onDraftUploaded={(url) => onChange({ photo_url: url })}
        />

        {/* Collapse button in Family multi-member view */}
        {canRemove && (
          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onToggleExpand}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#286B50]/30 bg-[#DFF0E3]/60 px-4 text-xs font-bold text-[#286B50] hover:bg-[#DFF0E3]"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>সদস্য কার্ড গুছিয়ে রাখুন</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
