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
  const allowed = hasPermission(user, "PAPER_BOOK");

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
          <h1 className="text-xl font-bold text-[#286B50] sm:text-2xl">
            পেপার বুক ও প্রি-প্রিন্টেড টিকিট (SSDUP-0001–0500)
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            ইউনিফাইড ৫০০-টিকিট ইনভেন্টরি (QR স্টিকারসহ) ব্যবস্থাপনা, বিক্রিত টিকিট অনলাইন এন্ট্রি এবং অডিট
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
