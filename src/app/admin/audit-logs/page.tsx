import { redirect } from "next/navigation";
import { History } from "lucide-react";
import { AdminAccessDenied, AdminShell } from "@/components/admin/AdminShell";
import { AuditLogsViewer } from "@/components/admin/AuditLogsViewer";
import { getOrganizerLogoSrc } from "@/lib/assets";
import { hasPermission } from "@/lib/auth/rbac";
import { getAdminSession } from "@/lib/auth/session";
import { listAuditLogs } from "@/lib/services/admin-service";

export const dynamic = "force-dynamic";

export default async function AdminAuditLogsPage() {
  const user = await getAdminSession();
  if (!user) {
    redirect("/admin/login");
  }

  const logoSrc = getOrganizerLogoSrc();
  if (!hasPermission(user, "AUDIT_LOGS")) {
    return (
      <AdminShell logoSrc={logoSrc} user={user} activeTab="audit">
        <AdminAccessDenied message="অডিট লগ দেখার অনুমতি আপনার অ্যাকাউন্টে নেই।" />
      </AdminShell>
    );
  }

  const logs = await listAuditLogs(300);

  return (
    <AdminShell logoSrc={logoSrc} user={user} activeTab="audit">
      <div className="space-y-4">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-[#1E3A8A] sm:text-2xl">
            <History className="h-5 w-5 text-[#D97706]" />
            <span>অপরিবর্তনীয় অডিট লগ (Audit Logs)</span>
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            সিস্টেমের সকল নিবন্ধন, পেমেন্ট যাচাই, হ্যান্ডওভার, ভয়েড, রোল পরিবর্তন ও হিসাবের সম্পূর্ণ ইতিহাস
          </p>
        </div>

        <AuditLogsViewer initialLogs={logs} />
      </div>
    </AdminShell>
  );
}
