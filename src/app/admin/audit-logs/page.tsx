import { redirect } from "next/navigation";
import { History } from "lucide-react";
import { AdminAccessDenied, AdminShell } from "@/components/admin/AdminShell";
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

  const logs = await listAuditLogs(150);

  return (
    <AdminShell logoSrc={logoSrc} user={user} activeTab="audit">
      <div className="space-y-4">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-[#1E3A8A] sm:text-2xl">
            <History className="h-5 w-5 text-[#D97706]" />
            <span>অপরিবর্তনীয় অডিট লগ (Audit Logs)</span>
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            সিস্টেমের সকল নিবন্ধন, পেমেন্ট যাচাই, হ্যান্ডওভার, ভয়েড ও হিসাবের সম্পূর্ণ ইতিহাস
          </p>
        </div>

        <div className="space-y-2">
          {logs.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
              এখনো কোনো অডিট লগ তৈরি হয়নি।
            </div>
          ) : (
            logs.map((log) => (
              <div
                key={log.id}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 text-xs shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[#1E3A8A]">
                    {log.action}
                  </span>
                  <span className="text-slate-500">
                    {new Date(log.created_at).toLocaleString("bn-BD")}
                  </span>
                </div>
                <p className="mt-1 text-slate-700">
                  <strong>কার্যকরী:</strong> {log.actor_name || log.actor_type} (
                  {log.actor_type}) • <strong>মডিউল:</strong> {log.entity_type}
                </p>
                <pre className="mt-1.5 overflow-x-auto rounded-lg bg-slate-50 p-2 font-mono text-[11px] text-slate-700">
                  {JSON.stringify(log.details)}
                </pre>
              </div>
            ))
          )}
        </div>
      </div>
    </AdminShell>
  );
}
