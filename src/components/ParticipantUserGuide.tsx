"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Hourglass,
  ImageIcon,
  Info,
  Music,
  PhoneCall,
  QrCode,
  Trophy,
  UserPlus,
  Users,
  Utensils,
} from "lucide-react";

type GuideGroupKey = "A" | "B" | "C";
type FoodTabHint = "food" | "games" | "activities" | "schedule";

interface GuideItem {
  number: string;
  title: string;
  description: string;
  href: string;
  isExternalRoute?: boolean;
  foodTabHint?: FoodTabHint;
  actionLabel: string;
  Icon: typeof Info;
}

interface GuideGroup {
  key: GuideGroupKey;
  badge: string;
  title: string;
  toneClass: string;
  badgeClass: string;
  items: GuideItem[];
}

const GUIDE_GROUPS: GuideGroup[] = [
  {
    key: "A",
    badge: "গ্রুপ ক",
    title: "অনুষ্ঠান সম্পর্কে জানুন",
    toneClass: "border-[#286B50]/20 bg-white",
    badgeClass: "bg-[#DFF0E3] text-[#286B50]",
    items: [
      {
        number: "০১",
        title: "অনুষ্ঠান পরিচিতি",
        description:
          "পিকনিকের তারিখ, স্থান, আয়োজনের উদ্দেশ্য এবং গুরুত্বপূর্ণ ঘোষণা সম্পর্কে জানুন।",
        href: "#overview",
        actionLabel: "পরিচিতি দেখুন",
        Icon: Info,
      },
      {
        number: "০২",
        title: "ইভেন্ট কাউন্টডাউন",
        description:
          "আনন্দ ভ্রমণ শুরু হতে আর কত দিন বাকি, তা সরাসরি দেখতে পারবেন।",
        href: "#countdown",
        actionLabel: "সময় গণনা দেখুন",
        Icon: Hourglass,
      },
      {
        number: "০৩",
        title: "ছবি ও গ্যালারি",
        description:
          "পিকনিকের স্থান, প্রাকৃতিক পরিবেশ এবং আয়োজনের বিভিন্ন ছবি দেখুন।",
        href: "#gallery",
        actionLabel: "গ্যালারি দেখুন",
        Icon: ImageIcon,
      },
      {
        number: "০৪",
        title: "অনুষ্ঠানসূচি",
        description:
          "দিনব্যাপী বিভিন্ন আয়োজন, কার্যক্রম ও সম্ভাব্য সময়সূচি সম্পর্কে জানুন।",
        href: "#schedule",
        foodTabHint: "schedule",
        actionLabel: "সময়সূচি দেখুন",
        Icon: CalendarClock,
      },
    ],
  },
  {
    key: "B",
    badge: "গ্রুপ খ",
    title: "আয়োজন ও বিনোদন",
    toneClass: "border-[#286B50]/20 bg-white",
    badgeClass: "bg-[#F5C65D]/45 text-[#1B4936]",
    items: [
      {
        number: "০৫",
        title: "খাবারের মেনু",
        description:
          "সকালের নাশতা ও দুপুরের খাবারের তালিকা এবং প্রকাশিত খাদ্যসংক্রান্ত তথ্য দেখুন।",
        href: "#food-menu",
        foodTabHint: "food",
        actionLabel: "মেনু দেখুন",
        Icon: Utensils,
      },
      {
        number: "০৬",
        title: "খেলাধুলা ও বিনোদন",
        description:
          "বিভিন্ন খেলাধুলা, প্রতিযোগিতা ও আনন্দদায়ক কার্যক্রম সম্পর্কে জানুন।",
        href: "#games",
        foodTabHint: "games",
        actionLabel: "খেলাধুলা দেখুন",
        Icon: Trophy,
      },
      {
        number: "০৭",
        title: "সাংস্কৃতিক অনুষ্ঠান",
        description:
          "সাংস্কৃতিক পরিবেশনা, বিশেষ আয়োজন ও বিনোদনমূলক কার্যক্রমের তথ্য দেখুন।",
        href: "#cultural",
        foodTabHint: "activities",
        actionLabel: "সাংস্কৃতিক পর্ব দেখুন",
        Icon: Music,
      },
      {
        number: "০৮",
        title: "আয়োজক কমিটি",
        description:
          "আয়োজক কমিটির সদস্য, দায়িত্বপ্রাপ্ত ব্যক্তি এবং সাংগঠনিক পরিচিতি সম্পর্কে জানুন।",
        href: "#committee",
        actionLabel: "কমিটি দেখুন",
        Icon: Users,
      },
    ],
  },
  {
    key: "C",
    badge: "গ্রুপ গ",
    title: "অংশগ্রহণকারীদের সেবা",
    toneClass: "border-[#286B50]/25 bg-[#DFF0E3]/25",
    badgeClass: "bg-[#286B50] text-white",
    items: [
      {
        number: "০৯",
        title: "সাধারণ জিজ্ঞাসা (FAQ)",
        description:
          "নিবন্ধন, টিকিট, পেমেন্ট ও অনুষ্ঠানসংক্রান্ত সাধারণ প্রশ্নের উত্তর খুঁজে নিন।",
        href: "#faq",
        actionLabel: "প্রশ্নোত্তর পড়ুন",
        Icon: HelpCircle,
      },
      {
        number: "১০",
        title: "অনলাইন নিবন্ধন",
        description:
          "নিজের অথবা পরিবারের একাধিক সদস্যের জন্য অনলাইনে নিবন্ধন করুন এবং নিবন্ধনসংক্রান্ত নির্দেশনা অনুসরণ করুন।",
        href: "/register",
        isExternalRoute: true,
        actionLabel: "নিবন্ধন ফর্ম খুলুন",
        Icon: UserPlus,
      },
      {
        number: "১১",
        title: "টিকিট যাচাই",
        description:
          "Ticket ID ও Registered Mobile Number দিয়ে টিকিট খুঁজুন অথবা টিকিটের QR Code স্ক্যান করে সরাসরি টিকিট দেখুন।",
        href: "/my-ticket",
        isExternalRoute: true,
        actionLabel: "টিকিট যাচাই করুন",
        Icon: QrCode,
      },
      {
        number: "১২",
        title: "যোগাযোগ ও সহায়তা",
        description:
          "নিবন্ধন বা অনুষ্ঠানসংক্রান্ত প্রয়োজনে আয়োজক কমিটির সঙ্গে যোগাযোগের তথ্য খুঁজে নিন।",
        href: "#helpline",
        actionLabel: "হেল্পলাইন দেখুন",
        Icon: PhoneCall,
      },
    ],
  },
];

function dispatchFoodTabHint(tab?: FoodTabHint) {
  if (!tab || typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("ssdup-switch-food-tab", { detail: { tab } })
  );
}

export function ParticipantUserGuide() {
  const [expanded, setExpanded] = useState(false);

  return (
    <section
      id="user-guide"
      aria-labelledby="user-guide-heading"
      className="scroll-mt-20 rounded-3xl border border-[#286B50]/18 bg-white/90 p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-col gap-3 border-b border-[#DFF0E3] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DFF0E3] px-3 py-0.5 text-xs font-bold text-[#286B50]">
            <BookOpen className="h-3.5 w-3.5" />
            <span>সহজ তথ্য গাইড</span>
          </span>
          <h2
            id="user-guide-heading"
            className="mt-2 text-xl font-bold text-[#286B50] sm:text-2xl"
          >
            ওয়েবসাইট ব্যবহার নির্দেশিকা
          </h2>
          <p className="mt-1 text-sm text-[#26352D]/80">
            সার্বজনীন আনন্দ ভ্রমণ ২০২৭ সম্পর্কে প্রয়োজনীয় সব তথ্য ও অনলাইন সেবা সহজেই জেনে নিন।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
          <Link
            href="/guide"
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#F5C65D] px-4 text-xs font-bold text-[#1B4936] shadow-xs transition hover:bg-[#F7D179] sm:text-sm"
          >
            <BookOpen className="h-4 w-4 shrink-0" />
            <span>ছবি-সহ নিবন্ধন নিয়ম</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </Link>

          <button
            type="button"
            aria-expanded={expanded}
            aria-controls="user-guide-detailed-panel"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#286B50] bg-[#286B50] px-4 text-xs font-bold text-white transition hover:bg-[#1E533E] sm:text-sm"
          >
            <span>
              {expanded ? "সংক্ষিপ্ত করুন" : "বিস্তারিত নির্দেশিকা দেখুন"}
            </span>
            {expanded ? (
              <ChevronUp className="h-4 w-4 text-[#F5C65D]" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[#F5C65D]" />
            )}
          </button>
        </div>
      </div>

      {/* Compact Initial Overview (3 Groups, All 12 Topics Directly Navigable) */}
      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        {GUIDE_GROUPS.map((group) => (
          <div
            key={group.key}
            className={`rounded-2xl border p-4 ${group.toneClass}`}
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#286B50]">
                {group.title}
              </h3>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${group.badgeClass}`}
              >
                {group.badge}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-2">
              {group.items.map((item) => {
                const Icon = item.Icon;
                const itemContent = (
                  <>
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[#286B50]" />
                    <span className="truncate text-xs font-semibold text-[#26352D]">
                      {item.title}
                    </span>
                  </>
                );

                return item.isExternalRoute ? (
                  <Link
                    key={item.number}
                    href={item.href}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#286B50]/15 bg-[#FFF8E9]/65 px-2.5 py-1.5 transition hover:border-[#286B50] hover:bg-[#DFF0E3]/65"
                  >
                    {itemContent}
                  </Link>
                ) : (
                  <a
                    key={item.number}
                    href={item.href}
                    onClick={() => dispatchFoodTabHint(item.foodTabHint)}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#286B50]/15 bg-[#FFF8E9]/65 px-2.5 py-1.5 transition hover:border-[#286B50] hover:bg-[#DFF0E3]/65"
                  >
                    {itemContent}
                  </a>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Expanded 12-Card Detailed Guide (Organized by Groups A, B, C) */}
      {expanded && (
        <div
          id="user-guide-detailed-panel"
          className="mt-6 space-y-6 border-t border-[#DFF0E3] pt-5"
        >
          {GUIDE_GROUPS.map((group) => (
            <div key={group.key}>
              <div className="mb-3 flex items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${group.badgeClass}`}
                >
                  {group.badge}
                </span>
                <h3 className="text-base font-bold text-[#286B50]">
                  {group.title}
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {group.items.map((item) => {
                  const Icon = item.Icon;
                  return (
                    <article
                      key={item.number}
                      className="flex flex-col justify-between rounded-2xl border border-[#286B50]/15 bg-[#FFF8E9]/45 p-4 transition hover:border-[#286B50]/45 hover:bg-white"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#DFF0E3] text-[#286B50]">
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="rounded-lg bg-white px-2 py-0.5 text-xs font-bold text-[#286B50] ring-1 ring-[#286B50]/15">
                            {item.number}
                          </span>
                        </div>

                        <h4 className="mt-2.5 text-sm font-bold text-[#26352D]">
                          {item.title}
                        </h4>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {item.description}
                        </p>
                      </div>

                      <div className="mt-3 pt-2">
                        {item.isExternalRoute ? (
                          <Link
                            href={item.href}
                            className="inline-flex min-h-[36px] items-center gap-1 text-xs font-bold text-[#286B50] hover:underline"
                          >
                            <span>{item.actionLabel}</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        ) : (
                          <a
                            href={item.href}
                            onClick={() => dispatchFoodTabHint(item.foodTabHint)}
                            className="inline-flex min-h-[36px] items-center gap-1 text-xs font-bold text-[#286B50] hover:underline"
                          >
                            <span>{item.actionLabel}</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ))}

          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#286B50]/30 bg-[#FFF8E9] px-5 text-xs font-bold text-[#286B50] hover:bg-[#DFF0E3]/60"
            >
              <span>সংক্ষিপ্ত করুন</span>
              <ChevronUp className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
