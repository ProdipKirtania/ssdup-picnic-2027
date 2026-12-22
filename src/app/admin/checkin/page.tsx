import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { OfflineCheckinClient } from "@/components/admin/OfflineCheckinClient";
import { getOrganizerLogoSrc } from "@/lib/assets";
import { getAdminSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AdminCheckinPage() {
  const user = await getAdminSession();
  if (!user) {
    redirect("/admin/login");
  }

  const logoSrc = getOrganizerLogoSrc();

  return (
    <AdminShell logoSrc={logoSrc} user={user} activeTab="checkin">
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-[#286B50] sm:text-2xl">
            ইভেন্ট-ডে চেক-ইন ও খাবার টোকেন (Offline PWA)
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            অফলাইন IndexedDB সাপোর্টসহ QR স্ক্যান, পেপার বুক সিরিয়াল যাচাই, বাস উপস্থিতি ও খাবার টোকেন বিতরণ
          </p>
        </div>

        <OfflineCheckinClient operatorName={user.name_bn} />
      </div>
    </AdminShell>
  );
}
