"use client";

import { useState } from "react";
import Image from "next/image";
import {
  Baby,
  CalendarClock,
  ChevronDown,
  Clock,
  Coffee,
  Dumbbell,
  Gift,
  Home,
  Hourglass,
  Leaf,
  PartyPopper,
  Sparkles,
  Sun,
  Ticket,
  Trophy,
  Users,
  Utensils,
} from "lucide-react";
import { ActivityIcon } from "@/components/ActivityIcon";
import { toBengaliDigits } from "@/lib/bengali";
import type {
  EntertainmentActivity,
  FoodSectionKey,
  GameCategory,
  PicnicGame,
  PublicFoodActivitiesData,
} from "@/types/food-activities";

type PublicTabKey = "food" | "games" | "activities" | "schedule";

const GAME_CATEGORY_META: Record<
  GameCategory,
  {
    title_bn: string;
    subtitle_bn: string;
    badgeClass: string;
    Icon: typeof Trophy;
  }
> = {
  CHILDREN: {
    title_bn: "শিশুদের খেলা (Children's Games)",
    subtitle_bn: "ছোট সোনামণিদের আনন্দ ও হাসিখুশি ক্রীড়া প্রতিযোগিতা",
    badgeClass: "bg-[#F5C65D]/40 text-[#26352D] border-[#F5C65D]",
    Icon: Baby,
  },
  ADULT: {
    title_bn: "বড়দের খেলা (Adult Games)",
    subtitle_bn: "তরুণ, নারী ও প্রাপ্তবয়স্কদের দলগত ও একক প্রতিযোগিতা",
    badgeClass: "bg-[#DFF0E3] text-[#286B50] border-[#78A98B]/60",
    Icon: Dumbbell,
  },
  FAMILY: {
    title_bn: "পারিবারিক খেলা (Family Games)",
    subtitle_bn: "দম্পতি, বাবা-মা ও সন্তানসহ পুরো পরিবারের আনন্দ আয়োজন",
    badgeClass: "bg-[#FFF8E9] text-[#286B50] border-[#78A98B]/70",
    Icon: Home,
  },
};

function FoodThumb({
  src,
  alt,
  sectionKey,
}: {
  src: string | null | undefined;
  alt: string;
  sectionKey: FoodSectionKey;
}) {
  const [failed, setFailed] = useState(false);
  if (src && src.trim() && !failed) {
    return (
      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[#78A98B]/40 bg-[#DFF0E3]">
        <Image
          src={src}
          alt={alt}
          fill
          sizes="64px"
          loading="lazy"
          onError={() => setFailed(true)}
          className="object-cover"
        />
      </div>
    );
  }

  return (
    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#78A98B]/30 bg-[#FFF8E9] text-[#286B50]">
      {sectionKey === "BREAKFAST" ? (
        <Sun className="h-5 w-5 text-[#D99B16]" />
      ) : sectionKey === "AFTERNOON_SNACKS" ? (
        <Coffee className="h-5 w-5 text-[#286B50]" />
      ) : sectionKey === "LUNCH_VEG" ? (
        <Leaf className="h-5 w-5 text-[#286B50]" />
      ) : (
        <Utensils className="h-5 w-5 text-[#286B50]" />
      )}
    </div>
  );
}

function MediaBanner({
  src,
  alt,
  fallback,
}: {
  src: string | null | undefined;
  alt: string;
  fallback: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  if (src && src.trim() && !failed) {
    return (
      <div className="relative h-36 w-full overflow-hidden rounded-2xl border border-[#78A98B]/35 bg-[#DFF0E3]">
        <Image
          src={src}
          alt={alt}
          fill
          sizes="(max-width: 640px) 100vw, 420px"
          loading="lazy"
          onError={() => setFailed(true)}
          className="object-cover"
        />
      </div>
    );
  }
  return <>{fallback}</>;
}

export function FoodActivitiesShowcase({
  data,
}: {
  data: PublicFoodActivitiesData;
}) {
  const [activeTab, setActiveTab] = useState<PublicTabKey>("games");
  const [gameCategoryFilter, setGameCategoryFilter] = useState<
    "ALL" | GameCategory
  >("ALL");
  const [expandedGames, setExpandedGames] = useState<Record<string, boolean>>(
    {}
  );
  const [expandedActivities, setExpandedActivities] = useState<
    Record<string, boolean>
  >({});

  const breakfastSection = data.food_sections.find(
    (s) => s.section_key === "BREAKFAST"
  );
  const lunchAmishSection = data.food_sections.find(
    (s) => s.section_key === "LUNCH_AMISH"
  );
  const lunchVegSection = data.food_sections.find(
    (s) => s.section_key === "LUNCH_VEG"
  );
  const snacksSection = data.food_sections.find(
    (s) => s.section_key === "AFTERNOON_SNACKS"
  );

  const visibleGameCategories: GameCategory[] =
    gameCategoryFilter === "ALL"
      ? ["CHILDREN", "ADULT", "FAMILY"]
      : [gameCategoryFilter];

  function toggleGame(id: string) {
    setExpandedGames((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function toggleActivity(id: string) {
    setExpandedActivities((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const tabs: Array<{
    key: PublicTabKey;
    label: string;
    Icon: typeof Utensils;
  }> = [
    { key: "games", label: "খেলাধুলা", Icon: Trophy },
    { key: "activities", label: "বিশেষ আয়োজন", Icon: Sparkles },
    { key: "food", label: "খাবারের মেনু", Icon: Utensils },
    { key: "schedule", label: "সময়সূচি", Icon: Clock },
  ];

  function renderGameCard(game: PicnicGame) {
    const isExpanded = Boolean(expandedGames[game.id]);
    return (
      <article
        key={game.id}
        className="flex flex-col justify-between rounded-2xl border border-[#78A98B]/40 bg-white p-4 shadow-sm transition hover:border-[#286B50]/50 hover:shadow-md"
      >
        <div className="space-y-3">
          <MediaBanner
            src={game.image_url}
            alt={game.name_bn}
            fallback={null}
          />
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#DFF0E3] text-[#286B50]">
              <ActivityIcon iconKey={game.icon_key} className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="text-base font-bold text-[#26352D]">
                {game.name_bn}
              </h4>
              {game.age_category_bn && (
                <span className="mt-1 inline-block rounded-full bg-[#FFF8E9] px-2.5 py-0.5 text-xs font-semibold text-[#286B50] ring-1 ring-[#F5C65D]/70">
                  {game.age_category_bn}
                </span>
              )}
            </div>
          </div>

          {game.description_bn && (
            <p className="text-sm leading-relaxed text-[#26352D]/85">
              {game.description_bn}
            </p>
          )}

          <div className="flex flex-wrap gap-2 text-xs text-[#286B50]">
            {game.scheduled_time_bn && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#DFF0E3]/65 px-2.5 py-1 font-semibold">
                <Clock className="h-3.5 w-3.5" />
                {game.scheduled_time_bn}
              </span>
            )}
            {game.participant_limit !== null && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-[#26352D]">
                <Users className="h-3.5 w-3.5" />
                সীমা: {toBengaliDigits(game.participant_limit)} জন
              </span>
            )}
          </div>
        </div>

        {(game.rules_bn || game.prize_info_bn) && (
          <div className="mt-3 border-t border-[#DFF0E3] pt-2.5">
            <button
              type="button"
              aria-expanded={isExpanded}
              onClick={() => toggleGame(game.id)}
              className="flex min-h-[44px] w-full items-center justify-between rounded-xl bg-[#FFF8E9] px-3 py-2 text-xs font-bold text-[#286B50] transition hover:bg-[#DFF0E3]/70"
            >
              <span>নিয়ম ও পুরস্কারের তথ্য</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform ${
                  isExpanded ? "rotate-180" : ""
                }`}
              />
            </button>
            {isExpanded && (
              <div className="mt-2.5 space-y-2 rounded-xl border border-[#78A98B]/30 bg-[#FFF8E9]/70 p-3 text-xs leading-relaxed text-[#26352D]">
                {game.rules_bn && (
                  <p>
                    <strong className="text-[#286B50]">নিয়মাবলি:</strong>{" "}
                    {game.rules_bn}
                  </p>
                )}
                {game.prize_info_bn && (
                  <p>
                    <strong className="text-[#286B50]">পুরস্কার:</strong>{" "}
                    {game.prize_info_bn}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </article>
    );
  }

  function renderActivityCard(act: EntertainmentActivity) {
    const isExpanded = Boolean(expandedActivities[act.id]);
    const isLuckyDraw = act.activity_type === "LUCKY_DRAW";
    const prizeCategories = act.config_json?.prize_categories ?? [];
    const winners = act.config_json?.winners ?? [];

    return (
      <article
        key={act.id}
        className="flex flex-col justify-between rounded-3xl border border-[#78A98B]/40 bg-white p-5 shadow-sm transition hover:border-[#286B50]/50 hover:shadow-md"
      >
        <div className="space-y-3">
          <MediaBanner
            src={act.image_url}
            alt={act.title_bn}
            fallback={null}
          />

          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#DFF0E3] text-[#286B50]">
              <ActivityIcon iconKey={act.icon_key} className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {act.scheduled_time_bn && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F5C65D]/40 px-2.5 py-0.5 text-xs font-bold text-[#26352D]">
                    <Clock className="h-3 w-3" />
                    {act.scheduled_time_bn}
                  </span>
                )}
                {act.is_optional && (
                  <span className="rounded-full bg-[#DFF0E3] px-2.5 py-0.5 text-xs font-semibold text-[#286B50]">
                    বিশেষ আয়োজন
                  </span>
                )}
              </div>
              <h3 className="mt-1.5 text-base font-bold text-[#26352D] sm:text-lg">
                {act.title_bn}
              </h3>
              {act.subtitle_bn && (
                <p className="text-xs font-semibold text-[#286B50]/85">
                  {act.subtitle_bn}
                </p>
              )}
            </div>
          </div>

          {act.description_bn && (
            <p className="text-sm leading-relaxed text-[#26352D]/85">
              {act.description_bn}
            </p>
          )}

          {act.highlights_bn.length > 0 && (
            <ul className="flex flex-wrap gap-1.5">
              {act.highlights_bn.map((hl, idx) => (
                <li
                  key={`${act.id}-hl-${idx}`}
                  className="rounded-full border border-[#78A98B]/35 bg-[#FFF8E9] px-3 py-1 text-xs font-semibold text-[#286B50]"
                >
                  {hl}
                </li>
              ))}
            </ul>
          )}

          {/* Lucky Draw interactive summary */}
          {isLuckyDraw && (
            <div className="rounded-2xl border border-[#F5C65D]/80 bg-[#FFF8E9] p-3.5 text-xs text-[#26352D]">
              {prizeCategories.length > 0 && (
                <div>
                  <p className="font-bold text-[#286B50]">পুরস্কারের ধাপসমূহ:</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {prizeCategories.map((cat, idx) => (
                      <span
                        key={`${act.id}-pcat-${idx}`}
                        className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 font-semibold text-[#26352D] ring-1 ring-[#F5C65D]/70"
                      >
                        <Gift className="h-3 w-3 text-[#B27B12]" />
                        {cat}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {act.config_json?.eligible_ticket_types_bn && (
                <p className="mt-2.5 leading-relaxed">
                  <strong className="text-[#286B50]">টিকিটের যোগ্যতা:</strong>{" "}
                  {act.config_json.eligible_ticket_types_bn}
                </p>
              )}

              {winners.length > 0 ? (
                <div className="mt-3 space-y-1.5 border-t border-[#F5C65D]/50 pt-2.5">
                  <p className="font-bold text-[#286B50]">ঘোষিত বিজয়ী তালিকা:</p>
                  {winners.map((w) => (
                    <div
                      key={w.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-[#78A98B]/30"
                    >
                      <div>
                        <p className="font-bold text-[#26352D]">
                          {w.winner_name_bn}
                        </p>
                        <p className="text-[11px] text-[#286B50]">
                          {w.prize_bn} • {w.ticket_type_bn}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#286B50] px-2.5 py-0.5 font-mono text-xs font-bold text-[#F5C65D]">
                        <Ticket className="h-3 w-3" />#{w.ticket_serial}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2.5 rounded-xl bg-white/80 px-3 py-2 font-semibold text-[#286B50]">
                  পিকনিকের দিন মূল মঞ্চে র‍্যাফল ড্রয়ের বিজয়ীদের নাম এখানে প্রকাশিত হবে।
                </p>
              )}
            </div>
          )}
        </div>

        {(isLuckyDraw && act.config_json?.prize_distribution_note_bn) ||
        act.highlights_bn.length > 0 ? (
          <div className="mt-3 border-t border-[#DFF0E3] pt-2.5">
            <button
              type="button"
              aria-expanded={isExpanded}
              onClick={() => toggleActivity(act.id)}
              className="flex min-h-[44px] w-full items-center justify-between rounded-xl bg-[#DFF0E3]/55 px-3 py-2 text-xs font-bold text-[#286B50] transition hover:bg-[#DFF0E3]"
            >
              <span>{isExpanded ? "তথ্য সংক্ষিপ্ত করুন" : "বিস্তারিত দেখুন"}</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform ${
                  isExpanded ? "rotate-180" : ""
                }`}
              />
            </button>
            {isExpanded && (
              <div className="mt-2.5 rounded-xl border border-[#78A98B]/30 bg-[#FFF8E9] p-3 text-xs leading-relaxed text-[#26352D]">
                {act.config_json?.prize_distribution_note_bn ? (
                  <p>
                    <strong className="text-[#286B50]">পুরস্কার বিতরণ:</strong>{" "}
                    {act.config_json.prize_distribution_note_bn}
                  </p>
                ) : (
                  <p>{act.description_bn || act.subtitle_bn}</p>
                )}
              </div>
            )}
          </div>
        ) : null}
      </article>
    );
  }

  return (
    <section
      id="food-activities"
      aria-labelledby="food-activities-heading"
      className="scroll-mt-20 space-y-5"
    >
      {/* Hidden anchor compatibility for #schedule */}
      <span id="schedule" className="sr-only" aria-hidden="true" />

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DFF0E3] px-3 py-1 text-xs font-bold text-[#286B50]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>খাবার, খেলাধুলা ও দিনব্যাপী কর্মসূচি</span>
          </span>
          <h2
            id="food-activities-heading"
            className="mt-2 text-2xl font-bold text-[#26352D] sm:text-3xl"
          >
            খাবার, খেলাধুলা ও আনন্দ আয়োজন
          </h2>
          <p className="mt-1 text-sm text-[#286B50]/85">
            সার্বজনীন আনন্দ ভ্রমণ ২০২৭-এর খাবারের তালিকা, ক্রীড়া প্রতিযোগিতা, সাংস্কৃতিক অনুষ্ঠান ও সময়সূচি
          </p>
        </div>
      </div>

      {/* 4 Primary Public Navigation Tabs */}
      <div
        role="tablist"
        aria-label="খাবার ও আয়োজনের বিভাগ"
        className="grid grid-cols-2 gap-2 rounded-3xl border border-[#78A98B]/40 bg-white p-2 shadow-sm sm:grid-cols-4"
      >
        {tabs.map(({ key, label, Icon }) => {
          const selected = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(key)}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-3 py-2.5 text-sm font-bold transition ${
                selected
                  ? "bg-[#286B50] text-white shadow-sm"
                  : "bg-[#FFF8E9]/60 text-[#26352D] hover:bg-[#DFF0E3]"
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  selected ? "text-[#F5C65D]" : "text-[#286B50]"
                }`}
              />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB: FOOD MENU */}
      {activeTab === "food" && (
        <div role="tabpanel" className="space-y-5">
          {/* Illustrated Picnic Feast Banner */}
          <div className="grid grid-cols-1 items-center gap-4 overflow-hidden rounded-3xl border border-[#78A98B]/40 bg-gradient-to-br from-white via-[#FFF8E9] to-[#DFF0E3]/60 p-4 shadow-sm sm:grid-cols-12 sm:p-5">
            <div className="sm:col-span-5">
              <div className="relative mx-auto h-44 w-full max-w-[260px] overflow-hidden rounded-2xl border border-[#78A98B]/25 bg-white p-2 shadow-xs sm:h-48">
                <Image
                  src="/images/illustrations/picnic-feast-buffet.png"
                  alt="সার্বজনীন আনন্দ ভ্রমণ ২০২৭ প্রীতিভোজ ও খাবার আয়োজন"
                  fill
                  sizes="(max-width: 640px) 260px, 260px"
                  className="object-contain p-1"
                />
              </div>
            </div>
            <div className="space-y-2 text-center sm:col-span-7 sm:text-left">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5C65D]/45 px-3 py-1 text-xs font-bold text-[#26352D]">
                <Utensils className="h-3.5 w-3.5 text-[#286B50]" />
                <span>সকালের নাশতা, প্রীতিভোজ ও বিকেলের নাশতা</span>
              </span>
              <h3 className="text-lg font-bold text-[#286B50] sm:text-xl">
                দিনব্যাপী স্বাস্থ্যসম্মত ও সুস্বাদু আপ্যায়ন
              </h3>
              <p className="text-xs leading-relaxed text-[#26352D]/85 sm:text-sm">
                পরিবার ও প্রিয়জনদের সবার পছন্দ অনুযায়ী সকালের নাশতা, দুপুরের আমিষ ও নিরামিষ আলাদা প্রীতিভোজ এবং বিকেলের হালকা নাশতার পরিচ্ছন্ন ব্যবস্থা।
              </p>
            </div>
          </div>

          {/* Breakfast & Afternoon Snacks */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Breakfast */}
            {breakfastSection && (
              <div className="rounded-3xl border border-[#78A98B]/40 bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between gap-2 border-b border-[#DFF0E3] pb-3">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5C65D]/45 px-3 py-1 text-xs font-bold text-[#26352D]">
                      <Sun className="h-3.5 w-3.5 text-[#286B50]" />
                      {breakfastSection.subtitle_bn || "সকালের পর্ব"}
                    </span>
                    <h3 className="mt-2 text-lg font-bold text-[#286B50]">
                      {breakfastSection.title_bn}
                    </h3>
                  </div>
                </div>

                {breakfastSection.approval_status === "PUBLISHED" ? (
                  breakfastSection.items.length > 0 ? (
                    <ul className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {breakfastSection.items.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center gap-3 rounded-2xl border border-[#78A98B]/25 bg-[#FFF8E9]/55 p-2.5"
                        >
                          <FoodThumb
                            src={item.image_url}
                            alt={item.name_bn}
                            sectionKey="BREAKFAST"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#26352D]">
                              {item.name_bn}
                            </p>
                            {item.description_bn && (
                              <p className="text-xs text-[#286B50]/80">
                                {item.description_bn}
                              </p>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-4 text-sm text-[#286B50]/80">
                      মেনু শীঘ্রই যুক্ত হবে।
                    </p>
                  )
                ) : (
                  <div className="mt-4 rounded-2xl border border-[#F5C65D] bg-[#FFF8E9] p-4 text-sm text-[#26352D]">
                    {breakfastSection.pending_note_bn ||
                      "মেনু অনুমোদনের অপেক্ষায় রয়েছে।"}
                  </div>
                )}
              </div>
            )}

            {/* Afternoon Snacks */}
            {snacksSection && (
              <div className="rounded-3xl border border-[#78A98B]/40 bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between gap-2 border-b border-[#DFF0E3] pb-3">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DFF0E3] px-3 py-1 text-xs font-bold text-[#286B50]">
                      <Coffee className="h-3.5 w-3.5" />
                      {snacksSection.subtitle_bn || "বিকেলের পর্ব"}
                    </span>
                    <h3 className="mt-2 text-lg font-bold text-[#286B50]">
                      {snacksSection.title_bn}
                    </h3>
                  </div>
                </div>

                {snacksSection.approval_status === "PUBLISHED" ? (
                  snacksSection.items.length > 0 ? (
                    <ul className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {snacksSection.items.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center gap-3 rounded-2xl border border-[#78A98B]/25 bg-[#FFF8E9]/55 p-2.5"
                        >
                          <FoodThumb
                            src={item.image_url}
                            alt={item.name_bn}
                            sectionKey="AFTERNOON_SNACKS"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#26352D]">
                              {item.name_bn}
                            </p>
                            {item.description_bn && (
                              <p className="text-xs text-[#286B50]/80">
                                {item.description_bn}
                              </p>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-4 text-sm text-[#286B50]/80">
                      মেনু শীঘ্রই যুক্ত হবে।
                    </p>
                  )
                ) : (
                  <div className="mt-4 rounded-2xl border border-[#F5C65D] bg-[#FFF8E9] p-4 text-sm text-[#26352D]">
                    {snacksSection.pending_note_bn ||
                      "মেনু অনুমোদনের অপেক্ষায় রয়েছে।"}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Lunch: Separate Confirmed Amish & Pending Vegetarian */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Lunch Amish */}
            {lunchAmishSection && (
              <div className="rounded-3xl border-2 border-[#286B50]/25 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DFF0E3] pb-3">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#286B50] px-3 py-1 text-xs font-bold text-white">
                      <Utensils className="h-3.5 w-3.5 text-[#F5C65D]" />
                      অনুমোদিত মেনু
                    </span>
                    <h3 className="mt-2 text-lg font-bold text-[#286B50]">
                      {lunchAmishSection.title_bn}
                    </h3>
                  </div>
                  {lunchAmishSection.subtitle_bn && (
                    <span className="text-xs font-semibold text-[#286B50]/80">
                      {lunchAmishSection.subtitle_bn}
                    </span>
                  )}
                </div>

                {lunchAmishSection.approval_status === "PUBLISHED" ? (
                  <ol className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {lunchAmishSection.items.map((item, idx) => (
                      <li
                        key={item.id}
                        className="flex items-center gap-3 rounded-2xl border border-[#78A98B]/30 bg-[#DFF0E3]/35 p-2.5"
                      >
                        {item.image_url ? (
                          <FoodThumb
                            src={item.image_url}
                            alt={item.name_bn}
                            sectionKey="LUNCH_AMISH"
                          />
                        ) : (
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#286B50] text-xs font-bold text-[#F5C65D]">
                            {toBengaliDigits(idx + 1)}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#26352D]">
                            {item.name_bn}
                          </p>
                          {item.description_bn && (
                            <p className="text-xs text-[#286B50]/75">
                              {item.description_bn}
                            </p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <div className="mt-4 rounded-2xl border border-[#F5C65D] bg-[#FFF8E9] p-4 text-sm text-[#26352D]">
                    {lunchAmishSection.pending_note_bn ||
                      "আমিষ মেনু অনুমোদনের অপেক্ষায় রয়েছে।"}
                  </div>
                )}
              </div>
            )}

            {/* Lunch Vegetarian - Pending Confirmation until explicitly approved */}
            {lunchVegSection && (
              <div className="rounded-3xl border-2 border-[#78A98B]/45 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DFF0E3] pb-3">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DFF0E3] px-3 py-1 text-xs font-bold text-[#286B50]">
                      <Leaf className="h-3.5 w-3.5" />
                      {lunchVegSection.approval_status === "PUBLISHED"
                        ? "অনুমোদিত নিরামিষ মেনু"
                        : "ঘোষিত হয়নি / অনুমোদনের অপেক্ষায়"}
                    </span>
                    <h3 className="mt-2 text-lg font-bold text-[#286B50]">
                      {lunchVegSection.title_bn}
                    </h3>
                  </div>
                </div>

                {lunchVegSection.approval_status === "PUBLISHED" &&
                lunchVegSection.items.length > 0 ? (
                  <ol className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {lunchVegSection.items.map((item, idx) => (
                      <li
                        key={item.id}
                        className="flex items-center gap-3 rounded-2xl border border-[#78A98B]/30 bg-[#DFF0E3]/35 p-2.5"
                      >
                        {item.image_url ? (
                          <FoodThumb
                            src={item.image_url}
                            alt={item.name_bn}
                            sectionKey="LUNCH_VEG"
                          />
                        ) : (
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#286B50] text-xs font-bold text-[#F5C65D]">
                            {toBengaliDigits(idx + 1)}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#26352D]">
                            {item.name_bn}
                          </p>
                          {item.description_bn && (
                            <p className="text-xs text-[#286B50]/75">
                              {item.description_bn}
                            </p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <div className="mt-4 flex items-start gap-3 rounded-2xl border border-[#F5C65D] bg-[#FFF8E9] p-4 text-[#26352D]">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F5C65D]/40 text-[#286B50]">
                      <Hourglass className="h-5 w-5" />
                    </span>
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-[#286B50]">
                        অনুমোদনের অপেক্ষায় (Pending Confirmation)
                      </p>
                      <p className="text-xs leading-relaxed text-[#26352D]/85 sm:text-sm">
                        {lunchVegSection.pending_note_bn ||
                          "নিরামিষ মেনু এখনো ঘোষিত হয়নি / অনুমোদনের অপেক্ষায় রয়েছে।"}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: SPORTS & GAMES */}
      {activeTab === "games" && (
        <div role="tabpanel" className="space-y-5">
          {/* Illustrated Sports & Cultural Joy Banner */}
          <div className="grid grid-cols-1 items-center gap-4 overflow-hidden rounded-3xl border border-[#78A98B]/40 bg-gradient-to-br from-white via-[#FFF8E9] to-[#DFF0E3]/65 p-4 shadow-sm sm:grid-cols-12 sm:p-5">
            <div className="sm:col-span-5">
              <div className="relative mx-auto h-44 w-full max-w-[260px] overflow-hidden rounded-2xl border border-[#78A98B]/25 bg-white p-2 shadow-xs sm:h-48">
                <Image
                  src="/images/illustrations/games-cultural-joy.png"
                  alt="দড়ি টানাটানি, শিশুদের খেলা ও সাংস্কৃতিক আনন্দ"
                  fill
                  sizes="(max-width: 640px) 260px, 260px"
                  className="object-contain p-1"
                />
              </div>
            </div>
            <div className="space-y-2 text-center sm:col-span-7 sm:text-left">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DFF0E3] px-3 py-1 text-xs font-bold text-[#286B50]">
                <Trophy className="h-3.5 w-3.5" />
                <span>সবুজ মাঠে সবার অংশগ্রহণ</span>
              </span>
              <h3 className="text-lg font-bold text-[#286B50] sm:text-xl">
                শিশু, বড় ও পারিবারিক ক্রীড়া প্রতিযোগিতা
              </h3>
              <p className="text-xs leading-relaxed text-[#26352D]/85 sm:text-sm">
                দড়ি টানাটানি, বিস্কুট দৌড়, চকলেট দৌড়, মিউজিক্যাল চেয়ার ও দম্পতি/পারিবারিক খেলায় বিজয়ীদের জন্য থাকছে আকর্ষণীয় পুরস্কার।
              </p>
            </div>
          </div>

          {/* Category Filter Chips */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: "ALL", label: "সকল খেলা" },
                { key: "CHILDREN", label: "শিশুদের খেলা" },
                { key: "ADULT", label: "বড়দের খেলা" },
                { key: "FAMILY", label: "পারিবারিক খেলা" },
              ] as const
            ).map((btn) => {
              const active = gameCategoryFilter === btn.key;
              return (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => setGameCategoryFilter(btn.key)}
                  className={`min-h-[44px] rounded-full border px-4 py-2 text-xs font-bold transition sm:text-sm ${
                    active
                      ? "border-[#286B50] bg-[#286B50] text-white"
                      : "border-[#78A98B]/50 bg-white text-[#286B50] hover:bg-[#DFF0E3]"
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>

          {visibleGameCategories.map((cat) => {
            const catGames = data.games.filter((g) => g.category === cat);
            const meta = GAME_CATEGORY_META[cat];
            if (catGames.length === 0) return null;
            return (
              <div
                key={cat}
                className="space-y-3 rounded-3xl border border-[#78A98B]/35 bg-[#FFF8E9]/60 p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#DFF0E3] text-[#286B50]">
                      <meta.Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-[#286B50]">
                        {meta.title_bn}
                      </h3>
                      <p className="text-xs text-[#26352D]/80 sm:text-sm">
                        {meta.subtitle_bn}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-bold ${meta.badgeClass}`}
                  >
                    {toBengaliDigits(catGames.length)}টি খেলা
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {catGames.map(renderGameCard)}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB: ENTERTAINMENT & SPECIAL ACTIVITIES */}
      {activeTab === "activities" && (
        <div role="tabpanel" className="space-y-4">
          <div className="flex flex-col gap-3 rounded-3xl border border-[#78A98B]/40 bg-gradient-to-r from-white via-[#FFF8E9] to-[#DFF0E3]/55 p-4 shadow-xs sm:flex-row sm:items-center">
            <div className="relative h-24 w-24 shrink-0 self-center overflow-hidden rounded-2xl border border-[#78A98B]/30 bg-white p-1.5 sm:self-auto">
              <Image
                src="/images/illustrations/games-cultural-joy.png"
                alt="সাংস্কৃতিক অনুষ্ঠান ও আনন্দ আড্ডা"
                fill
                sizes="96px"
                className="object-contain p-0.5"
              />
            </div>
            <div className="flex items-start gap-3 text-center sm:text-left">
              <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5C65D]/40 text-[#286B50] sm:flex">
                <PartyPopper className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-[#286B50] sm:text-lg">
                  বিশেষ বিনোদন, সাংস্কৃতিক ও র‍্যাফল আয়োজন
                </h3>
                <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                  দিনব্যাপী মঞ্চ, গান-বাজনা, ফটো বুথ, কিডস কর্নার, ওপেন মাইক ও আকর্ষণীয় র‍্যাফল ড্র
                </p>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {data.activities.map(renderActivityCard)}
          </div>
        </div>
      )}

      {/* TAB 4: EVENT SCHEDULE */}
      {activeTab === "schedule" && (
        <div
          role="tabpanel"
          className="rounded-3xl border border-[#78A98B]/40 bg-white p-5 shadow-sm sm:p-6"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#DFF0E3] pb-3">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#DFF0E3] text-[#286B50]">
                <CalendarClock className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-lg font-bold text-[#286B50]">
                  দিনব্যাপী অনুষ্ঠান সূচি (Event Timeline)
                </h3>
                <p className="text-xs text-[#26352D]/80 sm:text-sm">
                  ৫ ফেব্রুয়ারি ২০২৭, শুক্রবার — সকাল ৮:০০ থেকে সন্ধ্যা পর্যন্ত
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#F5C65D]/45 px-3 py-1 text-xs font-bold text-[#26352D]">
              মোট {toBengaliDigits(data.schedule.length)}টি পর্ব
            </span>
          </div>

          <ol className="relative space-y-5 border-l-2 border-[#DFF0E3] pl-5">
            {data.schedule.map((item) => (
              <li key={item.id} className="relative">
                <span className="absolute -left-[27px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#F5C65D] ring-4 ring-[#FFF8E9]" />
                <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                  <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#286B50] px-3 py-1 font-mono text-xs font-bold text-white">
                    <Clock className="h-3 w-3 text-[#F5C65D]" />
                    {item.time_range_display}
                  </span>
                  <h4 className="text-base font-bold text-[#26352D]">
                    {item.title_bn}
                  </h4>
                </div>
                {item.description_bn && (
                  <p className="mt-1.5 text-xs leading-relaxed text-[#26352D]/80 sm:text-sm">
                    {item.description_bn}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
