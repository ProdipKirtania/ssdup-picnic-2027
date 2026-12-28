import { redirect } from "next/navigation";
import { AdminAccessDenied, AdminShell } from "@/components/admin/AdminShell";
import { CommitteeManager } from "@/components/admin/CommitteeManager";
import { getOrganizerLogoSrc } from "@/lib/assets";
import { hasPermission } from "@/lib/auth/rbac";
import { getAdminSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AdminCommitteePage() {
  const user = await getAdminSession();
  if (!user) {
    redirect("/admin/login");
  }

  const logoSrc = getOrganizerLogoSrc();
  const allowed =
    hasPermission(user, "COMMITTEE_MANAGE") ||
    hasPermission(user, "COMMUNICATION") ||
    hasPermission(user, "SYSTEM_SETTINGS");

  if (!allowed) {
    return (
      <AdminShell logoSrc={logoSrc} user={user} activeTab="committee">
        <AdminAccessDenied message="কমিটি, বিভাগ এবং সদস্যদের ছবি পরিচালনার জন্য আপনার পর্যাপ্ত অনুমতি নেই।" />
      </AdminShell>
    );
  }

  return (
    <AdminShell logoSrc={logoSrc} user={user} activeTab="committee">
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-[#286B50] sm:text-2xl">
            কমিটি, বিভাগ ও প্রোফাইল ছবি ব্যবস্থাপনা
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            ল্যান্ডিং পেজের আয়োজক কমিটির স্তর, সদস্যদের প্রোফাইল ছবি, পদবি এবং ১০টি বিভাগের দায়িত্ব এখান থেকে নিয়ন্ত্রণ করুন
          </p>
        </div>

        <CommitteeManager />
      </div>
    </AdminShell>
  );
}
