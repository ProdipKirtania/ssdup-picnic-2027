import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { OrganizerLogo } from "@/components/OrganizerLogo";
import { AdminLoginForm } from "@/components/admin/AdminLoginForm";
import { getOrganizerLogoSrc } from "@/lib/assets";
import { getAdminSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  const existing = await getAdminSession();
  if (existing) {
    redirect("/admin");
  }

  const logoSrc = getOrganizerLogoSrc();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FFFDF7] px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col items-center text-center">
          <OrganizerLogo src={logoSrc} size={64} />
          <h1 className="mt-3 text-xl font-bold text-[#1E3A8A]">
            কমিটি ও অ্যাডমিন লগইন
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            সার্বজনীন আনন্দ ভ্রমণ ২০২৭ — পরিচালনা ও হিসাব প্যানেল
          </p>
        </div>

        <div className="mt-6">
          <AdminLoginForm />
        </div>

        <div className="mt-5 border-t border-slate-100 pt-4 text-center">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[#1E3A8A] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>মূল পাতায় ফিরে যান</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
