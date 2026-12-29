import Link from "next/link";
import { OrganizerLogo } from "@/components/OrganizerLogo";

interface SiteFooterProps {
  logoSrc: string;
  organizerName: string;
  eventTitle: string;
  eventDate: string;
  venue: string;
}

export function SiteFooter({
  logoSrc,
  organizerName,
  eventTitle,
  eventDate,
  venue,
}: SiteFooterProps) {
  return (
    <footer className="border-t border-[#286B50]/20 bg-[#286B50] text-white print:hidden">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Link
              href="/"
              title="মূল ল্যান্ডিং পেজে যান"
              aria-label="মূল ল্যান্ডিং পেজে যান"
              className="inline-flex shrink-0 rounded-full transition-transform hover:scale-105"
            >
              <OrganizerLogo src={logoSrc} size={48} className="bg-white p-0.5" />
            </Link>
            <div>
              <h2 className="text-base font-bold text-[#F5C65D]">
                {eventTitle}
              </h2>
              <p className="text-sm text-[#DFF0E3]">{organizerName}</p>
              <p className="mt-1 text-xs text-[#DFF0E3]/85">
                {eventDate} • {venue}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href="/my-ticket"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-[#DFF0E3]/30 px-4 text-sm font-medium text-white transition-colors hover:bg-white/10"
            >
              টিকিট চেক
            </Link>
            <Link
              href="/register"
              className="inline-flex min-h-[44px] items-center rounded-xl bg-[#F5C65D] px-4 text-sm font-bold text-[#1B4936] transition-colors hover:bg-[#F7D179]"
            >
              পিকনিক নিবন্ধন
            </Link>
            <Link
              href="/admin/login"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-[#DFF0E3]/30 px-4 text-sm font-medium text-white transition-colors hover:bg-white/10"
            >
              ইউজার লগইন
            </Link>
          </div>
        </div>

        <div className="mt-6 border-t border-white/15 pt-4 text-xs text-[#DFF0E3]/80">
          <p>© ২০২৭ {organizerName}। সর্বস্বত্ব সংরক্ষিত।</p>
        </div>
      </div>
    </footer>
  );
}
