import Link from "next/link";
import { ArrowLeft, BookOpen, CalendarDays, MapPin, Ticket } from "lucide-react";
import { RegistrationForm } from "@/components/RegistrationForm";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { getOrganizerLogoSrc } from "@/lib/assets";
import { toBengaliDigits } from "@/lib/bengali";
import { getActiveBuildings } from "@/lib/services/building-service";
import {
  getPublicEventSummary,
  getPublicPaymentMethods,
} from "@/lib/services/picnic-service";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const logoSrc = getOrganizerLogoSrc();
  const [summary, buildings, paymentMethods] = await Promise.all([
    getPublicEventSummary(),
    getActiveBuildings(),
    getPublicPaymentMethods(),
  ]);
  const { event, settings, fee_structures, stats } = summary;

  return (
    <div className="min-h-screen bg-[#FFF8E9] text-[#26352D]">
      <SiteHeader
        logoSrc={logoSrc}
        organizerName={event.organizer_bn}
        eventTitle={event.title_bn}
        activePath="/register"
      />

      <main className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-5 rounded-2xl border border-[#286B50]/20 bg-white p-4 shadow-xs sm:p-5">
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-bold text-[#286B50] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>মূল পাতায় ফিরে যান</span>
          </Link>

          <h1 className="mt-2 text-2xl font-bold text-[#286B50] sm:text-3xl">
            পিকনিক নিবন্ধন ফর্ম
          </h1>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-slate-600 sm:text-sm">
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="h-4 w-4 text-[#B27B12]" />
              {event.event_date_bn}
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-4 w-4 text-[#286B50]" />
              {event.venue_bn}
            </span>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#DFF0E3] px-3 py-1 text-xs font-bold text-[#286B50]">
              <Ticket className="h-3.5 w-3.5" />
              <span>
                অবশিষ্ট টিকিট: {toBengaliDigits(stats.remaining_online_serials)} / ৫০০ টি
                (001–500)
              </span>
            </div>

            <Link
              href="/guide"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#286B50]/25 bg-[#FFF8E9] px-3 py-1 text-xs font-bold text-[#286B50] transition hover:bg-[#DFF0E3]/70"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#B27B12]" />
              <span>কীভাবে নিবন্ধন করবেন? ছবি-সহ নিয়ম দেখুন →</span>
            </Link>
          </div>
        </div>

        <RegistrationForm
          logoSrc={logoSrc}
          organizerName={event.organizer_bn}
          helplinePhone={settings.helpline_contacts[0]?.phone || ""}
          eventSlug={event.slug}
          eventTitle={event.title_bn}
          eventDate={event.event_date_bn}
          venue={event.venue_bn}
          registrationOpen={event.registration_open}
          remainingOnlineSerials={stats.remaining_online_serials}
          settings={settings}
          feeTiers={fee_structures}
          buildings={buildings}
          paymentMethods={paymentMethods}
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
