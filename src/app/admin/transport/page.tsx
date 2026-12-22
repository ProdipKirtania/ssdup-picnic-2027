import { redirect } from "next/navigation";
import { AdminAccessDenied, AdminShell } from "@/components/admin/AdminShell";
import { TransportManager } from "@/components/admin/TransportManager";
import { getOrganizerLogoSrc } from "@/lib/assets";
import { hasPermission } from "@/lib/auth/rbac";
import { getAdminSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AdminTransportPage() {
  const user = await getAdminSession();
  if (!user) {
    redirect("/admin/login");
  }

  const logoSrc = getOrganizerLogoSrc();
  const allowed =
    hasPermission(user, "TRANSPORT") || hasPermission(user, "REGISTRATION");

  if (!allowed) {
    return (
      <AdminShell logoSrc={logoSrc} user={user} activeTab="transport">
        <AdminAccessDenied message="বাস ও পরিবহন ব্যবস্থাপনা দেখার জন্য আপনার পর্যাপ্ত অনুমতি নেই।" />
      </AdminShell>
    );
  }

  return (
    <AdminShell logoSrc={logoSrc} user={user} activeTab="transport">
      <div className="space-y-4">
        <div className="print:hidden">
          <h1 className="text-xl font-bold text-[#286B50] sm:text-2xl">
            বাস ও পরিবহন ব্যবস্থাপনা
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            বাস নিবন্ধন, পরিবার-ভিত্তিক আসন বণ্টন, ধারণক্ষমতা যাচাই এবং যাত্রী ম্যানিফেস্ট প্রিন্ট ও এক্সপোর্ট
          </p>
        </div>

        <TransportManager />
      </div>
    </AdminShell>
  );
}
