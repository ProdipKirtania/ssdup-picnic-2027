import { redirect } from "next/navigation";
import { AdminAccessDenied, AdminShell } from "@/components/admin/AdminShell";
import { NotificationsHistoryClient } from "@/components/admin/NotificationsHistoryClient";
import { getOrganizerLogoSrc } from "@/lib/assets";
import { hasAnyPermission, isSuperAdmin } from "@/lib/auth/rbac";
import { getAdminSession } from "@/lib/auth/session";
import { listAdminNotifications } from "@/lib/services/notification-service";

export const dynamic = "force-dynamic";

export default async function AdminNotificationsPage() {
  const user = await getAdminSession();
  if (!user) {
    redirect("/admin/login");
  }

  const logoSrc = getOrganizerLogoSrc();
  const allowed =
    isSuperAdmin(user) ||
    hasAnyPermission(user, ["NOTIFICATIONS_FINANCE", "NOTIFICATIONS_OPS"]);

  if (!allowed) {
    return (
      <AdminShell logoSrc={logoSrc} user={user} activeTab="notifications">
        <AdminAccessDenied />
      </AdminShell>
    );
  }

  const initial = await listAdminNotifications(user, 100);

  return (
    <AdminShell logoSrc={logoSrc} user={user} activeTab="notifications">
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-[#1E3A8A] sm:text-2xl">
            নোটিফিকেশন ইতিহাস
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            অনলাইন বুকিং, পেপারবুক বিক্রয়, পেমেন্ট যাচাই ও মেয়াদোত্তীর্ণ টিকিট সংক্রান্ত রিয়েল-টাইম ইতিহাস
          </p>
        </div>

        <NotificationsHistoryClient initial={initial} />
      </div>
    </AdminShell>
  );
}
