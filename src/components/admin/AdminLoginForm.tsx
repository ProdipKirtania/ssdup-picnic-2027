"use client";

import { useState } from "react";
import { Loader2, Lock, UserCheck } from "lucide-react";

export function AdminLoginForm() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      window.location.assign("/admin");
    } catch {
      setError("নেটওয়ার্ক ত্রুটির কারণে লগইন করা যায়নি।");
    } finally {
      setLoading(false);
    }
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
            className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white pl-11 pr-3.5 text-base text-slate-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="admin-password"
          className="mb-1.5 block text-sm font-bold text-slate-800"
        >
          পাসওয়ার্ড
        </label>
        <div className="relative">
          <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-slate-400" />
          <input
            id="admin-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white pl-11 pr-3.5 text-base text-slate-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
          />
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
        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#1E3A8A] px-5 text-base font-bold text-white shadow-sm hover:bg-[#172554] disabled:opacity-60"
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
