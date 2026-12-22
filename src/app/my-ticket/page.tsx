import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { MyTicketLookup } from "@/components/MyTicketLookup";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { getOrganizerLogoSrc } from "@/lib/assets";
import { getPublicEventSummary } from "@/lib/services/picnic-service";

export const dynamic = "force-dynamic";

export default async function MyTicketPage({
  searchParams,
}: {
  searchParams: Promise<{ tracking?: string }>;
}) {
  const params = await searchParams;
  const logoSrc = getOrganizerLogoSrc();
  const summary = await getPublicEventSummary();
  const { event, settings } = summary;
  const helplinePhone = settings.helpline_contacts[0]?.phone || "";

  return (
    <div className="min-h-screen bg-[#FFFDF7] text-slate-900">
      <SiteHeader
        logoSrc={logoSrc}
        organizerName={event.organizer_bn}
        eventTitle={event.title_bn}
        activePath="/my-ticket"
      />

      <main className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-8">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[#1E3A8A] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>মূল পাতায় ফিরে যান</span>
        </Link>

        <h1 className="mt-2 text-2xl font-bold text-[#1E3A8A]">
          আমার টিকিট ও নিবন্ধন যাচাই
        </h1>
        <p className="mt-1 mb-5 text-sm text-slate-600">
          আপনার ট্র্যাকিং কোড ও নিবন্ধিত মোবাইল নম্বর দিয়ে পরিবারের ডিজিটাল টিকিট প্রিভিউ ও টিকিট সিরিয়াল দেখুন।
        </p>

        <MyTicketLookup
          initialTracking={params.tracking || ""}
          logoSrc={logoSrc}
          eventTitle={event.title_bn}
          organizerName={event.organizer_bn}
          eventDate={event.event_date_bn}
          venue={event.venue_bn}
          helplinePhone={helplinePhone}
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
