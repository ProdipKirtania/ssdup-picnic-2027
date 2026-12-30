"use client";

import { CalendarDays, MapPin, Sparkles } from "lucide-react";
import { DualSignature } from "@/components/DualSignature";
import {
  getPicnicCountdown,
  PICNIC_EVENT_DATE_BN,
  PICNIC_EVENT_VENUE_BN,
} from "@/lib/picnic-countdown";

export type GreetingDisplayState =
  | "AVAILABLE"
  | "BOOKED"
  | "ASSIGNED"
  | "CHECKED_IN"
  | "PAYMENT_PENDING"
  | "ASSIGNMENT_PENDING"
  | "CANCELLED"
  | "EXPIRED"
  | "INVALID"
  | "REGISTRATION_CONFIRMED"
  | "REGISTRATION_PENDING";

interface PersonalizedGreetingCardProps {
  state: GreetingDisplayState;
  participantName?: string;
  ticketIds?: string[];
  isFamily?: boolean;
  checkedInAt?: string | null;
  referenceCode?: string;
  eventDateBn?: string;
  venueBn?: string;
}

export function PersonalizedGreetingCard({
  state,
  participantName,
  ticketIds = [],
  isFamily = false,
  checkedInAt,
  referenceCode,
  eventDateBn = PICNIC_EVENT_DATE_BN,
  venueBn = PICNIC_EVENT_VENUE_BN,
}: PersonalizedGreetingCardProps) {
  const countdown = getPicnicCountdown();
  const displayTicketId = ticketIds.filter(Boolean).join(", ");
  const cleanName = participantName?.trim() || "অতিথি";

  const toneClasses: Record<GreetingDisplayState, string> = {
    AVAILABLE: "border-emerald-300 bg-gradient-to-br from-[#DFF0E3] to-white text-[#1B3A2B]",
    BOOKED: "border-blue-300 bg-gradient-to-br from-blue-50 to-white text-blue-950",
    ASSIGNED: "border-[#286B50]/30 bg-gradient-to-br from-[#FFF8E9] to-[#DFF0E3]/65 text-[#1B3A2B]",
    REGISTRATION_CONFIRMED: "border-[#286B50]/30 bg-gradient-to-br from-[#FFF8E9] to-[#DFF0E3]/65 text-[#1B3A2B]",
    CHECKED_IN: "border-emerald-300 bg-gradient-to-br from-emerald-50 to-[#DFF0E3]/70 text-[#1B3A2B]",
    PAYMENT_PENDING: "border-amber-300 bg-gradient-to-br from-[#FFF8E9] to-amber-50 text-amber-950",
    ASSIGNMENT_PENDING: "border-amber-300 bg-gradient-to-br from-[#FFF8E9] to-amber-50 text-amber-950",
    REGISTRATION_PENDING: "border-amber-300 bg-gradient-to-br from-[#FFF8E9] to-amber-50 text-amber-950",
    CANCELLED: "border-slate-300 bg-slate-50 text-slate-800",
    EXPIRED: "border-slate-300 bg-slate-50 text-slate-800",
    INVALID: "border-red-300 bg-red-50/80 text-red-950",
  };

  return (
    <section
      aria-label="ব্যক্তিগতকৃত শুভেচ্ছা বার্তা"
      className={`rounded-2xl border p-4 shadow-sm sm:p-5 ${toneClasses[state]}`}
    >
      <div className="flex items-start gap-2.5">
        <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-[#B27B12]" />
        <div className="min-w-0 flex-1 space-y-2.5 text-sm leading-relaxed sm:text-base">
          {state === "REGISTRATION_CONFIRMED" && (
            <>
              <p className="text-base font-bold text-[#286B50] sm:text-lg">
                {isFamily ? "আপনাদের সকলকে অভিনন্দন!" : "অভিনন্দন!"}
              </p>
              <p>
                সার্বজনীন আনন্দ ভ্রমণ ২০২৭-এ আপনার নিবন্ধন সফলভাবে সম্পন্ন হয়েছে। আমাদের আনন্দ আয়োজনের অংশীদার হওয়ার জন্য আপনাকে আন্তরিক ধন্যবাদ।
              </p>
              {displayTicketId && (
                <p className="font-bold text-[#1E3A8A]">
                  আপনার Ticket ID:{" "}
                  <span className="font-mono">{displayTicketId}</span>
                </p>
              )}
              <p className="inline-block rounded-xl bg-[#F5C65D]/40 px-3 py-1 text-sm font-bold text-[#1B4936]">
                {countdown.phase === "BEFORE"
                  ? `আনন্দের সেই বিশেষ দিনের ${countdown.shortCountdownBn}`
                  : countdown.headlineBn}
              </p>
              <p className="text-slate-700">
                আপনার উপস্থিতি আমাদের আয়োজনকে আরও আনন্দময় করে তুলবে। দেখা হচ্ছে আনন্দের দিনে!
              </p>
            </>
          )}

          {state === "REGISTRATION_PENDING" && (
            <>
              <p className="text-base font-bold text-amber-900 sm:text-lg">
                {isFamily ? "ধন্যবাদ! আপনাদের আবেদন গৃহীত হয়েছে।" : "ধন্যবাদ! আপনার আবেদন গৃহীত হয়েছে।"}
              </p>
              <p>
                সার্বজনীন আনন্দ ভ্রমণ ২০২৭-এ নিবন্ধন জমা হয়েছে। পেমেন্ট যাচাই সম্পন্ন হলেই আপনার চূড়ান্ত ৩-ডিজিট টিকিট নম্বর (001–500) বরাদ্দ ও সক্রিয় হবে।
              </p>
              {referenceCode && (
                <p className="font-semibold text-amber-950">
                  রেফারেন্স নম্বর: <span className="font-mono font-bold">{referenceCode}</span>
                </p>
              )}
              <p className="inline-block rounded-xl bg-white/80 px-3 py-1 text-sm font-bold text-[#286B50] ring-1 ring-amber-300">
                {countdown.headlineBn}
              </p>
            </>
          )}

          {state === "ASSIGNED" && (
            <>
              <p className="text-base font-bold text-[#286B50] sm:text-lg">
                প্রিয় {cleanName},
              </p>
              <p>সার্বজনীন আনন্দ ভ্রমণ ২০২৭-এ আপনাকে স্বাগতম!</p>
              {displayTicketId && (
                <p className="font-bold text-[#1E3A8A]">
                  আপনার Ticket ID:{" "}
                  <span className="font-mono">{displayTicketId}</span>
                </p>
              )}
              <p className="inline-block rounded-xl bg-[#F5C65D]/40 px-3 py-1 text-sm font-bold text-[#1B4936]">
                {countdown.phase === "BEFORE"
                  ? `আনন্দের সেই বিশেষ দিনের ${countdown.shortCountdownBn}`
                  : countdown.headlineBn}
              </p>
              <p>
                আপনার উপস্থিতির অপেক্ষায় রইলাম। পরিবার-পরিজন নিয়ে প্রস্তুত থাকুন এক আনন্দময় দিনের জন্য!
              </p>
            </>
          )}

          {state === "CHECKED_IN" && (
            <>
              <p className="text-base font-bold text-emerald-900 sm:text-lg">
                প্রিয় {cleanName}, আনন্দ ভ্রমণে আপনাকে স্বাগতম!
              </p>
              <p>
                আপনার টিকিট ইতোমধ্যেই ভেন্যুতে সফলভাবে চেক-ইন সম্পন্ন হয়েছে।
                {checkedInAt
                  ? ` (${new Date(checkedInAt).toLocaleTimeString("bn-BD", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })})`
                  : ""}
              </p>
              {displayTicketId && (
                <p className="font-bold text-[#1E3A8A]">
                  Ticket ID: <span className="font-mono">{displayTicketId}</span>
                </p>
              )}
              <p>আপনার দিনটি আনন্দময় ও স্মরণীয় হোক!</p>
            </>
          )}

          {state === "PAYMENT_PENDING" && (
            <>
              <p className="text-base font-bold text-amber-900 sm:text-lg">
                প্রিয় {cleanName},
              </p>
              <p>
                সার্বজনীন আনন্দ ভ্রমণ ২০২৭-এ আপনার নিবন্ধন পাওয়া গেছে, তবে পেমেন্ট যাচাই এখনও অপেক্ষমাণ রয়েছে। পেমেন্ট নিশ্চিত হলেই আপনার টিকিট চূড়ান্তভাবে অনুমোদিত হবে।
              </p>
              {displayTicketId && (
                <p className="font-bold text-amber-950">
                  অপেক্ষমাণ Ticket ID:{" "}
                  <span className="font-mono">{displayTicketId}</span>
                </p>
              )}
              <p className="inline-block rounded-xl bg-white/80 px-3 py-1 text-sm font-bold text-[#286B50] ring-1 ring-amber-300">
                {countdown.headlineBn}
              </p>
            </>
          )}

          {state === "ASSIGNMENT_PENDING" && (
            <>
              <p className="text-base font-bold text-amber-900 sm:text-lg">
                প্রিয় {cleanName},
              </p>
              <p>
                আপনার নিবন্ধনটি জমা হয়েছে — পেমেন্ট যাচাই ও চূড়ান্ত Ticket ID বরাদ্দ প্রক্রিয়াধীন রয়েছে। অনুগ্রহ করে কিছুক্ষণ পর পুনরায় যাচাই করুন।
              </p>
              <p className="inline-block rounded-xl bg-white/80 px-3 py-1 text-sm font-bold text-[#286B50] ring-1 ring-amber-300">
                {countdown.headlineBn}
              </p>
            </>
          )}

          {state === "AVAILABLE" && (
            <>
              <p className="text-base font-bold text-[#286B50] sm:text-lg">
                টিকিটটি বর্তমানে বিক্রির জন্য উপলব্ধ।
              </p>
              <p>
                আপনি অনলাইনে নিবন্ধন সম্পন্ন করে এই টিকিটটি সংগ্রহ করতে পারেন।
              </p>
            </>
          )}

          {state === "BOOKED" && (
            <>
              <p className="text-base font-bold text-blue-900 sm:text-lg">
                {participantName ? `প্রিয় ${cleanName},` : "টিকিট বুকিং তথ্য"}
              </p>
              <p>
                এই টিকিটটি ইতোমধ্যে বুক করা হয়েছে। নতুন করে একই টিকিট বুক করা যাবে না।
              </p>
            </>
          )}

          {(state === "CANCELLED" || state === "EXPIRED") && (
            <>
              <p className="text-base font-bold text-slate-900 sm:text-lg">
                {state === "EXPIRED"
                  ? "টিকিটের মেয়াদোত্তীর্ণ হয়েছে"
                  : "টিকিট বাতিল করা হয়েছে"}
              </p>
              <p>
                {participantName ? `প্রিয় ${cleanName}, ` : ""}দুঃখিত, এই টিকিটটি আর কার্যকর নয়। প্রয়োজনে আয়োজক কমিটির হেল্পলাইনে যোগাযোগ করুন।
              </p>
            </>
          )}

          {state === "INVALID" && (
            <>
              <p className="text-base font-bold text-red-900 sm:text-lg">
                অবৈধ টিকিট তথ্য
              </p>
              <p>
                প্রদত্ত টিকিট বা QR কোডটি সিস্টেমে যাচাই করা যায়নি। সঠিক Ticket ID, মোবাইল নম্বর অথবা অফিসিয়াল QR কোড ব্যবহার করুন।
              </p>
            </>
          )}

          {/* Event Date & Venue Details */}
          {state !== "CANCELLED" && state !== "EXPIRED" && state !== "INVALID" && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs font-semibold text-[#286B50] sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-4 w-4 shrink-0 text-[#B27B12]" />
                <span>তারিখ: {eventDateBn}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 shrink-0 text-[#286B50]" />
                <span>স্থান: {venueBn}</span>
              </span>
            </div>
          )}

          {/* Dual Organizer Signature */}
          <DualSignature variant="compact" />
        </div>
      </div>
    </section>
  );
}
