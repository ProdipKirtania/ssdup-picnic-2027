import { redirect } from "next/navigation";
import { AdminAccessDenied, AdminShell } from "@/components/admin/AdminShell";
import { LandingContentManager } from "@/components/admin/LandingContentManager";
import { getOrganizerLogoSrc } from "@/lib/assets";
import { hasPermission } from "@/lib/auth/rbac";
import { getAdminSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AdminContentPage() {
  const user = await getAdminSession();
  if (!user) {
    redirect("/admin/login");
  }

  const logoSrc = getOrganizerLogoSrc();
  if (!hasPermission(user, "SYSTEM_SETTINGS")) {
    return (
      <AdminShell logoSrc={logoSrc} user={user} activeTab="content">
        <AdminAccessDenied message="শুধুমাত্র সুপার অ্যাডমিন ল্যান্ডিং পেজের হিরো কভার ও গ্যালারি ছবি পরিবর্তন করতে পারবেন।" />
      </AdminShell>
    );
  }

  return (
    <AdminShell logoSrc={logoSrc} user={user} activeTab="content">
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-[#1E3A8A] sm:text-2xl">
            ল্যান্ডিং পেজ ছবি ও গ্যালারি ব্যবস্থাপনা
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            সুপার অ্যাডমিন প্যানেল থেকে হিরো কভার এবং পূর্ববর্তী পিকনিকের ছবি ও ক্যাপশন যোগ করুন
          </p>
        </div>

        <LandingContentManager />
      </div>
    </AdminShell>
  );
}
