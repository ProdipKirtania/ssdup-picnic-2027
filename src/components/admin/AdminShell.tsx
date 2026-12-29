"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  BookOpen,
  Bus,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  Grid3X3,
  History,
  Home,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Printer,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  Trophy,
  UserPlus,
  Users,
  UtensilsCrossed,
  Wallet,
  X,
} from "lucide-react";
import { NotificationBell } from "@/components/admin/NotificationBell";
import { OrganizerLogo } from "@/components/OrganizerLogo";
import {
  type AdminNavGroupKey,
  type AdminNavTabKey,
  getGroupedNavItems,
  getPermittedNavItems,
} from "@/lib/auth/navigation";
import { getRoleLabelBn, hasAnyPermission, isSuperAdmin } from "@/lib/auth/rbac";
import type { AdminSessionUser } from "@/types/admin";

interface AdminShellProps {
  logoSrc: string;
  user: AdminSessionUser;
  activeTab: AdminNavTabKey;
  children: React.ReactNode;
}

const NAV_ICONS: Record<AdminNavTabKey, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  inventory: Grid3X3,
  registrations: ClipboardList,
  assisted: UserPlus,
  "paper-book": BookOpen,
  print: Printer,
  checkin: ScanLine,
  transport: Bus,
  raffle: Trophy,
  finance: Wallet,
  reports: BarChart3,
  audit: History,
  notifications: Bell,
  committee: Users,
  "food-activities": UtensilsCrossed,
  content: ImageIcon,
  roles: ShieldCheck,
};

export function AdminShell({
  logoSrc,
  user,
  activeTab,
  children,
}: AdminShellProps) {
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<
    Partial<Record<AdminNavGroupKey, boolean>>
  >({});
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(
    null
  );

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMobileMenuOpen(false);
        setPwModalOpen(false);
      }
    }
    if (mobileMenuOpen || pwModalOpen) {
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }
  }, [mobileMenuOpen, pwModalOpen]);

  const navItems = getPermittedNavItems(user);
  const groupedNav = getGroupedNavItems(user);
  const currentNavItem =
    navItems.find((item) => item.key === activeTab) || navItems[0];
  const currentGroup = groupedNav.find((g) =>
    g.items.some((i) => i.key === activeTab)
  );

  function toggleGroup(groupKey: AdminNavGroupKey) {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupKey]: !prev[groupKey],
    }));
  }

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

  async function handleChangePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    setPwBusy(true);
    try {
      const res = await fetch("/api/v1/admin/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          current_password: curPw,
          new_password: newPw,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPwMsg({
          kind: "err",
          text: json?.message_bn || "পাসওয়ার্ড পরিবর্তন করা যায়নি।",
        });
        return;
      }
      setPwMsg({
        kind: "ok",
        text: json?.message_bn || "পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।",
      });
      setCurPw("");
      setNewPw("");
    } catch {
      setPwMsg({ kind: "err", text: "নেটওয়ার্ক ত্রুটি হয়েছে।" });
    } finally {
      setPwBusy(false);
    }
  }

  function renderNavLinks(onNavigate?: () => void) {
    return (
      <div className="space-y-3">
        {groupedNav.map((section) => {
          const isCollapsed =
            Boolean(collapsedGroups[section.groupKey]) &&
            section.groupKey !== currentGroup?.groupKey;
          return (
            <div key={section.groupKey} className="rounded-xl bg-white/5 p-1.5">
              <button
                type="button"
                onClick={() => toggleGroup(section.groupKey)}
                aria-expanded={!isCollapsed}
                className="flex min-h-[38px] w-full items-center justify-between rounded-lg px-2.5 text-left text-[11px] font-bold tracking-wide text-blue-200/85 uppercase hover:bg-white/10"
              >
                <span>{section.label}</span>
                {isCollapsed ? (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                )}
              </button>

              {!isCollapsed && (
                <div className="mt-1 space-y-1">
                  {section.items.map((item) => {
                    const Icon = NAV_ICONS[item.key] || LayoutDashboard;
                    const isActive = activeTab === item.key;
                    return (
                      <Link
                        key={item.key}
                        href={item.href}
                        onClick={onNavigate}
                        className={`flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
                          isActive
                            ? "bg-[#D97706] text-white shadow-xs"
                            : "text-blue-50 hover:bg-white/10"
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isActive ? "text-white" : "text-amber-300/90"
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FFFDF7] text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 border-b border-blue-900/40 bg-[#1E3A8A] text-white shadow-xs print:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            {/* Mobile/Tablet Menu Drawer Toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="অ্যাডমিন মেনু খুলুন"
              aria-expanded={mobileMenuOpen}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-blue-400/35 bg-[#172554] px-3 text-xs font-bold text-white hover:bg-white/10 lg:hidden"
            >
              <Menu className="h-4 w-4 text-amber-300" />
              <span>মেনু</span>
            </button>

            <div className="flex min-w-0 items-center gap-2.5">
              <Link
                href="/"
                title="ল্যান্ডিং পেজে ফিরে যান"
                aria-label="ল্যান্ডিং পেজে ফিরে যান"
                className="inline-flex shrink-0 items-center rounded-full transition-transform hover:scale-105"
              >
                <OrganizerLogo src={logoSrc} size={38} />
              </Link>
              <Link
                href="/admin"
                className="flex min-h-[44px] min-w-0 flex-col justify-center"
              >
                <p className="truncate text-sm font-bold text-amber-300">
                  SSDuP পরিচালনা প্যানেল
                </p>
                <p className="truncate text-xs text-blue-100">
                  {user.name_bn} • {getRoleLabelBn(user.role)}
                </p>
              </Link>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {(isSuperAdmin(user) ||
              hasAnyPermission(user, [
                "TICKET_INVENTORY_VIEW",
                "PAPERBOOK_SCAN_SELL",
                "TICKET_SEARCH",
                "TICKET_PRINT",
                "PAPER_BOOK",
              ])) && (
              <Link
                href="/admin/inventory"
                className={`hidden min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors sm:inline-flex ${
                  activeTab === "inventory"
                    ? "border-[#F5C65D] bg-[#286B50] text-white"
                    : "border-emerald-300/45 bg-emerald-600/30 text-emerald-100 hover:bg-emerald-600/50"
                }`}
              >
                <Grid3X3 className="h-4 w-4 text-[#F5C65D]" />
                <span>৫০০ টিকিট গ্রিড</span>
              </Link>
            )}
            {(isSuperAdmin(user) ||
              hasAnyPermission(user, ["NOTIFICATIONS_FINANCE", "NOTIFICATIONS_OPS"])) && (
              <NotificationBell />
            )}
            <button
              type="button"
              onClick={() => {
                setPwMsg(null);
                setPwModalOpen(true);
              }}
              aria-label="পাসওয়ার্ড পরিবর্তন"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-blue-400/40 px-2.5 text-xs font-semibold text-white hover:bg-white/10 sm:px-3"
            >
              <KeyRound className="h-3.5 w-3.5 text-amber-300" />
              <span className="hidden md:inline">পাসওয়ার্ড</span>
            </button>
            <Link
              href="/"
              className="hidden min-h-[44px] items-center gap-1.5 rounded-xl border border-blue-400/40 px-3 text-xs font-semibold text-white hover:bg-white/10 sm:inline-flex"
            >
              <span>পাবলিক সাইট</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#B91C1C] px-3 text-xs font-bold text-white hover:bg-[#991B1B] disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden xs:inline sm:inline">লগআউট</span>
            </button>
          </div>
        </div>

        {/* Mobile/Tablet Active Page Indicator Strip (zero horizontal scroll) */}
        <div className="flex items-center justify-between gap-2 border-t border-blue-800/80 bg-[#172554] px-3 py-1.5 text-xs lg:hidden">
          <div className="flex min-w-0 items-center gap-1.5 text-blue-100">
            <span className="shrink-0 text-blue-300">বর্তমান পাতা:</span>
            <span className="truncate font-bold text-amber-300">
              {currentNavItem?.label || "ড্যাশবোর্ড"}
            </span>
          </div>
          {activeTab !== "dashboard" && (
            <Link
              href="/admin"
              className="shrink-0 rounded-lg bg-white/10 px-2.5 py-1 font-semibold text-white hover:bg-white/20"
            >
              ড্যাশবোর্ড
            </Link>
          )}
        </div>
      </header>

      {/* Mobile / Tablet Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="অ্যাডমিন নেভিগেশন মেনু"
          className="fixed inset-0 z-50 flex lg:hidden print:hidden"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-2xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-[#172554] text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-blue-800 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-amber-300">
                  {user.name_bn}
                </p>
                <p className="truncate text-xs text-blue-200">
                  {getRoleLabelBn(user.role)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="মেনু বন্ধ করুন"
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-4">
              {renderNavLinks(() => setMobileMenuOpen(false))}
            </nav>

            <div className="space-y-2 border-t border-blue-800 p-3">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-blue-400/35 bg-white/5 text-xs font-bold text-white hover:bg-white/10"
              >
                <span>পাবলিক সাইট দেখুন</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#B91C1C] text-xs font-bold text-white hover:bg-[#991B1B]"
              >
                <LogOut className="h-4 w-4" />
                <span>লগআউট</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Change Own Password Modal */}
      {pwModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="পাসওয়ার্ড পরিবর্তন"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden"
          onClick={() => setPwModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-bold text-[#1E3A8A]">
                নিজের পাসওয়ার্ড পরিবর্তন করুন
              </h2>
              <button
                type="button"
                onClick={() => setPwModalOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleChangePasswordSubmit} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  বর্তমান পাসওয়ার্ড *
                </label>
                <input
                  type="password"
                  required
                  value={curPw}
                  onChange={(e) => setCurPw(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-base"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  নতুন পাসওয়ার্ড * (কমপক্ষে ৬ অক্ষর)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-base"
                />
              </div>
              {pwMsg && (
                <p
                  className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                    pwMsg.kind === "ok"
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-red-50 text-red-800"
                  }`}
                >
                  {pwMsg.text}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPwModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-xs font-bold text-slate-700"
                >
                  বন্ধ করুন
                </button>
                <button
                  type="submit"
                  disabled={pwBusy}
                  className="min-h-[44px] rounded-xl bg-[#1E3A8A] px-4 text-xs font-bold text-white disabled:opacity-60"
                >
                  {pwBusy ? "সংরক্ষণ হচ্ছে..." : "পাসওয়ার্ড আপডেট করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Desktop Left Sidebar + Fluid Content Area */}
      <div className="mx-auto max-w-7xl lg:flex lg:items-start print:block print:max-w-none">
        <aside
          aria-label="অ্যাডমিন নেভিগেশন"
          className="hidden lg:sticky lg:top-[65px] lg:flex lg:h-[calc(100vh-65px)] lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between lg:overflow-y-auto lg:bg-[#172554] lg:px-3 lg:py-4 lg:text-white print:hidden"
        >
          <div className="space-y-4">
            {/* Sidebar User Profile Card */}
            <div className="rounded-xl border border-blue-400/20 bg-white/5 px-3 py-2.5">
              <p className="truncate text-sm font-bold text-amber-300">
                {user.name_bn}
              </p>
              <p className="mt-0.5 inline-block rounded-full bg-blue-500/30 px-2 py-0.5 text-[11px] font-semibold text-blue-100">
                {getRoleLabelBn(user.role)}
              </p>
            </div>

            {renderNavLinks()}
          </div>
        </aside>

        <main className="min-w-0 flex-1 px-3 py-5 sm:px-6 sm:py-7 print:p-0">
          {/* Breadcrumb Navigation */}
          <nav
            aria-label="Breadcrumb"
            className="mb-4 flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-600 print:hidden"
          >
            <Link
              href="/admin"
              className="inline-flex items-center gap-1 text-[#286B50] hover:underline"
            >
              <Home className="h-3.5 w-3.5" />
              <span>ড্যাশবোর্ড</span>
            </Link>
            {currentGroup && activeTab !== "dashboard" && (
              <>
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                <span>{currentGroup.label}</span>
              </>
            )}
            {currentNavItem && activeTab !== "dashboard" && (
              <>
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                <span className="font-bold text-[#1E3A8A]">
                  {currentNavItem.label}
                </span>
              </>
            )}
          </nav>

          {children}
        </main>
      </div>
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
