"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Download,
  Filter,
  Loader2,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { formatBdt, toBengaliDigits } from "@/lib/bengali";
import { downloadFinancialStatementPdf } from "@/lib/finance-pdf";
import type { FinanceAnalyticsData } from "@/types/admin";

interface FinancialDashboardTabProps {
  logoSrc?: string;
}

export function FinancialDashboardTab({ logoSrc }: FinancialDashboardTabProps) {
  const [preset, setPreset] = useState<"ALL" | "TODAY" | "7D" | "30D" | "CUSTOM">("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [method, setMethod] = useState("ALL");
  const [category, setCategory] = useState("ALL");

  const [analytics, setAnalytics] = useState<FinanceAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyPreset = (p: "ALL" | "TODAY" | "7D" | "30D" | "CUSTOM") => {
    setPreset(p);
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    if (p === "ALL") {
      setFrom("");
      setTo("");
    } else if (p === "TODAY") {
      setFrom(todayStr);
      setTo(todayStr);
    } else if (p === "7D") {
      const d = new Date(now.getTime() - 6 * 86400_000);
      setFrom(d.toISOString().slice(0, 10));
      setTo(todayStr);
    } else if (p === "30D") {
      const d = new Date(now.getTime() - 29 * 86400_000);
      setFrom(d.toISOString().slice(0, 10));
      setTo(todayStr);
    }
  };

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      if (method !== "ALL") params.set("method", method);
      if (category !== "ALL") params.set("category", category);

      const res = await fetch(
        `/api/v1/admin/finance/analytics?${params.toString()}`
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "এনালিটিক্স লোড করা যায়নি।");
        return;
      }
      setAnalytics(json.analytics as FinanceAnalyticsData);
    } catch {
      setError("নেটওয়ার্ক ত্রুটি হয়েছে।");
    } finally {
      setLoading(false);
    }
  }, [from, to, method, category]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  async function handleExportPdf() {
    if (!analytics) return;
    setDownloadingPdf(true);
    try {
      await downloadFinancialStatementPdf(analytics, logoSrc);
    } finally {
      setDownloadingPdf(false);
    }
  }

  if (loading && !analytics) {
    return (
      <div className="flex items-center justify-center py-10 text-sm text-slate-600">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1E3A8A]" />
        <span>ফাইন্যান্সিয়াল ড্যাশবোর্ড লোড হচ্ছে...</span>
      </div>
    );
  }

  const k = analytics?.kpis;
  const maxTrendVal = Math.max(
    1,
    ...(analytics?.daily_trend || []).flatMap((d) => [d.income, d.expense])
  );

  return (
    <div className="space-y-4">
      {/* Filter Bar & PDF Export */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-sm font-bold text-[#1E3A8A]">
            <Filter className="h-4 w-4" />
            <span>ফাইন্যান্সিয়াল ড্যাশবোর্ড ও ফিল্টার</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={downloadingPdf || !analytics}
              onClick={handleExportPdf}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 text-xs font-bold text-white hover:bg-[#172554] disabled:opacity-50"
            >
              <Download className="h-4 w-4 text-amber-300" />
              <span>
                {downloadingPdf
                  ? "PDF তৈরি হচ্ছে..."
                  : "চূড়ান্ত আর্থিক বিবরণী (PDF)"}
              </span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={loadAnalytics}
              className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-slate-300 px-3 text-xs font-semibold text-slate-700"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              <span>রিফ্রেশ</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["ALL", "সর্বকালীন"],
              ["TODAY", "আজ"],
              ["7D", "গত ৭ দিন"],
              ["30D", "গত ৩০ দিন"],
              ["CUSTOM", "নির্দিষ্ট তারিখ"],
            ] as const
          ).map(([pKey, lbl]) => (
            <button
              key={pKey}
              type="button"
              onClick={() => applyPreset(pKey)}
              className={`min-h-[38px] rounded-xl border px-3 text-xs font-bold ${
                preset === pKey
                  ? "border-[#286B50] bg-[#286B50] text-white"
                  : "border-slate-300 bg-white text-slate-700"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
          <input
            type="date"
            aria-label="শুরুর তারিখ"
            value={from}
            onChange={(e) => {
              setPreset("CUSTOM");
              setFrom(e.target.value);
            }}
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs"
          />
          <input
            type="date"
            aria-label="শেষ তারিখ"
            value={to}
            onChange={(e) => {
              setPreset("CUSTOM");
              setTo(e.target.value);
            }}
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs"
          />
          <select
            aria-label="পেমেন্ট মাধ্যম"
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs"
          >
            <option value="ALL">সব মাধ্যম</option>
            <option value="CASH">নগদ (CASH)</option>
            <option value="BKASH">বিকাশ (bKash)</option>
            <option value="BKASH_PRA">বিকাশ (লিগ্যাসি PRA)</option>
            <option value="NAGAD">নগদ (Nagad)</option>
            <option value="BANK">ব্যাংক</option>
          </select>
          <select
            aria-label="খাত/ক্যাটাগরি"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs"
          >
            <option value="ALL">সব লেনদেন খাত</option>
            <option value="TICKET_SALE">টিকিট বিক্রয়</option>
            <option value="DONATION">অনুদান</option>
            <option value="SPONSORSHIP">স্পন্সরশিপ</option>
            <option value="OTHER">অন্যান্য আয়</option>
            <option value="EXPENSE">খরচ (Expense)</option>
          </select>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs font-semibold text-red-800"
        >
          {error}
        </div>
      )}

      {/* 14 Financial KPI Cards */}
      {k && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-3">
            <p className="text-[11px] font-semibold text-slate-600">প্রত্যাশিত / বুকড টিকিট আয়</p>
            <p className="mt-1 text-base font-bold text-slate-900">
              {formatBdt(k.total_ticket_expected)}
            </p>
            {typeof k.total_booked_amount === "number" && (
              <p className="text-[10px] text-slate-500">
                সর্বমোট বুকড: {formatBdt(k.total_booked_amount)}
              </p>
            )}
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50/45 p-3">
            <p className="text-[11px] font-semibold text-amber-900">বকেয়া প্রাপ্য (Receivable)</p>
            <p className="mt-1 text-base font-bold text-amber-800">
              {formatBdt(k.total_ticket_due)}
            </p>
            {typeof k.expired_booking_amount === "number" && k.expired_booking_amount > 0 && (
              <p className="text-[10px] text-slate-600">
                মেয়াদোত্তীর্ণ বন্ধ: {formatBdt(k.expired_booking_amount)}
              </p>
            )}
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3">
            <p className="text-[11px] font-semibold text-emerald-900">যাচাইকৃত টিকিট আয়</p>
            <p className="mt-1 text-base font-bold text-emerald-800">
              {formatBdt(k.total_ticket_collected)}
            </p>
          </div>
          <div className="rounded-2xl border border-pink-200 bg-pink-50/60 p-3">
            <p className="text-[11px] font-semibold text-pink-900">বিকাশ সংগ্রহ</p>
            <p className="mt-1 text-base font-bold text-pink-800">
              {formatBdt(k.bkash_collected)}
            </p>
          </div>
          <div className="rounded-2xl border border-orange-200 bg-orange-50/60 p-3">
            <p className="text-[11px] font-semibold text-orange-900">নগদ (Nagad) সংগ্রহ</p>
            <p className="mt-1 text-base font-bold text-orange-800">
              {formatBdt(k.nagad_collected)}
            </p>
          </div>
          <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-3">
            <p className="text-[11px] font-semibold text-blue-900">নগদ (Cash) সংগ্রহ</p>
            <p className="mt-1 text-base font-bold text-[#1E3A8A]">
              {formatBdt(k.cash_collected)}
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-white p-3">
            <p className="text-[11px] font-semibold text-slate-600">মোট অনুদান</p>
            <p className="mt-1 text-base font-bold text-emerald-700">
              {formatBdt(k.total_donations)}
            </p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3">
            <p className="text-[11px] font-semibold text-amber-900">
              স্পন্সরশিপ প্রাপ্ত
            </p>
            <p className="mt-1 text-base font-bold text-amber-800">
              {formatBdt(k.total_sponsorship_received)}
            </p>
            <p className="text-[10px] text-amber-700">
              প্রতিশ্রুত: {formatBdt(k.total_sponsorship_committed)}
            </p>
          </div>
          <div className="rounded-2xl border border-purple-200 bg-purple-50/60 p-3">
            <p className="text-[11px] font-semibold text-purple-900">অন্যান্য আয়</p>
            <p className="mt-1 text-base font-bold text-purple-800">
              {formatBdt(k.total_other_income)}
            </p>
          </div>
          <div className="rounded-2xl border border-red-200 bg-red-50/70 p-3">
            <p className="text-[11px] font-semibold text-red-900">অনুমোদিত খরচ</p>
            <p className="mt-1 text-base font-bold text-[#B91C1C]">
              {formatBdt(k.total_approved_expenses)}
            </p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-white p-3">
            <p className="text-[11px] font-semibold text-slate-600">
              অপেক্ষমাণ যাচাই / খরচ
            </p>
            <p className="mt-1 text-xs font-bold text-amber-900">
              পেমেন্ট ({toBengaliDigits(k.pending_payments_count)}):{" "}
              {formatBdt(k.pending_payments_amount)}
            </p>
            <p className="text-xs font-bold text-red-800">
              খরচ ({toBengaliDigits(k.total_pending_expenses_count)}):{" "}
              {formatBdt(k.total_pending_expenses_amount)}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-3">
            <p className="text-[11px] font-semibold text-slate-600">হাতে নগদ (Cash in Hand)</p>
            <p className="mt-1 text-base font-bold text-[#1E3A8A]">
              {formatBdt(k.cash_in_hand)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3">
            <p className="text-[11px] font-semibold text-slate-600">হ্যান্ডওভার অপেক্ষমাণ</p>
            <p className="mt-1 text-base font-bold text-amber-700">
              {formatBdt(k.cash_awaiting_handover)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3">
            <p className="text-[11px] font-semibold text-slate-600">MFS / ব্যাংক নিট স্থিতি</p>
            <p className="mt-1 text-base font-bold text-teal-800">
              {formatBdt(k.mfs_bank_balance)}
            </p>
          </div>
          <div className="col-span-2 rounded-2xl bg-[#1E3A8A] p-3 text-white">
            <p className="text-[11px] text-blue-100">
              মোট যাচাইকৃত আয় ({formatBdt(k.total_gross_income)}) − অনুমোদিত খরচ ({formatBdt(k.total_approved_expenses)})
            </p>
            <p className="mt-1 text-lg font-bold text-amber-300">
              নিট উদ্বৃত্ত: {k.net_surplus < 0 ? "-" : ""}
              {formatBdt(Math.abs(k.net_surplus))}
            </p>
          </div>
        </div>
      )}

      {/* Charts Grid */}
      {analytics && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* 1. Daily Income vs Expense Trend */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-[#1E3A8A]">
              <TrendingUp className="h-4 w-4 text-[#286B50]" />
              <span>দৈনিক আয় ও ব্যয় প্রবণতা</span>
            </h3>
            {analytics.daily_trend.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                নির্বাচিত সময়ে কোনো লেনদেন নেই।
              </p>
            ) : (
              <div className="space-y-2">
                {analytics.daily_trend.slice(-10).map((d) => (
                  <div key={d.date} className="space-y-1 text-xs">
                    <div className="flex justify-between font-medium text-slate-700">
                      <span>{d.date}</span>
                      <span>
                        আয়: {formatBdt(d.income)} • ব্যয়: {formatBdt(d.expense)}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-emerald-600"
                          style={{
                            width: `${Math.min(100, (d.income / maxTrendVal) * 100)}%`,
                          }}
                        />
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-[#B91C1C]"
                          style={{
                            width: `${Math.min(100, (d.expense / maxTrendVal) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 2. Payment Method Distribution */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-[#1E3A8A]">
              <BarChart3 className="h-4 w-4 text-amber-600" />
              <span>পেমেন্ট মাধ্যম অনুযায়ী আয় বণ্টন</span>
            </h3>
            {analytics.method_distribution.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                কোনো যাচাইকৃত আয় পাওয়া যায়নি।
              </p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {analytics.method_distribution.map((m) => (
                  <div key={m.method} className="space-y-1">
                    <div className="flex justify-between font-semibold text-slate-800">
                      <span>
                        {m.label_bn} ({toBengaliDigits(m.count)}টি)
                      </span>
                      <span>
                        {formatBdt(m.amount)} ({toBengaliDigits(m.percent)}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-[#1E3A8A]"
                        style={{ width: `${Math.min(100, m.percent)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 3. Category-wise Expense Distribution */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="mb-3 text-sm font-bold text-[#B91C1C]">
              খাতভিত্তিক অনুমোদিত খরচ বিভাজন
            </h3>
            {analytics.expense_by_category.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                কোনো অনুমোদিত খরচ পাওয়া যায়নি।
              </p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {analytics.expense_by_category.map((c) => (
                  <div key={c.category} className="space-y-1">
                    <div className="flex justify-between font-semibold text-slate-800">
                      <span>
                        {c.label_bn} ({toBengaliDigits(c.count)}টি)
                      </span>
                      <span>
                        {formatBdt(c.amount)} ({toBengaliDigits(c.percent)}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-[#B91C1C]"
                        style={{ width: `${Math.min(100, c.percent)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4. Online vs Paperbook Channel Revenue */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="mb-3 text-sm font-bold text-[#286B50]">
              চ্যানেলভিত্তিক টিকিট আয় (অনলাইন বনাম পেপারবুক/বুথ)
            </h3>
            {analytics.channel_revenue.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                কোনো টিকিট বিক্রয় রেকর্ড নেই।
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-1.5">চ্যানেল</th>
                      <th className="py-1.5 text-right">টিকিট</th>
                      <th className="py-1.5 text-right">প্রত্যাশিত</th>
                      <th className="py-1.5 text-right">আদায়</th>
                      <th className="py-1.5 text-right">বকেয়া</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.channel_revenue.map((ch) => (
                      <tr key={ch.channel} className="border-b border-slate-100">
                        <td className="py-2 font-semibold text-slate-800">
                          {ch.label_bn}
                        </td>
                        <td className="py-2 text-right">
                          {toBengaliDigits(ch.ticket_count)}
                        </td>
                        <td className="py-2 text-right">
                          {formatBdt(ch.expected_amount)}
                        </td>
                        <td className="py-2 text-right font-bold text-emerald-700">
                          {formatBdt(ch.collected_amount)}
                        </td>
                        <td className="py-2 text-right font-semibold text-[#B91C1C]">
                          {formatBdt(ch.due_amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
