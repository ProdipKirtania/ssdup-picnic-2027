import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { RegistrationForm } from "@/components/RegistrationForm";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { getOrganizerLogoSrc } from "@/lib/assets";
import { toBengaliDigits } from "@/lib/bengali";
import { getActiveBuildings } from "@/lib/services/building-service";
import { getPublicEventSummary } from "@/lib/services/picnic-service";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const logoSrc = getOrganizerLogoSrc();
  const [summary, buildings] = await Promise.all([
    getPublicEventSummary(),
    getActiveBuildings(),
  ]);
  const { event, settings, fee_structures, stats } = summary;

  return (
    <div className="min-h-screen bg-[#FFFDF7] text-slate-900">
      <SiteHeader
        logoSrc={logoSrc}
        organizerName={event.organizer_bn}
        eventTitle={event.title_bn}
        activePath="/register"
      />

      <main className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-5">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[#1E3A8A] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>মূল পাতায় ফিরে যান</span>
          </Link>

          <h1 className="mt-2 text-2xl font-bold text-[#1E3A8A]">
            পারিবারিক ও ব্যক্তিগত নিবন্ধন ফর্ম
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {event.event_date_bn} • {event.venue_bn}
          </p>
          <p className="mt-1 text-xs font-medium text-[#D97706]">
            অবশিষ্ট টিকিট:{" "}
            {toBengaliDigits(stats.remaining_online_serials)} / ৫০০ টি
            (SSDUP-0001 – SSDUP-0500)
          </p>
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
