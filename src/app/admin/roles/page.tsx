import { redirect } from "next/navigation";
import { AdminAccessDenied, AdminShell } from "@/components/admin/AdminShell";
import { RbacManager } from "@/components/admin/RbacManager";
import { getOrganizerLogoSrc } from "@/lib/assets";
import { isSuperAdmin } from "@/lib/auth/rbac";
import { getAdminSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AdminRolesPage() {
  const user = await getAdminSession();
  if (!user) {
    redirect("/admin/login");
  }

  const logoSrc = getOrganizerLogoSrc();
  if (!isSuperAdmin(user)) {
    return (
      <AdminShell logoSrc={logoSrc} user={user} activeTab="roles">
        <AdminAccessDenied message="রোল ও পারমিশন ব্যবস্থাপনা শুধুমাত্র সুপার অ্যাডমিনের জন্য সংরক্ষিত।" />
      </AdminShell>
    );
  }

  return (
    <AdminShell logoSrc={logoSrc} user={user} activeTab="roles">
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-[#1E3A8A] sm:text-2xl">
            রোল ও পারমিশন ব্যবস্থাপনা (RBAC)
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            হিসাব (Hishab), টিকিট অ্যাসিস্ট্যান্ট, কমিটি ও স্বেচ্ছাসেবক ইউজার তৈরি, রোল অ্যাসাইন ও স্ক্রিন-ভিত্তিক অনুমতি নিয়ন্ত্রণ
          </p>
        </div>

        <RbacManager currentUserId={user.id} />
      </div>
    </AdminShell>
  );
}
