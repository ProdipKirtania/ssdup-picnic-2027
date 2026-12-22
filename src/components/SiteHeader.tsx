import Link from "next/link";
import { Ticket, UserPlus } from "lucide-react";
import { OrganizerLogo } from "@/components/OrganizerLogo";

interface SiteHeaderProps {
  logoSrc: string;
  organizerName: string;
  eventTitle: string;
  activePath?: "/" | "/register" | "/my-ticket";
}

export function SiteHeader({
  logoSrc,
  organizerName,
  eventTitle,
  activePath = "/",
}: SiteHeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-[#286B50]/15 bg-[#FFF8E9]/92 backdrop-blur-md print:hidden">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
        <Link
          href="/"
          className="flex min-h-[44px] min-w-0 items-center gap-2.5 rounded-xl pr-1"
        >
          <OrganizerLogo
            src={logoSrc}
            size={42}
            className="ring-2 ring-[#286B50]/25"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold leading-tight text-[#286B50] sm:text-base">
              {eventTitle}
            </p>
            <p className="truncate text-xs font-medium text-[#286B50]/75">
              {organizerName}
            </p>
          </div>
        </Link>

        <nav className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <Link
            href="/my-ticket"
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-semibold transition-colors ${
              activePath === "/my-ticket"
                ? "border-[#286B50] bg-[#DFF0E3] text-[#286B50]"
                : "border-[#286B50]/25 bg-white text-[#286B50] hover:bg-[#DFF0E3]/60"
            }`}
          >
            <Ticket className="h-4 w-4 shrink-0" />
            <span>আমার টিকিট</span>
          </Link>

          {activePath !== "/register" && (
            <Link
              href="/register"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#286B50] px-3.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#1E533E]"
            >
              <UserPlus className="h-4 w-4 shrink-0 text-[#F5C65D]" />
              <span>নিবন্ধন</span>
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
