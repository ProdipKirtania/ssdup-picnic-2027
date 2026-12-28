import { redirect } from "next/navigation";
import { AdminAccessDenied, AdminShell } from "@/components/admin/AdminShell";
import { FoodActivitiesManager } from "@/components/admin/FoodActivitiesManager";
import { getOrganizerLogoSrc } from "@/lib/assets";
import { hasPermission } from "@/lib/auth/rbac";
import { getAdminSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AdminFoodActivitiesPage() {
  const user = await getAdminSession();
  if (!user) {
    redirect("/admin/login");
  }

  const logoSrc = getOrganizerLogoSrc();
  const allowed =
    hasPermission(user, "FOOD_ACTIVITIES_MANAGE") ||
    hasPermission(user, "COMMUNICATION") ||
    hasPermission(user, "SYSTEM_SETTINGS");

  if (!allowed) {
    return (
      <AdminShell logoSrc={logoSrc} user={user} activeTab="food-activities">
        <AdminAccessDenied message="খাবারের মেনু, খেলাধুলা, বিশেষ আয়োজন ও সময়সূচি পরিচালনার জন্য আপনার পর্যাপ্ত অনুমতি নেই।" />
      </AdminShell>
    );
  }

  return (
    <AdminShell logoSrc={logoSrc} user={user} activeTab="food-activities">
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-[#286B50] sm:text-2xl">
            খাবার, খেলাধুলা, বিনোদন ও সময়সূচি ব্যবস্থাপনা
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            খসড়া সংরক্ষণ (Draft), প্রিভিউ (Preview) ও প্রকাশনা (Publish) ধাপের মাধ্যমে ল্যান্ডিং পেজের মেনু, খেলা, বিশেষ আয়োজন ও অনুষ্ঠান সূচি নিয়ন্ত্রণ করুন
          </p>
        </div>

        <FoodActivitiesManager />
      </div>
    </AdminShell>
  );
}
