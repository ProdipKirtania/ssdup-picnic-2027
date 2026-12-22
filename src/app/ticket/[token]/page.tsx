import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PublicDigitalTicketView } from "@/components/PublicDigitalTicketView";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { getOrganizerLogoSrc } from "@/lib/assets";
import { getPublicEventSummary } from "@/lib/services/picnic-service";
import { getPublicDigitalTicketByToken } from "@/lib/services/ticket-service";

export const dynamic = "force-dynamic";

export default async function PublicTicketTokenPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const logoSrc = getOrganizerLogoSrc();

  const [summary, ticket] = await Promise.all([
    getPublicEventSummary(),
    getPublicDigitalTicketByToken(decodeURIComponent(token)),
  ]);

  const { event, settings } = summary;
  const helplinePhone = settings.helpline_contacts[0]?.phone || "";

  return (
    <div className="min-h-screen bg-[#FFF8E9] text-[#26352D]">
      <SiteHeader
        logoSrc={logoSrc}
        organizerName={event.organizer_bn}
        eventTitle={event.title_bn}
        activePath="/my-ticket"
      />

      <main className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-8">
        <Link
          href="/my-ticket"
          className="mb-4 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[#286B50] hover:underline print:hidden"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>আমার টিকিট অনুসন্ধান</span>
        </Link>

        <PublicDigitalTicketView
          ticket={ticket}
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
