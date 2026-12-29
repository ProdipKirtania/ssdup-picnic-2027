import { redirect } from "next/navigation";
import { AdminAccessDenied, AdminShell } from "@/components/admin/AdminShell";
import { FinanceManager } from "@/components/admin/FinanceManager";
import { getOrganizerLogoSrc } from "@/lib/assets";
import {
  hasFinancialAccess,
  hasPermission,
  isSuperAdmin,
} from "@/lib/auth/rbac";
import { getAdminSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AdminFinancePage() {
  const user = await getAdminSession();
  if (!user) {
    redirect("/admin/login");
  }

  const logoSrc = getOrganizerLogoSrc();
  if (!hasFinancialAccess(user)) {
    return (
      <AdminShell logoSrc={logoSrc} user={user} activeTab="finance">
        <AdminAccessDenied message="স্বেচ্ছাসেবক বা অননুমোদিত অ্যাকাউন্ট থেকে আর্থিক হিসাব দেখা সম্ভব নয়।" />
      </AdminShell>
    );
  }

  return (
    <AdminShell logoSrc={logoSrc} user={user} activeTab="finance">
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-[#1E3A8A] sm:text-2xl">
            অর্থ, পেমেন্ট যাচাই ও হিসাব ব্যবস্থাপনা
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            বিকাশ/নগদ যাচাই, ক্যাশ লেজার, কোষাধ্যক্ষ হ্যান্ডওভার, অনুদান ও খরচ
          </p>
        </div>

        <FinanceManager
          logoSrc={logoSrc}
          currentUserId={user.id}
          canFinanceDashboard={hasPermission(user, "FINANCE_DASHBOARD")}
          canVerifyPayment={hasPermission(user, "PAYMENT_VERIFY")}
          canEnterPayment={hasPermission(user, "PAYMENT_ENTRY")}
          canCashHandover={
            hasPermission(user, "CASH_HANDOVER") ||
            hasPermission(user, "PAYMENT_ENTRY")
          }
          canExpenses={hasPermission(user, "FINANCE_EXPENSES")}
          canDonations={hasPermission(user, "FINANCE_DONATIONS")}
          canFinanceSettings={hasPermission(user, "FINANCE_SETTINGS")}
          isSuperAdmin={isSuperAdmin(user)}
        />
      </div>
    </AdminShell>
  );
}
