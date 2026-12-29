"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  UserCheck,
} from "lucide-react";

export function AdminLoginForm() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Forgot password sub-view
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetIdentifier, setResetIdentifier] = useState("");
  const [resetNote, setResetNote] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/v1/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "লগইন ব্যর্থ হয়েছে।");
        return;
      }
      const nextPath =
        typeof data?.redirect_to === "string" && data.redirect_to.startsWith("/admin")
          ? data.redirect_to
          : "/admin";
      window.location.assign(nextPath);
    } catch {
      setError("নেটওয়ার্ক ত্রুটির কারণে লগইন করা যায়নি।");
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotSubmit(e: React.FormEvent) {
    e.preventDefault();
    setResetError(null);
    setResetSuccess(null);
    setResetBusy(true);
    try {
      const res = await fetch("/api/v1/admin/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: resetIdentifier,
          note: resetNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResetError(data?.message_bn || "অনুরোধ পাঠানো যায়নি।");
        return;
      }
      setResetSuccess(
        data?.message_bn || "পাসওয়ার্ড রিসেট অনুরোধ গৃহীত হয়েছে।"
      );
      setResetIdentifier("");
      setResetNote("");
    } catch {
      setResetError("নেটওয়ার্ক ত্রুটির কারণে অনুরোধ পাঠানো যায়নি।");
    } finally {
      setResetBusy(false);
    }
  }

  if (forgotOpen) {
    return (
      <form onSubmit={handleForgotSubmit} className="space-y-4">
        <div className="rounded-xl border border-[#286B50]/20 bg-[#DFF0E3]/55 p-3 text-xs leading-relaxed text-[#1B3A2B]">
          আপনার নিবন্ধিত মোবাইল নম্বর অথবা ইমেইল জমা দিন। সুপার অ্যাডমিন আপনার পরিচয় যাচাই করে নতুন অস্থায়ী পাসওয়ার্ড সেট করে দেবেন।
        </div>

        <div>
          <label
            htmlFor="reset-identifier"
            className="mb-1.5 block text-sm font-bold text-slate-800"
          >
            নিবন্ধিত মোবাইল নম্বর অথবা ইমেইল
          </label>
          <input
            id="reset-identifier"
            type="text"
            required
            value={resetIdentifier}
            onChange={(e) => setResetIdentifier(e.target.value)}
            placeholder="017XXXXXXXX অথবা name@example.com"
            className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900 focus:border-[#286B50] focus:outline-none focus:ring-2 focus:ring-[#286B50]/20"
          />
        </div>

        <div>
          <label
            htmlFor="reset-note"
            className="mb-1.5 block text-sm font-bold text-slate-800"
          >
            অতিরিক্ত তথ্য / নাম (ঐচ্ছিক)
          </label>
          <input
            id="reset-note"
            type="text"
            value={resetNote}
            onChange={(e) => setResetNote(e.target.value)}
            placeholder="আপনার পূর্ণ নাম বা দায়িত্ব"
            className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#286B50] focus:outline-none focus:ring-2 focus:ring-[#286B50]/20"
          />
        </div>

        {resetError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
          >
            {resetError}
          </div>
        )}

        {resetSuccess && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-900"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <span>{resetSuccess}</span>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <button
            type="submit"
            disabled={resetBusy}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#286B50] px-5 text-base font-bold text-white shadow-sm hover:bg-[#1E533E] disabled:opacity-60"
          >
            {resetBusy ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>পাঠানো হচ্ছে...</span>
              </>
            ) : (
              <>
                <KeyRound className="h-4 w-4 text-[#F5C65D]" />
                <span>রিসেট অনুরোধ পাঠান</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setForgotOpen(false);
              setResetError(null);
              setResetSuccess(null);
            }}
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            লগইনে ফিরে যান
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="admin-identifier"
          className="mb-1.5 block text-sm font-bold text-slate-800"
        >
          মোবাইল নম্বর অথবা ইমেইল (User ID)
        </label>
        <div className="relative">
          <UserCheck className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-slate-400" />
          <input
            id="admin-identifier"
            type="text"
            required
            autoComplete="username"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="017XXXXXXXX অথবা name@example.com"
            className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white pl-11 pr-3.5 text-base text-slate-900 focus:border-[#286B50] focus:outline-none focus:ring-2 focus:ring-[#286B50]/20"
          />
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label
            htmlFor="admin-password"
            className="block text-sm font-bold text-slate-800"
          >
            পাসওয়ার্ড
          </label>
          <button
            type="button"
            onClick={() => {
              setForgotOpen(true);
              setError(null);
            }}
            className="text-xs font-bold text-[#286B50] hover:underline"
          >
            পাসওয়ার্ড ভুলে গেছেন?
          </button>
        </div>
        <div className="relative">
          <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-slate-400" />
          <input
            id="admin-password"
            type={showPassword ? "text" : "password"}
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white pl-11 pr-12 text-base text-slate-900 focus:border-[#286B50] focus:outline-none focus:ring-2 focus:ring-[#286B50]/20"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "পাসওয়ার্ড লুকান" : "পাসওয়ার্ড দেখুন"}
            aria-pressed={showPassword}
            className="absolute right-1.5 top-1 flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#286B50] px-5 text-base font-bold text-white shadow-sm hover:bg-[#1E533E] disabled:opacity-60"
      >
        {loading ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>যাচাই করা হচ্ছে...</span>
          </>
        ) : (
          <span>লগইন করুন</span>
        )}
      </button>
    </form>
  );
}
