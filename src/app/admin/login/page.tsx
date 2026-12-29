import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { OrganizerLogo } from "@/components/OrganizerLogo";
import { AdminLoginForm } from "@/components/admin/AdminLoginForm";
import { getOrganizerLogoSrc } from "@/lib/assets";
import { resolveRoleHomePath } from "@/lib/auth/navigation";
import { getAdminSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  const existing = await getAdminSession();
  if (existing) {
    redirect(resolveRoleHomePath(existing));
  }

  const logoSrc = getOrganizerLogoSrc();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FFF8E9] px-4 py-8 text-[#26352D]">
      <div className="w-full max-w-md rounded-3xl border border-[#286B50]/20 bg-white p-6 shadow-md sm:p-7">
        <div className="flex flex-col items-center text-center">
          <Link
            href="/"
            title="মূল ল্যান্ডিং পেজে ফিরে যান"
            aria-label="মূল ল্যান্ডিং পেজে ফিরে যান"
            className="inline-flex rounded-full transition-transform hover:scale-105"
          >
            <OrganizerLogo src={logoSrc} size={64} />
          </Link>
          <h1 className="mt-3 text-xl font-bold text-[#286B50]">
            ইউজার ও পরিচালনা লগইন
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            সার্বজনীন আনন্দ ভ্রমণ ২০২৭ — রোল-ভিত্তিক নিরাপদ প্রবেশ
          </p>
        </div>

        <div className="mt-6">
          <AdminLoginForm />
        </div>

        <div className="mt-5 border-t border-slate-100 pt-4 text-center">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[#286B50] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>মূল পাতায় ফিরে যান</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
