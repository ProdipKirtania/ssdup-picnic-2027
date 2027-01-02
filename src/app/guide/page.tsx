import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  MapPin,
  QrCode,
  Ticket,
  UserPlus,
} from "lucide-react";
import { SelfRegistrationGuideClient } from "@/components/SelfRegistrationGuideClient";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { getOrganizerLogoSrc } from "@/lib/assets";
import { toBengaliDigits } from "@/lib/bengali";
import { getPublicEventSummary } from "@/lib/services/picnic-service";

export const dynamic = "force-dynamic";

export default async function GuidePage() {
  const logoSrc = getOrganizerLogoSrc();
  const summary = await getPublicEventSummary();
  const { event, settings, fee_structures, stats } = summary;

  return (
    <div className="min-h-screen bg-[#FFF8E9] text-[#26352D]">
      <SiteHeader
        logoSrc={logoSrc}
        organizerName={event.organizer_bn}
        eventTitle={event.title_bn}
        activePath="/guide"
      />

      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6 rounded-3xl border border-[#286B50]/20 bg-white p-5 shadow-xs sm:p-6">
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-bold text-[#286B50] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>মূল পাতায় ফিরে যান</span>
          </Link>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DFF0E3] px-3 py-0.5 text-xs font-bold text-[#286B50]">
              <BookOpen className="h-3.5 w-3.5" />
              <span>ছবি-সহ সহজ ওয়েব নির্দেশিকা</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF8E9] px-3 py-0.5 text-xs font-bold text-[#1B4936] ring-1 ring-[#286B50]/15">
              <Ticket className="h-3.5 w-3.5 text-[#286B50]" />
              <span>
                অবশিষ্ট টিকিট: {toBengaliDigits(stats.remaining_online_serials)} / ৫০০ টি
              </span>
            </span>
          </div>

          <h1 className="mt-3 text-2xl font-bold text-[#286B50] sm:text-3xl">
            অনলাইনে পিকনিক নিবন্ধন করার নিয়ম
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            নিচের ধাপগুলো ও প্রকৃত স্ক্রিনশট দেখে প্রথমবার অংশগ্রহণকারীরাও কয়েক মিনিটে নিজের বা পুরো পরিবারের নিবন্ধন সম্পন্ন করতে পারবেন।
          </p>

          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-slate-600 sm:text-sm">
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="h-4 w-4 text-[#B27B12]" />
              {event.event_date_bn}
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-4 w-4 text-[#286B50]" />
              {event.venue_bn}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap gap-2.5">
            <Link
              href="/register"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#286B50] px-4 text-sm font-bold text-white shadow-xs transition hover:bg-[#1E533E]"
            >
              <UserPlus className="h-4 w-4 text-[#F5C65D]" />
              <span>নিবন্ধন শুরু করুন</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/my-ticket"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#286B50]/25 bg-[#FFF8E9] px-4 text-sm font-bold text-[#286B50] transition hover:bg-[#DFF0E3]/65"
            >
              <QrCode className="h-4 w-4" />
              <span>টিকিট যাচাই করুন</span>
            </Link>
          </div>
        </div>

        <SelfRegistrationGuideClient
          feeTiers={fee_structures}
          helplineContacts={settings.helpline_contacts}
        />
      </main>

      <SiteFooter
        logoSrc={logoSrc}
        organizerName={event.organizer_bn}
        eventTitle={event.title_bn}
        eventDate={event.event_date_bn}
        venue={event.venue_bn}
      />
    </div>
  );
}
