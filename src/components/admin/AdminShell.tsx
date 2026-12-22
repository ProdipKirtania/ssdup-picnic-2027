"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  Bus,
  ClipboardList,
  History,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Printer,
  ScanLine,
  ShieldAlert,
  Trophy,
  UserPlus,
  Users,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";
import { OrganizerLogo } from "@/components/OrganizerLogo";
import {
  getRoleLabelBn,
  hasFinancialAccess,
  hasPermission,
  isSuperAdmin,
} from "@/lib/auth/rbac";
import type { AdminSessionUser } from "@/types/admin";

interface AdminShellProps {
  logoSrc: string;
  user: AdminSessionUser;
  activeTab:
    | "dashboard"
    | "registrations"
    | "assisted"
    | "paper-book"
    | "print"
    | "finance"
    | "transport"
    | "checkin"
    | "raffle"
    | "reports"
    | "committee"
    | "food-activities"
    | "content"
    | "audit";
  children: React.ReactNode;
}

export function AdminShell({
  logoSrc,
  user,
  activeTab,
  children,
}: AdminShellProps) {
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  const navItems = [
    {
      key: "dashboard" as const,
      href: "/admin",
      label: "ড্যাশবোর্ড",
      icon: LayoutDashboard,
      visible: true,
    },
    {
      key: "registrations" as const,
      href: "/admin/registrations",
      label: "নিবন্ধন তালিকা",
      icon: ClipboardList,
      visible:
        isSuperAdmin(user) ||
        hasPermission(user, "REGISTRATION") ||
        hasPermission(user, "REPORTS"),
    },
    {
      key: "assisted" as const,
      href: "/admin/assisted-registration",
      label: "বুথ / ওয়াক-ইন",
      icon: UserPlus,
      visible: hasPermission(user, "REGISTRATION"),
    },
    {
      key: "paper-book" as const,
      href: "/admin/paper-book",
      label: "পেপার বুক",
      icon: BookOpen,
      visible:
        hasPermission(user, "PAPER_BOOK") ||
        hasPermission(user, "REGISTRATION"),
    },
    {
      key: "print" as const,
      href: "/admin/print",
      label: "টিকিট ও A4 প্রিন্ট",
      icon: Printer,
      visible:
        hasPermission(user, "TICKET_PRINT") ||
        hasPermission(user, "PAPER_BOOK") ||
        hasPermission(user, "REGISTRATION"),
    },
    {
      key: "checkin" as const,
      href: "/admin/checkin",
      label: "চেক-ইন ও ফুড",
      icon: ScanLine,
      visible: true,
    },
    {
      key: "raffle" as const,
      href: "/admin/raffle",
      label: "র‍্যাফল ড্র",
      icon: Trophy,
      visible:
        isSuperAdmin(user) ||
        hasPermission(user, "REGISTRATION") ||
        hasPermission(user, "REPORTS") ||
        hasPermission(user, "COMMUNICATION"),
    },
    {
      key: "transport" as const,
      href: "/admin/transport",
      label: "বাস ও পরিবহন",
      icon: Bus,
      visible:
        hasPermission(user, "TRANSPORT") || hasPermission(user, "REGISTRATION"),
    },
    {
      key: "reports" as const,
      href: "/admin/reports",
      label: "রিপোর্ট ও এক্সপোর্ট",
      icon: BarChart3,
      visible:
        isSuperAdmin(user) ||
        hasPermission(user, "REPORTS") ||
        hasPermission(user, "REGISTRATION") ||
        hasFinancialAccess(user),
    },
    {
      key: "finance" as const,
      href: "/admin/finance",
      label: "অর্থ ও হিসাব",
      icon: Wallet,
      visible: hasFinancialAccess(user),
    },
    {
      key: "committee" as const,
      href: "/admin/committee",
      label: "কমিটি পরিচালনা",
      icon: Users,
      visible: hasPermission(user, "REGISTRATION") || hasPermission(user, "COMMUNICATION"),
    },
    {
      key: "food-activities" as const,
      href: "/admin/food-activities",
      label: "খাবার ও কার্যক্রম",
      icon: UtensilsCrossed,
      visible: hasPermission(user, "REGISTRATION") || hasPermission(user, "COMMUNICATION"),
    },
    {
      key: "content" as const,
      href: "/admin/content",
      label: "ল্যান্ডিং ছবি",
      icon: ImageIcon,
      visible: isSuperAdmin(user),
    },
    {
      key: "audit" as const,
      href: "/admin/audit-logs",
      label: "অডিট লগ",
      icon: History,
      visible: hasFinancialAccess(user) && hasPermission(user, "REPORTS"),
    },
  ].filter((item) => item.visible);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/v1/admin/auth/logout", { method: "POST" });
      router.push("/admin/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FFFDF7] text-slate-900">
      <header className="sticky top-0 z-40 border-b border-amber-200 bg-[#1E3A8A] text-white print:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
          <Link href="/admin" className="flex min-h-[44px] min-w-0 items-center gap-2.5">
            <OrganizerLogo src={logoSrc} size={40} />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-amber-300">
                কমিটি পরিচালনা প্যানেল
              </p>
              <p className="truncate text-xs text-blue-100">
                {user.name_bn} • {getRoleLabelBn(user.role)}
              </p>
            </div>
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/"
              className="hidden min-h-[44px] items-center rounded-xl border border-blue-400/40 px-3 text-xs font-semibold text-white hover:bg-white/10 sm:inline-flex"
            >
              পাবলিক সাইট
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#B91C1C] px-3 text-xs font-bold text-white hover:bg-[#991B1B] disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" />
              <span>লগআউট</span>
            </button>
          </div>
        </div>

        {/* Mobile-safe tab navigation */}
        <nav className="border-t border-blue-800/80 bg-[#172554]">
          <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 py-1.5 sm:px-6">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.key;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors sm:text-sm ${
                    isActive
                      ? "bg-[#D97706] text-white"
                      : "text-blue-100 hover:bg-white/10"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-7">
        {children}
      </main>
    </div>
  );
}

export function AdminAccessDenied({ message }: { message?: string }) {
  return (
    <div className="rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
      <ShieldAlert className="mx-auto h-10 w-10 text-[#B91C1C]" />
      <h1 className="mt-3 text-xl font-bold text-[#1E3A8A]">
        প্রবেশাধিকার সংরক্ষিত (৪০৩)
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        {message ||
          "আপনার বর্তমান রোল বা অনুমতি অনুযায়ী এই মডিউলটি দেখার বা ব্যবহারের সুযোগ নেই।"}
      </p>
      <Link
        href="/admin"
        className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#1E3A8A] px-5 text-sm font-bold text-white"
      >
        ড্যাশবোর্ডে ফিরে যান
      </Link>
    </div>
  );
}
