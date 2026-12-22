import { redirect } from "next/navigation";
import { AdminAccessDenied, AdminShell } from "@/components/admin/AdminShell";
import { PaperBookManager } from "@/components/admin/PaperBookManager";
import { getOrganizerLogoSrc } from "@/lib/assets";
import { hasPermission, isSuperAdmin } from "@/lib/auth/rbac";
import { getAdminSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function PaperBookPage() {
  const user = await getAdminSession();
  if (!user) {
    redirect("/admin/login");
  }

  const logoSrc = getOrganizerLogoSrc();
  const allowed =
    hasPermission(user, "PAPER_BOOK") || hasPermission(user, "REGISTRATION");

  if (!allowed) {
    return (
      <AdminShell logoSrc={logoSrc} user={user} activeTab="paper-book">
        <AdminAccessDenied />
      </AdminShell>
    );
  }

  return (
    <AdminShell logoSrc={logoSrc} user={user} activeTab="paper-book">
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-[#1E3A8A] sm:text-2xl">
            পেপার বুক ব্যবস্থাপনা (৫০১–১০০০)
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            মুদ্রিত টিকিট বই বরাদ্দ, বিক্রিত টিকিট ডিজিটাইজেশন এবং অবিক্রিত/ভয়েড হিসাব (QR কোড ব্যতীত)
          </p>
        </div>

        <PaperBookManager
          canManageBooks={hasPermission(user, "PAPER_BOOK")}
          canVoidSerial={isSuperAdmin(user)}
        />
      </div>
    </AdminShell>
  );
}
