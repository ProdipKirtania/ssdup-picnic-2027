import { redirect } from "next/navigation";
import { AdminAccessDenied, AdminShell } from "@/components/admin/AdminShell";
import { RaffleManager } from "@/components/admin/RaffleManager";
import { getOrganizerLogoSrc } from "@/lib/assets";
import { hasPermission, isSuperAdmin } from "@/lib/auth/rbac";
import { getAdminSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AdminRafflePage() {
  const user = await getAdminSession();
  if (!user) {
    redirect("/admin/login");
  }

  const logoSrc = getOrganizerLogoSrc();
  const allowed =
    isSuperAdmin(user) ||
    hasPermission(user, "REGISTRATION") ||
    hasPermission(user, "REPORTS") ||
    hasPermission(user, "COMMUNICATION");

  if (!allowed) {
    return (
      <AdminShell logoSrc={logoSrc} user={user} activeTab="raffle">
        <AdminAccessDenied message="র‍্যাফল ড্র পরিচালনা করার জন্য আপনার পর্যাপ্ত অনুমতি নেই।" />
      </AdminShell>
    );
  }

  return (
    <AdminShell logoSrc={logoSrc} user={user} activeTab="raffle">
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-[#1E3A8A] sm:text-2xl">
            র‍্যাফল ড্র ও পুরস্কার ইঞ্জিন
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            SHA-256 পুল লকিং, CSPRNG র‍্যান্ডম বিজয়ী নির্বাচন, স্টেজ ডিসপ্লে, পুনঃড্র ও WhatsApp ঘোষণা
          </p>
        </div>

        <RaffleManager isSuperAdmin={isSuperAdmin(user)} />
      </div>
    </AdminShell>
  );
}
