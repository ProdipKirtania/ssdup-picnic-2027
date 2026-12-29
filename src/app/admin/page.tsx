import Link from "next/link";
import { redirect } from "next/navigation";
import {
  BookOpen,
  ClipboardList,
  Lock,
  QrCode,
  Ticket,
  Trophy,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import {
  AdminAccessDenied,
  AdminShell,
} from "@/components/admin/AdminShell";
import { getOrganizerLogoSrc } from "@/lib/assets";
import {
  hasFinancialAccess,
  hasPermission,
  isSuperAdmin,
} from "@/lib/auth/rbac";
import { getAdminSession } from "@/lib/auth/session";
import { formatBdt, toBengaliDigits } from "@/lib/bengali";
import { getAdminDashboardSummary } from "@/lib/services/admin-service";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const user = await getAdminSession();
  if (!user) {
    redirect("/admin/login");
  }

  const logoSrc = getOrganizerLogoSrc();
  if (!isSuperAdmin(user) && !hasPermission(user, "DASHBOARD")) {
    return (
      <AdminShell logoSrc={logoSrc} user={user} activeTab="dashboard">
        <AdminAccessDenied message="মূল ড্যাশবোর্ড দেখার অনুমতি আপনার অ্যাকাউন্টে নেই। বাম দিকের মেনু থেকে আপনার অনুমোদিত মডিউল নির্বাচন করুন।" />
      </AdminShell>
    );
  }

  const summary = await getAdminDashboardSummary(user);
  const canFinance = hasFinancialAccess(user);
  const canOps = Boolean(summary.can_view_ops);

  const channelLabels: Record<string, string> = {
    ONLINE_SELF: "অনলাইন সেলফ",
    BOOTH_DIGITAL: "ডিজিটাল বুথ",
    WALK_IN: "ওয়াক-ইন",
    OFFLINE_PREPRINTED: "প্রি-প্রিন্টেড অফলাইন",
    OFFLINE_BOOK: "পেপার বুক (লিগ্যাসি)",
  };

  return (
    <AdminShell logoSrc={logoSrc} user={user} activeTab="dashboard">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-[#1E3A8A] sm:text-2xl">
              পরিচালনা ড্যাশবোর্ড
            </h1>
            <p className="text-xs text-slate-600 sm:text-sm">
              নিবন্ধন, সিরিয়াল বরাদ্দ ও {canFinance ? "আর্থিক সারসংক্ষেপ" : "পরিচালনা তথ্য"}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {(hasPermission(user, "ASSISTED_REGISTRATION") ||
              hasPermission(user, "REGISTRATION")) && (
              <Link
                href="/admin/assisted-registration"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#B91C1C] px-4 text-xs font-bold text-white hover:bg-[#991B1B] sm:text-sm"
              >
                <UserPlus className="h-4 w-4" />
                <span>বুথ / ওয়াক-ইন নিবন্ধন</span>
              </Link>
            )}
            {canFinance && (
              <Link
                href="/admin/finance"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 text-xs font-bold text-white hover:bg-[#172554] sm:text-sm"
              >
                <Wallet className="h-4 w-4" />
                <span>পেমেন্ট যাচাই ও হিসাব</span>
              </Link>
            )}
            {hasPermission(user, "TICKET_PRINT") && (
              <Link
                href="/admin/print?mode=qr-stickers"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#286B50] px-4 text-xs font-bold text-white hover:bg-[#1E533E] sm:text-sm"
              >
                <QrCode className="h-4 w-4" />
                <span>A4 QR স্টিকার শিট</span>
              </Link>
            )}
            {hasPermission(user, "RAFFLE") && (
              <Link
                href="/admin/raffle"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#D97706] px-4 text-xs font-bold text-white hover:bg-[#B45309] sm:text-sm"
              >
                <Trophy className="h-4 w-4" />
                <span>র‍্যাফল ড্র</span>
              </Link>
            )}
          </div>
        </div>

        {/* Core Operational KPIs (Strictly Permission-Restricted) */}
        {canOps ? (
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-blue-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold text-slate-600">মোট নিবন্ধন</p>
              <p className="mt-1 text-2xl font-bold text-[#1E3A8A]">
                {toBengaliDigits(summary.total_registrations)}
              </p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold text-slate-600">মোট পরিবার</p>
              <p className="mt-1 text-2xl font-bold text-[#D97706]">
                {toBengaliDigits(summary.total_families)}
              </p>
            </div>
            <div className="rounded-2xl border border-red-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold text-slate-600">মোট অংশগ্রহণকারী</p>
              <p className="mt-1 text-2xl font-bold text-[#B91C1C]">
                {toBengaliDigits(summary.total_participants)}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold text-slate-600">খাবার (আমিষ / নিরামিষ)</p>
              <p className="mt-1 text-lg font-bold text-emerald-800">
                {toBengaliDigits(summary.food_breakdown.non_veg)} /{" "}
                {toBengaliDigits(summary.food_breakdown.veg)}
              </p>
            </div>
          </section>
        ) : (
          <section className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
            <Lock className="h-5 w-5 shrink-0 text-slate-400" />
            <span>
              বিস্তারিত নিবন্ধন ও অংশগ্রহণকারী পরিসংখ্যান আপনার রোলের জন্য সংরক্ষিত। অনুমোদিত তথ্য নিচে প্রদর্শিত হচ্ছে।
            </span>
          </section>
        )}

        {/* Financial KPIs (Strictly Permission-Restricted) */}
        {summary.financial_summary ? (
          <section className="rounded-2xl border border-amber-300 bg-white p-4 shadow-sm sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold text-[#1E3A8A]">
                <Wallet className="h-5 w-5 text-[#D97706]" />
                <span>আর্থিক সারসংক্ষেপ (অনুমোদিত)</span>
              </h2>
              {summary.financial_summary.pending_verification_count > 0 && (
                <Link
                  href="/admin/finance"
                  className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-[#B91C1C]"
                >
                  যাচাই বাকি:{" "}
                  {toBengaliDigits(
                    summary.financial_summary.pending_verification_count
                  )}{" "}
                  টি
                </Link>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-[#FFFDF7] p-3 border border-slate-200">
                <p className="text-xs text-slate-600">মোট প্রাপ্য টিকিট ফি</p>
                <p className="mt-1 text-lg font-bold text-slate-900">
                  {formatBdt(summary.financial_summary.total_ticket_expected)}
                </p>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3 border border-emerald-200">
                <p className="text-xs text-emerald-800">আদায়কৃত টিকিট ফি</p>
                <p className="mt-1 text-lg font-bold text-emerald-900">
                  {formatBdt(summary.financial_summary.total_ticket_collected)}
                </p>
              </div>
              <div className="rounded-xl bg-red-50 p-3 border border-red-200">
                <p className="text-xs text-red-800">মোট বকেয়া</p>
                <p className="mt-1 text-lg font-bold text-[#B91C1C]">
                  {formatBdt(summary.financial_summary.total_ticket_due)}
                </p>
              </div>
              <div className="rounded-xl bg-blue-50 p-3 border border-blue-200">
                <p className="text-xs text-blue-900">সংগ্রহকারীর হাতে নগদ</p>
                <p className="mt-1 text-lg font-bold text-[#1E3A8A]">
                  {formatBdt(summary.financial_summary.total_cash_in_hand)}
                </p>
              </div>
              <div className="rounded-xl bg-amber-50 p-3 border border-amber-200">
                <p className="text-xs text-amber-900">অনুদান ও স্পন্সর (প্রাপ্ত)</p>
                <p className="mt-1 text-lg font-bold text-[#D97706]">
                  {formatBdt(summary.financial_summary.total_donations)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
                <p className="text-xs text-slate-600">মোট অনুমোদিত খরচ</p>
                <p className="mt-1 text-lg font-bold text-slate-900">
                  {formatBdt(summary.financial_summary.total_expenses)}
                </p>
              </div>
              <div className="col-span-2 rounded-xl bg-[#1E3A8A] p-3 text-white">
                <p className="text-xs text-blue-200">
                  নিট উদ্বৃত্ত / ঘাটতি (মোট যাচাইকৃত আয় − অনুমোদিত খরচ)
                </p>
                <p className="mt-1 text-xl font-bold text-amber-300">
                  {summary.financial_summary.net_surplus_deficit < 0 ? "-" : ""}
                  {formatBdt(
                    Math.abs(summary.financial_summary.net_surplus_deficit)
                  )}
                </p>
              </div>
            </div>
          </section>
        ) : (
          <section className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
            <Lock className="h-5 w-5 shrink-0 text-slate-400" />
            <span>
              আর্থিক তথ্য ও ক্যাশ লেজার শুধুমাত্র অনুমোদিত অর্থ কমিটি ও সুপার অ্যাডমিনের জন্য সংরক্ষিত।
            </span>
          </section>
        )}

        {/* Unified 500-Ticket Inventory & Operational Breakdowns (Only if DASHBOARD_OPS permitted) */}
        {canOps && (
          <>
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-[#1E3A8A]">
                <Ticket className="h-5 w-5 text-[#B91C1C]" />
                <span>একীভূত টিকিট ইনভেন্টরি (SSDUP-0001 – SSDUP-0500)</span>
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                  <p className="text-xs font-bold text-[#286B50]">
                    মোট একীভূত কোটা (সব চ্যানেল)
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    বরাদ্দ/সংরক্ষিত: {toBengaliDigits(summary.serial_pools.online_booth.used)} • বাকি:{" "}
                    {toBengaliDigits(summary.serial_pools.online_booth.available)} • বাতিল:{" "}
                    {toBengaliDigits(summary.serial_pools.online_booth.voided)}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5">
                  <p className="text-xs font-bold text-[#D97706]">
                    ইভেন্ট-ডে ওয়াক-ইন সেল
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    বিক্রিত: {toBengaliDigits(summary.serial_pools.walk_in.used)} (একই ৫০০ পুল থেকে)
                  </p>
                </div>
                <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-3.5">
                  <p className="text-xs font-bold text-[#1E3A8A]">
                    প্রি-প্রিন্টেড অফলাইন স্টিকার
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    ডিজিটাইজড: {toBengaliDigits(summary.serial_pools.paper_book.used)} (একই ৫০০ পুল থেকে)
                  </p>
                </div>
              </div>
            </section>

            <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#1E3A8A]">
                  <Users className="h-4 w-4 text-[#D97706]" />
                  <span>বয়সভিত্তিক সংখ্যা</span>
                </h3>
                <ul className="mt-3 space-y-2 text-sm">
                  {summary.age_breakdown.map((row) => (
                    <li
                      key={row.code}
                      className="flex items-center justify-between border-b border-slate-100 pb-1.5 last:border-b-0"
                    >
                      <span>{row.label_bn}</span>
                      <span className="font-bold text-[#1E3A8A]">
                        {toBengaliDigits(row.count)} জন
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#1E3A8A]">
                  <ClipboardList className="h-4 w-4 text-[#B91C1C]" />
                  <span>চ্যানেলভিত্তিক পরিবার</span>
                </h3>
                <ul className="mt-3 space-y-2 text-sm">
                  {Object.entries(summary.channel_breakdown).map(([ch, count]) => (
                    <li
                      key={ch}
                      className="flex items-center justify-between border-b border-slate-100 pb-1.5 last:border-b-0"
                    >
                      <span>{channelLabels[ch] || ch}</span>
                      <span className="font-bold text-[#1E3A8A]">
                        {toBengaliDigits(count)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#1E3A8A]">
                  <BookOpen className="h-4 w-4 text-[#D97706]" />
                  <span>টি-শার্ট সাইজ</span>
                </h3>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                  {(["S", "M", "L", "XL", "XXL", "NONE"] as const).map((sz) => (
                    <div
                      key={sz}
                      className="rounded-xl border border-slate-200 bg-[#FFFDF7] p-2"
                    >
                      <p className="font-bold text-slate-700">
                        {sz === "NONE" ? "প্রযোজ্য নয়" : sz}
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-[#1E3A8A]">
                        {toBengaliDigits(summary.tshirt_breakdown[sz] || 0)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </AdminShell>
  );
}
