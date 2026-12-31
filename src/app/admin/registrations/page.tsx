import { redirect } from "next/navigation";
import { AdminAccessDenied, AdminShell } from "@/components/admin/AdminShell";
import { RegistrationsManager } from "@/components/admin/RegistrationsManager";
import { getOrganizerLogoSrc } from "@/lib/assets";
import {
  canCancelTicket,
  hasFinancialAccess,
  hasPermission,
  isSuperAdmin,
} from "@/lib/auth/rbac";
import { getAdminSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AdminRegistrationsPage() {
  const user = await getAdminSession();
  if (!user) {
    redirect("/admin/login");
  }

  const logoSrc = getOrganizerLogoSrc();
  const canView =
    isSuperAdmin(user) ||
    hasPermission(user, "REGISTRATION") ||
    hasPermission(user, "ASSISTED_REGISTRATION") ||
    hasPermission(user, "TICKET_SEARCH") ||
    hasPermission(user, "REPORTS");

  if (!canView) {
    return (
      <AdminShell logoSrc={logoSrc} user={user} activeTab="registrations">
        <AdminAccessDenied message="নিবন্ধন তালিকা দেখার জন্য আপনার পর্যাপ্ত অনুমতি নেই।" />
      </AdminShell>
    );
  }

  return (
    <AdminShell logoSrc={logoSrc} user={user} activeTab="registrations">
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-[#1E3A8A] sm:text-2xl">
            নিবন্ধন ব্যবস্থাপনা
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            সকল চ্যানেলের নিবন্ধন অনুসন্ধান, স্ট্যাটাস ও পেমেন্ট পরিচালনা
          </p>
        </div>

        <RegistrationsManager
          canEditRegistration={hasPermission(user, "REGISTRATION")}
          canCancelTicket={canCancelTicket(user)}
          canVoidRegistration={isSuperAdmin(user)}
          canEnterPayment={hasPermission(user, "PAYMENT_ENTRY")}
          canSeeFinance={hasFinancialAccess(user)}
        />
      </div>
    </AdminShell>
  );
}
