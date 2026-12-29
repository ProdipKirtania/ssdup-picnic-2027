"use client";

import { useState } from "react";
import { CheckCircle2, Plus, Search, XCircle } from "lucide-react";
import { formatBdt, getPaymentMethodLabelBn } from "@/lib/bengali";
import type {
  ConsolidatedIncomeRecord,
  ExpenseCategoryRecord,
  FinancialSettingsRecord,
  OtherIncomeRecord,
} from "@/types/admin";
import type { PaymentMethod } from "@/types/picnic";

function normalizeDigitsLocal(v: string) {
  return v.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
}

interface ConsolidatedIncomeTabProps {
  items: ConsolidatedIncomeRecord[];
  summary: {
    ticket_sales: number;
    donations: number;
    sponsorships: number;
    other_income: number;
    total_gross_income: number;
  };
  otherIncomes: OtherIncomeRecord[];
  canAddOtherIncome: boolean;
  canVerify: boolean;
  isSuperAdmin: boolean;
  busy: boolean;
  setBusy: (b: boolean) => void;
  setError: (e: string | null) => void;
  onRefresh: () => Promise<void>;
}

export function ConsolidatedIncomeTab({
  items,
  summary,
  otherIncomes,
  canAddOtherIncome,
  canVerify,
  isSuperAdmin,
  busy,
  setBusy,
  setError,
  onRefresh,
}: ConsolidatedIncomeTabProps) {
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [query, setQuery] = useState("");
  const [titleBn, setTitleBn] = useState("");
  const [sourceRef, setSourceRef] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] =
    useState<Exclude<PaymentMethod, "SPONSORED">>("CASH");
  const [trxRef, setTrxRef] = useState("");
  const [receivedDate, setReceivedDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState("");

  async function handleCreateOtherIncome(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const amt = Number.parseInt(
        normalizeDigitsLocal(amount).replace(/[^0-9]/g, "") || "0",
        10
      );
      const res = await fetch("/api/v1/admin/incomes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title_bn: titleBn,
          source_reference: sourceRef,
          amount: amt,
          method,
          trx_reference: trxRef,
          received_date: receivedDate,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "অন্যান্য আয় সংরক্ষণ করা যায়নি।");
        return;
      }
      setTitleBn("");
      setSourceRef("");
      setAmount("");
      setTrxRef("");
      setNotes("");
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleOtherIncomeAction(
    id: string,
    action: "VERIFIED" | "REJECTED" | "VOID"
  ) {
    let reason = "";
    if (action === "REJECTED" || action === "VOID") {
      const ans = window.prompt("কারণ লিখুন (কমপক্ষে ৩ অক্ষর):");
      if (!ans || ans.trim().length < 3) return;
      reason = ans.trim();
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/incomes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action, reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "অ্যাকশন সম্পন্ন হয়নি।");
        return;
      }
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  const filtered = items.filter((it) => {
    if (sourceFilter !== "ALL" && it.income_source !== sourceFilter) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      it.title_or_party_bn.toLowerCase().includes(q) ||
      it.receipt_or_code.toLowerCase().includes(q) ||
      (it.trx_reference || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-3">
          <p className="text-[11px] font-semibold text-slate-600">টিকিট বিক্রয়</p>
          <p className="mt-1 text-base font-bold text-[#1E3A8A]">
            {formatBdt(summary.ticket_sales)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3">
          <p className="text-[11px] font-semibold text-slate-600">অনুদান</p>
          <p className="mt-1 text-base font-bold text-emerald-700">
            {formatBdt(summary.donations)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3">
          <p className="text-[11px] font-semibold text-slate-600">স্পন্সরশিপ (প্রাপ্ত)</p>
          <p className="mt-1 text-base font-bold text-amber-700">
            {formatBdt(summary.sponsorships)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3">
          <p className="text-[11px] font-semibold text-slate-600">অন্যান্য আয়</p>
          <p className="mt-1 text-base font-bold text-purple-700">
            {formatBdt(summary.other_income)}
          </p>
        </div>
        <div className="col-span-2 rounded-2xl bg-[#1E3A8A] p-3 text-white sm:col-span-1">
          <p className="text-[11px] font-semibold text-blue-100">মোট যাচাইকৃত আয়</p>
          <p className="mt-1 text-base font-bold text-amber-300">
            {formatBdt(summary.total_gross_income)}
          </p>
        </div>
      </div>

      {canAddOtherIncome && (
        <form
          onSubmit={handleCreateOtherIncome}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <h2 className="text-base font-bold text-[#1E3A8A]">
            অন্যান্য আয় এন্ট্রি (র‍্যাফেল/স্টল/বিবিধ)
          </h2>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <input
              type="text"
              required
              value={titleBn}
              onChange={(e) => setTitleBn(e.target.value)}
              placeholder="আয়ের বিবরণ *"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <input
              type="text"
              value={sourceRef}
              onChange={(e) => setSourceRef(e.target.value)}
              placeholder="উৎস / প্রদানকারী"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <input
              type="text"
              inputMode="numeric"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="টাকার পরিমাণ (৳) *"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <select
              value={method}
              onChange={(e) =>
                setMethod(
                  e.target.value as Exclude<PaymentMethod, "SPONSORED">
                )
              }
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base"
            >
              <option value="CASH">নগদ (তাৎক্ষণিক অনুমোদিত)</option>
              <option value="BKASH_PRA">বিকাশ</option>
              <option value="NAGAD">নগদ ব্যাংকিং</option>
              <option value="BANK">ব্যাংক</option>
            </select>
            <input
              type="text"
              value={trxRef}
              onChange={(e) => setTrxRef(e.target.value)}
              placeholder="TrxID / রিসিট রেফারেন্স"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <input
              type="date"
              value={receivedDate}
              onChange={(e) => setReceivedDate(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white"
          >
            অন্যান্য আয় সংরক্ষণ করুন
          </button>
        </form>
      )}

      {otherIncomes.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="text-sm font-bold text-[#1E3A8A]">
            অন্যান্য আয়ের তালিকা ({otherIncomes.length})
          </h3>
          {otherIncomes.map((o) => (
            <div
              key={o.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
            >
              <div>
                <span className="font-mono font-bold text-slate-700">
                  {o.income_code}
                </span>{" "}
                • <strong>{o.title_bn}</strong> •{" "}
                {getPaymentMethodLabelBn(o.method)} • {o.received_date}
                <span
                  className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    o.status === "VOID"
                      ? "bg-slate-200 text-slate-700"
                      : o.verification_status === "VERIFIED"
                      ? "bg-emerald-100 text-emerald-800"
                      : o.verification_status === "REJECTED"
                      ? "bg-red-100 text-red-800"
                      : "bg-amber-100 text-amber-900"
                  }`}
                >
                  {o.status === "VOID" ? "VOID" : o.verification_status}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <strong className="text-emerald-800">
                  {formatBdt(o.amount)}
                </strong>
                {canVerify &&
                  o.status === "ACTIVE" &&
                  o.verification_status === "PENDING" && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleOtherIncomeAction(o.id, "VERIFIED")}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-600 px-2.5 font-bold text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>যাচাই</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleOtherIncomeAction(o.id, "REJECTED")}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-red-300 px-2.5 font-bold text-red-700"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>বাতিল</span>
                      </button>
                    </>
                  )}
                {isSuperAdmin && o.status === "ACTIVE" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleOtherIncomeAction(o.id, "VOID")}
                    className="min-h-[34px] rounded-lg border border-red-200 px-2.5 font-bold text-red-700"
                  >
                    ভয়েড
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#1E3A8A]">
            সমন্বিত যাচাইকৃত আয় খতিয়ান (ক্যাশ হ্যান্ডওভার ছাড়া — দ্বৈত গণনা মুক্ত)
          </h3>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="কোড / নাম / TrxID..."
                className="min-h-[38px] rounded-xl border border-slate-300 pl-8 pr-3 text-xs"
              />
            </div>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs"
            >
              <option value="ALL">সব উৎস</option>
              <option value="TICKET_SALE">টিকিট বিক্রয়</option>
              <option value="DONATION">অনুদান</option>
              <option value="SPONSORSHIP">স্পন্সরশিপ</option>
              <option value="OTHER">অন্যান্য আয়</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-2">তারিখ</th>
                <th className="py-2 pr-2">উৎস</th>
                <th className="py-2 pr-2">রিসিট/কোড</th>
                <th className="py-2 pr-2">বিবরণ / দাতা</th>
                <th className="py-2 pr-2">মাধ্যম</th>
                <th className="py-2 text-right">পরিমাণ</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((it) => (
                <tr key={it.id} className="border-b border-slate-100">
                  <td className="py-2 pr-2 whitespace-nowrap">
                    {it.received_date}
                  </td>
                  <td className="py-2 pr-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-800">
                      {it.source_label_bn}
                    </span>
                  </td>
                  <td className="py-2 pr-2 font-mono">{it.receipt_or_code}</td>
                  <td className="py-2 pr-2 font-medium text-slate-900">
                    {it.title_or_party_bn}
                  </td>
                  <td className="py-2 pr-2">
                    {getPaymentMethodLabelBn(it.method as PaymentMethod)}
                  </td>
                  <td className="py-2 text-right font-bold text-emerald-700">
                    {formatBdt(it.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <p className="py-6 text-center text-xs text-slate-500">
              কোনো যাচাইকৃত আয়ের রেকর্ড পাওয়া যায়নি।
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

interface FinancialSettingsTabProps {
  settings: FinancialSettingsRecord;
  categories: ExpenseCategoryRecord[];
  busy: boolean;
  setBusy: (b: boolean) => void;
  setError: (e: string | null) => void;
  onRefresh: () => Promise<void>;
}

export function FinancialSettingsTab({
  settings,
  categories,
  busy,
  setBusy,
  setError,
  onRefresh,
}: FinancialSettingsTabProps) {
  const [receiptPrefix, setReceiptPrefix] = useState(
    settings.receipt_prefix || "RCP"
  );
  const [voucherPrefix, setVoucherPrefix] = useState(
    settings.voucher_prefix || "VCH"
  );
  const [allowSelfExp, setAllowSelfExp] = useState(
    Boolean(settings.allow_self_expense_approval)
  );
  const [allowSelfHand, setAllowSelfHand] = useState(
    Boolean(settings.allow_self_handover_confirm)
  );
  const [startDate, setStartDate] = useState(settings.reporting_start_date || "");
  const [endDate, setEndDate] = useState(settings.reporting_end_date || "");
  const [bkashNum, setBkashNum] = useState(
    settings.bkash_accounts?.[0]?.number || ""
  );
  const [nagadNum, setNagadNum] = useState(
    settings.nagad_accounts?.[0]?.number || ""
  );
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [catCode, setCatCode] = useState("");
  const [catNameBn, setCatNameBn] = useState("");
  const [catParentId, setCatParentId] = useState("");

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSavedMsg(null);
    try {
      const res = await fetch("/api/v1/admin/financial-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          receipt_prefix: receiptPrefix,
          voucher_prefix: voucherPrefix,
          allow_self_expense_approval: allowSelfExp,
          allow_self_handover_confirm: allowSelfHand,
          reporting_start_date: startDate,
          reporting_end_date: endDate,
          bkash_accounts: bkashNum
            ? [{ label: "মূল বিকাশ নম্বর", number: bkashNum }]
            : [],
          nagad_accounts: nagadNum
            ? [{ label: "মূল নগদ নম্বর", number: nagadNum }]
            : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "সেটিংস সংরক্ষণ করা যায়নি।");
        return;
      }
      setSavedMsg("আর্থিক সেটিংস সংরক্ষিত হয়েছে।");
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/expense-categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: catCode,
          name_bn: catNameBn,
          parent_id: catParentId || null,
          is_active: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "ক্যাটাগরি যোগ করা যায়নি।");
        return;
      }
      setCatCode("");
      setCatNameBn("");
      setCatParentId("");
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleCategory(cat: ExpenseCategoryRecord) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/expense-categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: cat.id,
          code: cat.code,
          parent_id: cat.parent_id,
          name_bn: cat.name_bn,
          is_active: !cat.is_active,
          sort_order: cat.sort_order,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "ক্যাটাগরি আপডেট করা যায়নি।");
        return;
      }
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  const parents = categories.filter((c) => !c.parent_id);

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleSaveSettings}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <h2 className="text-base font-bold text-[#1E3A8A]">
          সুপার এডমিন আর্থিক সেটিংস ও অনুমোদন নীতিমালা
        </h2>
        {savedMsg && (
          <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
            {savedMsg}
          </p>
        )}
        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              মূল বিকাশ নম্বর (পেমেন্ট যাচাই রেফারেন্স)
            </label>
            <input
              type="text"
              value={bkashNum}
              onChange={(e) => setBkashNum(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              মূল নগদ নম্বর
            </label>
            <input
              type="text"
              value={nagadNum}
              onChange={(e) => setNagadNum(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              রিসিট প্রিফিক্স (Receipt Prefix)
            </label>
            <input
              type="text"
              value={receiptPrefix}
              onChange={(e) => setReceiptPrefix(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              ভাউচার প্রিফিক্স (Voucher Prefix)
            </label>
            <input
              type="text"
              value={voucherPrefix}
              onChange={(e) => setVoucherPrefix(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              রিপোর্টিং শুরু তারিখ
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              রিপোর্টিং শেষ তারিখ
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>
        </div>

        <div className="space-y-2 pt-1 text-xs">
          <label className="flex items-center gap-2 font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={allowSelfExp}
              onChange={(e) => setAllowSelfExp(e.target.checked)}
              className="h-4 w-4 accent-[#1E3A8A]"
            />
            <span>খরচ তৈরিকারীকে নিজের খরচ অনুমোদনের অনুমতি দিন (সুপারিশকৃত নয়)</span>
          </label>
          <label className="flex items-center gap-2 font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={allowSelfHand}
              onChange={(e) => setAllowSelfHand(e.target.checked)}
              className="h-4 w-4 accent-[#1E3A8A]"
            />
            <span>কালেক্টরকে নিজের হ্যান্ডওভার কনফার্ম করার অনুমতি দিন (সুপারিশকৃত নয়)</span>
          </label>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="min-h-[44px] rounded-xl bg-[#1E3A8A] px-5 text-xs font-bold text-white"
        >
          আর্থিক সেটিংস সংরক্ষণ করুন
        </button>
      </form>

      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="text-base font-bold text-[#1E3A8A]">
          খরচের ক্যাটাগরি ও সাব-ক্যাটাগরি ব্যবস্থাপনা
        </h3>
        <form
          onSubmit={handleCreateCategory}
          className="grid grid-cols-1 gap-2 sm:grid-cols-4"
        >
          <input
            type="text"
            required
            value={catCode}
            onChange={(e) => setCatCode(e.target.value)}
            placeholder="কোড (যেমন: SECURITY)"
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs"
          />
          <input
            type="text"
            required
            value={catNameBn}
            onChange={(e) => setCatNameBn(e.target.value)}
            placeholder="বাংলা নাম *"
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs"
          />
          <select
            value={catParentId}
            onChange={(e) => setCatParentId(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs"
          >
            <option value="">মূল ক্যাটাগরি হিসেবে তৈরি করুন</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                সাব-ক্যাটাগরি → {p.name_bn}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white"
          >
            <Plus className="h-4 w-4" />
            <span>যোগ করুন</span>
          </button>
        </form>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {categories.map((c) => {
            const pName = c.parent_id
              ? categories.find((p) => p.id === c.parent_id)?.name_bn
              : null;
            return (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-mono text-[10px] text-slate-500">
                    {c.code}
                  </span>{" "}
                  • <strong>{c.name_bn}</strong>
                  {pName && (
                    <span className="ml-1.5 text-[10px] text-slate-500">
                      ({pName}-এর অধীন)
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleToggleCategory(c)}
                  className={`min-h-[32px] rounded-lg px-2.5 text-[11px] font-bold ${
                    c.is_active
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {c.is_active ? "সক্রিয়" : "নিষ্ক্রিয়"}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
