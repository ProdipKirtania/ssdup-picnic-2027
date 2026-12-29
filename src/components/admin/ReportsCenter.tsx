"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Download,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { toBengaliDigits } from "@/lib/bengali";
import { downloadCsvFile } from "@/lib/csv";
import { downloadFinancialStatementPdf } from "@/lib/finance-pdf";
import type { FinanceAnalyticsData } from "@/types/admin";
import type { AdminReportKey, GeneratedReportResult } from "@/types/phase4";

const REPORT_DEFINITIONS: Array<{
  key: AdminReportKey;
  label_bn: string;
  financeOnly: boolean;
}> = [
  { key: "families", label_bn: "পরিবার নিবন্ধন রিপোর্ট", financeOnly: false },
  { key: "participants", label_bn: "সকল অংশগ্রহণকারীর তালিকা", financeOnly: false },
  { key: "age_breakdown", label_bn: "বয়স ক্যাটাগরি রিপোর্ট", financeOnly: false },
  { key: "food_breakdown", label_bn: "খাবার পছন্দ (আমিষ/নিরামিষ)", financeOnly: false },
  { key: "tshirt_breakdown", label_bn: "টি-শার্ট সাইজ রিপোর্ট", financeOnly: false },
  { key: "bus_manifest", label_bn: "বাস যাত্রী তালিকা", financeOnly: false },
  { key: "attendance", label_bn: "উপস্থিতি (গেট ও বাস) রিপোর্ট", financeOnly: false },
  { key: "food_distribution", label_bn: "খাবার বিতরণ ও টোকেন রিপোর্ট", financeOnly: false },
  { key: "raffle_winners", label_bn: "র‍্যাফল ড্র বিজয়ী তালিকা", financeOnly: false },
  { key: "paper_book", label_bn: "পেপার বুক রিকনসিলিয়েশন", financeOnly: false },
  { key: "payments", label_bn: "পেমেন্ট রিপোর্ট", financeOnly: true },
  { key: "dues", label_bn: "বকেয়া (Due) রিপোর্ট", financeOnly: true },
  { key: "collector_ledger", label_bn: "সংগ্রহকারী ক্যাশ লেজার", financeOnly: true },
  { key: "cash_handovers", label_bn: "ক্যাশ হ্যান্ডওভার রিপোর্ট", financeOnly: true },
  { key: "donations", label_bn: "অনুদান ও স্পন্সরশিপ রিপোর্ট", financeOnly: true },
  { key: "sponsorships", label_bn: "স্পন্সরশিপ প্রতিশ্রুতি ও আদায়", financeOnly: true },
  { key: "expenses", label_bn: "খরচ ও অনুমোদন রিপোর্ট", financeOnly: true },
  { key: "ticket_financials", label_bn: "টিকিট-ভিত্তিক আর্থিক রিপোর্ট", financeOnly: true },
  { key: "online_vs_paperbook", label_bn: "অনলাইন বনাম পেপারবুক আয়", financeOnly: true },
  { key: "consolidated_income", label_bn: "সমন্বিত আয় বিবরণী", financeOnly: true },
  { key: "financial_statement", label_bn: "চূড়ান্ত আর্থিক বিবরণী", financeOnly: true },
];

export function ReportsCenter({
  canSeeFinance,
  logoSrc,
}: {
  canSeeFinance: boolean;
  logoSrc?: string;
}) {
  const [selectedKey, setSelectedKey] = useState<AdminReportKey>("families");
  const [report, setReport] = useState<GeneratedReportResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visibleReports = useMemo(
    () => REPORT_DEFINITIONS.filter((r) => canSeeFinance || !r.financeOnly),
    [canSeeFinance]
  );

  const loadReport = useCallback(async (key: AdminReportKey) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/admin/reports?key=${encodeURIComponent(key)}`
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "রিপোর্ট লোড করা যায়নি।");
        return;
      }
      setReport(json.report as GeneratedReportResult);
    } catch {
      setError("নেটওয়ার্ক ত্রুটি হয়েছে।");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReport(selectedKey);
  }, [loadReport, selectedKey]);

  function handleExportCsv() {
    if (!report) return;
    downloadCsvFile(
      `ssdup-report-${report.key}.csv`,
      report.columns,
      report.rows
    );
  }

  async function handleExportStatementPdf() {
    setPdfBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/finance/analytics");
      const json = await res.json();
      if (!res.ok || !json?.analytics) {
        setError(json?.message_bn || "আর্থিক বিবরণী তৈরি করা যায়নি।");
        return;
      }
      await downloadFinancialStatementPdf(
        json.analytics as FinanceAnalyticsData,
        logoSrc
      );
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Report Picker Buttons */}
      <div className="rounded-2xl border border-[#78A98B]/40 bg-white p-4 shadow-sm">
        <p className="mb-2.5 flex items-center gap-2 text-sm font-bold text-[#286B50]">
          <BarChart3 className="h-4 w-4" />
          <span>রিপোর্টের ধরন নির্বাচন করুন ({toBengaliDigits(visibleReports.length)}টি)</span>
        </p>
        <div className="flex flex-wrap gap-2">
          {visibleReports.map((item) => {
            const active = selectedKey === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSelectedKey(item.key)}
                className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  active
                    ? "border-[#286B50] bg-[#286B50] text-white"
                    : "border-slate-200 bg-[#FFF8E9]/70 text-[#26352D] hover:bg-[#DFF0E3]/60"
                }`}
              >
                {item.label_bn}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
        >
          {error}
        </div>
      )}

      {/* Report Table & Export */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-lg font-bold text-[#286B50]">
              {report?.title_bn || "রিপোর্ট"}
            </h2>
            {report && (
              <p className="text-xs text-slate-600">
                মোট সারি: {toBengaliDigits(report.rows.length)}টি
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {canSeeFinance && (
              <button
                type="button"
                disabled={pdfBusy}
                onClick={handleExportStatementPdf}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 text-xs font-bold text-white hover:bg-[#172554] disabled:opacity-50 sm:text-sm"
              >
                <Download className="h-4 w-4 text-amber-300" />
                <span>
                  {pdfBusy
                    ? "PDF তৈরি হচ্ছে..."
                    : "চূড়ান্ত আর্থিক বিবরণী (PDF)"}
                </span>
              </button>
            )}
            <button
              type="button"
              disabled={loading || !report}
              onClick={handleExportCsv}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#286B50] px-4 text-xs font-bold text-white hover:bg-[#1E533E] disabled:opacity-50 sm:text-sm"
            >
              <Download className="h-4 w-4 text-[#F5C65D]" />
              <span>Excel / CSV এক্সপোর্ট</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => loadReport(selectedKey)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              <span>রিফ্রেশ</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-10 text-sm text-slate-600">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#286B50]" />
            <span>রিপোর্ট তৈরি হচ্ছে...</span>
          </div>
        ) : !report || report.rows.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            এই রিপোর্টে এখনো কোনো তথ্য পাওয়া যায়নি।
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-xs sm:text-sm">
              <thead className="bg-[#DFF0E3]/65 text-left font-bold text-[#286B50]">
                <tr>
                  {report.columns.map((col, idx) => (
                    <th key={`col-${idx}`} className="whitespace-nowrap px-3 py-2.5">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {report.rows.map((row, rIdx) => (
                  <tr key={`row-${rIdx}`} className="hover:bg-[#FFF8E9]/50">
                    {row.map((cell, cIdx) => (
                      <td
                        key={`cell-${rIdx}-${cIdx}`}
                        className="whitespace-nowrap px-3 py-2 text-[#26352D]"
                      >
                        {String(cell ?? "")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
