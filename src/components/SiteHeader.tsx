import Link from "next/link";
import { LogIn, Ticket, UserPlus } from "lucide-react";
import { OrganizerLogo } from "@/components/OrganizerLogo";

interface SiteHeaderProps {
  logoSrc: string;
  organizerName: string;
  eventTitle: string;
  activePath?: "/" | "/register" | "/my-ticket" | "/guide";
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
          className="flex min-h-[44px] min-w-0 items-center gap-2 rounded-xl pr-1"
        >
          <OrganizerLogo
            src={logoSrc}
            size={40}
            className="shrink-0 ring-2 ring-[#286B50]/25"
          />
          <div className="hidden min-w-0 sm:block">
            <p className="truncate text-sm font-bold leading-tight text-[#286B50] sm:text-base">
              {eventTitle}
            </p>
            <p className="truncate text-xs font-medium text-[#286B50]/75">
              {organizerName}
            </p>
          </div>
          <div className="min-w-0 sm:hidden">
            <p className="truncate text-xs font-bold leading-tight text-[#286B50]">
              {eventTitle}
            </p>
          </div>
        </Link>

        <nav
          aria-label="প্রাথমিক মেনু"
          className="flex shrink-0 items-center gap-1 sm:gap-2"
        >
          <Link
            href="/my-ticket"
            className={`inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border px-2.5 text-xs font-semibold transition-colors sm:px-3.5 sm:text-sm ${
              activePath === "/my-ticket"
                ? "border-[#286B50] bg-[#DFF0E3] text-[#286B50]"
                : "border-[#286B50]/25 bg-white text-[#286B50] hover:bg-[#DFF0E3]/60"
            }`}
          >
            <Ticket className="h-4 w-4 shrink-0" />
            <span>টিকিট চেক</span>
          </Link>

          <Link
            href="/register"
            className={`inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl px-2.5 text-xs font-bold shadow-sm transition-colors sm:px-3.5 sm:text-sm ${
              activePath === "/register"
                ? "bg-[#1E533E] text-white ring-2 ring-[#F5C65D]"
                : "bg-[#286B50] text-white hover:bg-[#1E533E]"
            }`}
          >
            <UserPlus className="h-4 w-4 shrink-0 text-[#F5C65D]" />
            <span>নিবন্ধন</span>
          </Link>

          <Link
            href="/admin/login"
            className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-[#286B50]/25 bg-[#F5C65D]/30 px-2.5 text-xs font-bold text-[#1B4936] transition-colors hover:bg-[#F5C65D]/55 sm:px-3.5 sm:text-sm"
          >
            <LogIn className="h-4 w-4 shrink-0" />
            <span>লগইন</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
