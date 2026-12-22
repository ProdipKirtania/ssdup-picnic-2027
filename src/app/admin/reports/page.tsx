import { redirect } from "next/navigation";
import { AdminAccessDenied, AdminShell } from "@/components/admin/AdminShell";
import { ReportsCenter } from "@/components/admin/ReportsCenter";
import { getOrganizerLogoSrc } from "@/lib/assets";
import {
  hasFinancialAccess,
  hasPermission,
  isSuperAdmin,
} from "@/lib/auth/rbac";
import { getAdminSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AdminReportsPage() {
  const user = await getAdminSession();
  if (!user) {
    redirect("/admin/login");
  }

  const logoSrc = getOrganizerLogoSrc();
  const allowed =
    isSuperAdmin(user) ||
    hasPermission(user, "REPORTS") ||
    hasPermission(user, "REGISTRATION") ||
    hasFinancialAccess(user);

  if (!allowed) {
    return (
      <AdminShell logoSrc={logoSrc} user={user} activeTab="reports">
        <AdminAccessDenied message="রিপোর্ট ও এনালিটিক্স দেখার জন্য আপনার পর্যাপ্ত অনুমতি নেই।" />
      </AdminShell>
    );
  }

  return (
    <AdminShell logoSrc={logoSrc} user={user} activeTab="reports">
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-[#286B50] sm:text-2xl">
            রিপোর্ট ও এনালিটিক্স কেন্দ্র
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            নিবন্ধন, বয়স, খাবার, টি-শার্ট, বাস ম্যানিফেস্ট, উপস্থিতি ও আর্থিক রিপোর্ট এবং Excel/CSV এক্সপোর্ট
          </p>
        </div>

        <ReportsCenter canSeeFinance={hasFinancialAccess(user)} />
      </div>
    </AdminShell>
  );
}
