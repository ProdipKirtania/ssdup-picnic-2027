import { redirect } from "next/navigation";
import { AdminAccessDenied, AdminShell } from "@/components/admin/AdminShell";
import { AssistedRegistrationForm } from "@/components/admin/AssistedRegistrationForm";
import { getOrganizerLogoSrc } from "@/lib/assets";
import { hasPermission } from "@/lib/auth/rbac";
import { getAdminSession } from "@/lib/auth/session";
import { getActiveBuildings } from "@/lib/services/building-service";
import { getPublicEventSummary } from "@/lib/services/picnic-service";

export const dynamic = "force-dynamic";

export default async function AssistedRegistrationPage({
  searchParams,
}: {
  searchParams: Promise<{ channel?: string }>;
}) {
  const user = await getAdminSession();
  if (!user) {
    redirect("/admin/login");
  }

  const logoSrc = getOrganizerLogoSrc();
  if (
    !hasPermission(user, "ASSISTED_REGISTRATION") &&
    !hasPermission(user, "REGISTRATION")
  ) {
    return (
      <AdminShell logoSrc={logoSrc} user={user} activeTab="assisted">
        <AdminAccessDenied />
      </AdminShell>
    );
  }

  const params = await searchParams;
  const [summary, buildings] = await Promise.all([
    getPublicEventSummary(),
    getActiveBuildings(),
  ]);
  const initialChannel =
    params.channel === "OFFLINE_BOOK" || params.channel === "WALK_IN"
      ? params.channel
      : "BOOTH_DIGITAL";

  return (
    <AdminShell logoSrc={logoSrc} user={user} activeTab="assisted">
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-[#1E3A8A] sm:text-2xl">
            কমিটি বুথ ও ওয়াক-ইন নিবন্ধন
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            ডিজিটাল বুথ (০০১–৪০০), ওয়াক-ইন (৪০১–৫০০) অথবা পেপার বুক (৫০১–১০০০) এন্ট্রি
          </p>
        </div>

        <AssistedRegistrationForm
          feeTiers={summary.fee_structures}
          buildings={buildings}
          canPaperBook={hasPermission(user, "PAPER_BOOK")}
          canEnterPayment={hasPermission(user, "PAYMENT_ENTRY")}
          initialChannel={initialChannel}
        />
      </div>
    </AdminShell>
  );
}
