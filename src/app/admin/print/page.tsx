import { redirect } from "next/navigation";
import { AdminAccessDenied, AdminShell } from "@/components/admin/AdminShell";
import { PrintCenterManager } from "@/components/admin/PrintCenterManager";
import { getOrganizerLogoSrc } from "@/lib/assets";
import { hasPermission, isSuperAdmin } from "@/lib/auth/rbac";
import { getAdminSession } from "@/lib/auth/session";
import { getPublicEventSummary } from "@/lib/services/picnic-service";

export const dynamic = "force-dynamic";

export default async function AdminPrintPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const user = await getAdminSession();
  if (!user) {
    redirect("/admin/login");
  }

  const sp = await searchParams;
  const initialMode =
    sp?.mode === "qr-stickers"
      ? "qr-stickers"
      : sp?.mode === "history"
        ? "history"
        : sp?.mode === "qr-verify"
          ? "qr-verify"
          : "bulk";

  const logoSrc = getOrganizerLogoSrc();
  const allowed =
    hasPermission(user, "TICKET_PRINT") ||
    hasPermission(user, "TICKET_SEARCH") ||
    hasPermission(user, "PAPER_BOOK");

  if (!allowed) {
    return (
      <AdminShell logoSrc={logoSrc} user={user} activeTab="print">
        <AdminAccessDenied />
      </AdminShell>
    );
  }

  const summary = await getPublicEventSummary();
  const { event, settings } = summary;
  const helplinePhone = settings.helpline_contacts[0]?.phone || "";

  return (
    <AdminShell logoSrc={logoSrc} user={user} activeTab="print">
      <div className="space-y-4">
        <div className="print:hidden">
          <h1 className="text-xl font-bold text-[#1E3A8A] sm:text-2xl">
            টিকিট, QR স্টিকার ও A4 প্রিন্ট ইঞ্জিন
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            আলাদা A4 QR স্টিকার শিট (SSDUP-0001–0500), প্রতি A4 পেজে ৩টি পূর্ণাঙ্গ টিকিট ও রিপ্রিন্ট ইতিহাস
          </p>
        </div>

        <PrintCenterManager
          logoSrc={logoSrc}
          eventTitle={event.title_bn}
          organizerName={event.organizer_bn}
          eventDate={event.event_date_bn}
          venue={event.venue_bn}
          helplinePhone={helplinePhone}
          canPrint={hasPermission(user, "TICKET_PRINT")}
          isSuperAdmin={isSuperAdmin(user)}
          initialTab={initialMode}
        />
      </div>
    </AdminShell>
  );
}
