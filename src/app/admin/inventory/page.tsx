import { redirect } from "next/navigation";
import { AdminAccessDenied, AdminShell } from "@/components/admin/AdminShell";
import {
  type InventoryGridOverview,
  TicketInventoryGrid,
} from "@/components/admin/TicketInventoryGrid";
import { getOrganizerLogoSrc } from "@/lib/assets";
import {
  canCancelTicket,
  canReactivateTicket,
  hasAnyPermission,
  hasFinancialAccess,
  isSuperAdmin,
} from "@/lib/auth/rbac";
import { getAdminSession } from "@/lib/auth/session";
import { getTicketInventoryOverview } from "@/lib/services/ticket-service";

export const dynamic = "force-dynamic";

export default async function AdminInventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ ticket?: string }>;
}) {
  const user = await getAdminSession();
  if (!user) {
    redirect("/admin/login");
  }

  const logoSrc = getOrganizerLogoSrc();
  const allowed =
    isSuperAdmin(user) ||
    hasAnyPermission(user, [
      "TICKET_INVENTORY_VIEW",
      "PAPERBOOK_SCAN_SELL",
      "TICKET_SEARCH",
      "TICKET_PRINT",
      "PAPER_BOOK",
    ]);

  if (!allowed) {
    return (
      <AdminShell logoSrc={logoSrc} user={user} activeTab="inventory">
        <AdminAccessDenied />
      </AdminShell>
    );
  }

  const sp = await searchParams;
  const canFinance = hasFinancialAccess(user);
  const overview = (await getTicketInventoryOverview(
    canFinance
  )) as InventoryGridOverview;

  const canScanSell =
    isSuperAdmin(user) ||
    hasAnyPermission(user, [
      "PAPERBOOK_SCAN_SELL",
      "PAPER_BOOK",
      "ASSISTED_REGISTRATION",
    ]);

  return (
    <AdminShell logoSrc={logoSrc} user={user} activeTab="inventory">
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-[#1E3A8A] sm:text-2xl">
            ৫০০ টিকিট লাইভ ভিজ্যুয়াল ইনভেন্টরি (001–500)
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            অনলাইন, কমিটি বুথ ও পেপারবুক সকল চ্যানেলের একক কেন্দ্রীয় সোর্স-অব-ট্রুথ গ্রিড এবং দ্রুত QR Scan &amp; Sell
          </p>
        </div>

        <TicketInventoryGrid
          initialData={overview}
          canScanSell={canScanSell}
          canViewFinance={canFinance}
          isSuperAdmin={isSuperAdmin(user)}
          canReactivate={canReactivateTicket(user)}
          canCancel={canCancelTicket(user)}
          initialSelectedTicketCode={sp?.ticket || ""}
        />
      </div>
    </AdminShell>
  );
}
