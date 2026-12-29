"use client";

import { useState } from "react";
import { CheckCircle2, Coins, Image as ImageIcon, XCircle } from "lucide-react";
import { formatBdt, getPaymentMethodLabelBn } from "@/lib/bengali";
import type { ExpenseCategoryRecord, ExpenseRecord } from "@/types/admin";
import type { PaymentMethod } from "@/types/picnic";

interface ExpensesTabProps {
  expenses: ExpenseRecord[];
  categories: ExpenseCategoryRecord[];
  currentUserId: string;
  allowSelfApproval: boolean;
  canCreate: boolean;
  canApprove: boolean;
  isSuperAdmin: boolean;
  busy: boolean;
  setBusy: (b: boolean) => void;
  setError: (e: string | null) => void;
  onRefresh: () => Promise<void>;
  onPreviewImage: (url: string) => void;
}

function normalizeDigitsLocal(v: string) {
  return v.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
}

const APPROVAL_BADGE: Record<string, { label: string; cls: string }> = {
  PENDING: { label: "অনুমোদন অপেক্ষমাণ", cls: "bg-amber-100 text-amber-900" },
  APPROVED: { label: "অনুমোদিত", cls: "bg-emerald-100 text-emerald-800" },
  PAID: { label: "পরিশোধ সম্পন্ন", cls: "bg-blue-100 text-blue-800" },
  REJECTED: { label: "বাতিলকৃত", cls: "bg-red-100 text-red-800" },
};

export function ExpensesTab({
  expenses,
  categories,
  currentUserId,
  allowSelfApproval,
  canCreate,
  canApprove,
  isSuperAdmin,
  busy,
  setBusy,
  setError,
  onRefresh,
  onPreviewImage,
}: ExpensesTabProps) {
  const parentCategories = categories.filter((c) => !c.parent_id && c.is_active);
  const [selectedCatId, setSelectedCatId] = useState<string>("");
  const [subcategoryName, setSubcategoryName] = useState("");
  const [titleBn, setTitleBn] = useState("");
  const [amount, setAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [paidBy, setPaidBy] = useState("");
  const [paidToVendor, setPaidToVendor] = useState("");
  const [voucherNo, setVoucherNo] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [notes, setNotes] = useState("");
  const [billUrl, setBillUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [statusFilter, setStatusFilter] = useState("ALL");

  const activeParent =
    parentCategories.find((c) => c.id === selectedCatId) || parentCategories[0];
  const childSubcategories = activeParent
    ? categories.filter((c) => c.parent_id === activeParent.id && c.is_active)
    : [];

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const amt = Number.parseInt(
        normalizeDigitsLocal(amount).replace(/[^0-9]/g, "") || "0",
        10
      );
      const res = await fetch("/api/v1/admin/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: activeParent?.code || "MISC",
          category_id: activeParent?.id || null,
          subcategory_name: subcategoryName,
          title_bn: titleBn,
          amount: amt,
          expense_date: expenseDate,
          payment_method: paymentMethod,
          paid_by: paidBy,
          paid_to_vendor: paidToVendor,
          voucher_no: voucherNo,
          reference_no: referenceNo,
          bill_attachment_url: billUrl,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "খরচ সংরক্ষণ করা যায়নি।");
        return;
      }
      setTitleBn("");
      setAmount("");
      setPaidBy("");
      setPaidToVendor("");
      setVoucherNo("");
      setReferenceNo("");
      setSubcategoryName("");
      setNotes("");
      setBillUrl(null);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleDecide(
    id: string,
    decision: "APPROVED" | "REJECTED" | "PAID"
  ) {
    let reason = "";
    if (decision === "REJECTED") {
      const ans = window.prompt("খরচ বাতিলের কারণ লিখুন (কমপক্ষে ৩ অক্ষর):");
      if (!ans || ans.trim().length < 3) return;
      reason = ans.trim();
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/expenses/${id}/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "সিদ্ধান্ত সংরক্ষণ করা যায়নি।");
        return;
      }
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleVoid(id: string) {
    const reason = window.prompt("খরচ ভয়েড করার কারণ লিখুন:");
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/expenses/${id}/void`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "ভয়েড করা যায়নি।");
        return;
      }
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  const approvedSum = expenses
    .filter(
      (ex) =>
        ex.status === "ACTIVE" &&
        (ex.approval_status === "APPROVED" ||
          ex.approval_status === "PAID" ||
          !ex.approval_status)
    )
    .reduce((s, ex) => s + Number(ex.amount || 0), 0);
  const pendingSum = expenses
    .filter((ex) => ex.status === "ACTIVE" && ex.approval_status === "PENDING")
    .reduce((s, ex) => s + Number(ex.amount || 0), 0);

  const filtered = expenses.filter((ex) => {
    if (statusFilter === "ALL") return true;
    if (statusFilter === "VOID") return ex.status === "VOID";
    return ex.status === "ACTIVE" && (ex.approval_status || "APPROVED") === statusFilter;
  });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="rounded-2xl border border-red-200 bg-red-50/70 p-3.5">
          <p className="text-xs font-semibold text-red-900">
            মোট অনুমোদিত খরচ (Approved / Paid)
          </p>
          <p className="mt-1 text-xl font-bold text-[#B91C1C]">
            {formatBdt(approvedSum)}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
          <p className="text-xs font-semibold text-amber-900">
            অনুমোদন অপেক্ষমাণ খরচ (হিসাবে যুক্ত নয়)
          </p>
          <p className="mt-1 text-xl font-bold text-amber-900">
            {formatBdt(pendingSum)}
          </p>
        </div>
      </div>

      {canCreate && (
        <form
          onSubmit={handleAddExpense}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <h2 className="text-base font-bold text-[#1E3A8A]">
            নতুন খরচ দাখিল (অনুমোদনের জন্য PENDING হিসেবে জমা হবে)
          </h2>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <select
              value={activeParent?.id || ""}
              onChange={(e) => {
                setSelectedCatId(e.target.value);
                setSubcategoryName("");
              }}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base"
            >
              {parentCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name_bn}
                </option>
              ))}
              {parentCategories.length === 0 && (
                <option value="MISC">অন্যান্য খরচ</option>
              )}
            </select>

            {childSubcategories.length > 0 ? (
              <select
                value={subcategoryName}
                onChange={(e) => setSubcategoryName(e.target.value)}
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base"
              >
                <option value="">সাব-ক্যাটাগরি নির্বাচন (ঐচ্ছিক)</option>
                {childSubcategories.map((sc) => (
                  <option key={sc.id} value={sc.name_bn}>
                    {sc.name_bn}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={subcategoryName}
                onChange={(e) => setSubcategoryName(e.target.value)}
                placeholder="উপ-খাত / সাব-ক্যাটাগরি (ঐচ্ছিক)"
                className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
              />
            )}

            <input
              type="date"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />

            <input
              type="text"
              required
              value={titleBn}
              onChange={(e) => setTitleBn(e.target.value)}
              placeholder="খরচের বিবরণ *"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base sm:col-span-2"
            />
            <input
              type="text"
              inputMode="numeric"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="খরচের পরিমাণ (৳) *"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />

            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base"
            >
              <option value="CASH">নগদ</option>
              <option value="BKASH_PRA">বিকাশ</option>
              <option value="NAGAD">নগদ ব্যাংকিং</option>
              <option value="BANK">ব্যাংক</option>
            </select>

            <input
              type="text"
              required
              value={paidBy}
              onChange={(e) => setPaidBy(e.target.value)}
              placeholder="পরিশোধকারী *"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <input
              type="text"
              value={paidToVendor}
              onChange={(e) => setPaidToVendor(e.target.value)}
              placeholder="ভেন্ডর / দোকান (ঐচ্ছিক)"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <input
              type="text"
              value={voucherNo}
              onChange={(e) => setVoucherNo(e.target.value)}
              placeholder="ভাউচার নং (ঐচ্ছিক)"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <input
              type="text"
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              placeholder="রেফারেন্স নং (ঐচ্ছিক)"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="মন্তব্য (ঐচ্ছিক)"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100">
              <ImageIcon className="h-4 w-4" />
              <span>
                {uploading
                  ? "আপলোড হচ্ছে..."
                  : billUrl
                  ? "বিল সংযুক্ত ✓"
                  : "বিল / মেমোর ছবি (ঐচ্ছিক)"}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploading}
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  setUploading(true);
                  try {
                    const fd = new FormData();
                    fd.append("file", f);
                    const r = await fetch("/api/v1/payments/screenshot", {
                      method: "POST",
                      body: fd,
                    });
                    const j = await r.json();
                    if (r.ok && j?.url) setBillUrl(j.url);
                  } finally {
                    setUploading(false);
                  }
                }}
              />
            </label>
            <button
              type="submit"
              disabled={busy || uploading}
              className="min-h-[44px] rounded-xl bg-[#B91C1C] px-5 text-xs font-bold text-white disabled:opacity-60"
            >
              খরচ দাখিল করুন
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ["ALL", "সব খরচ"],
            ["PENDING", "অপেক্ষমাণ"],
            ["APPROVED", "অনুমোদিত"],
            ["PAID", "পরিশোধিত"],
            ["REJECTED", "বাতিল"],
            ["VOID", "ভয়েড"],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setStatusFilter(k)}
            className={`min-h-[38px] rounded-xl border px-3 text-xs font-bold ${
              statusFilter === k
                ? "border-[#1E3A8A] bg-[#1E3A8A] text-white"
                : "border-slate-300 bg-white text-slate-700"
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        {filtered.map((ex) => {
          const ap = ex.approval_status || "APPROVED";
          const badge = APPROVAL_BADGE[ap] || APPROVAL_BADGE.PENDING;
          const catObj = categories.find(
            (c) => c.id === ex.category_id || c.code === ex.category
          );
          const isSelfBlocked =
            !isSuperAdmin &&
            !allowSelfApproval &&
            Boolean(currentUserId) &&
            ex.created_by_user_id === currentUserId;

          return (
            <div
              key={ex.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-xs shadow-sm"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {ex.expense_code && (
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                      {ex.expense_code}
                    </span>
                  )}
                  <span className="text-sm font-bold text-slate-900">
                    {ex.title_bn}
                  </span>
                  <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] text-[#1E3A8A]">
                    {ex.category_name_bn || catObj?.name_bn || ex.category}
                    {ex.subcategory_name ? ` → ${ex.subcategory_name}` : ""}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      ex.status === "VOID"
                        ? "bg-slate-200 text-slate-700"
                        : badge.cls
                    }`}
                  >
                    {ex.status === "VOID" ? "VOID" : badge.label}
                  </span>
                </div>
                <p className="text-slate-600">
                  তারিখ: {ex.expense_date || ex.created_at.slice(0, 10)} •{" "}
                  {getPaymentMethodLabelBn(
                    (ex.payment_method || "CASH") as PaymentMethod
                  )}{" "}
                  • পরিশোধ: {ex.paid_by}
                  {ex.paid_to_vendor ? ` • ভেন্ডর: ${ex.paid_to_vendor}` : ""}
                  {ex.voucher_no ? ` • ভাউচার: ${ex.voucher_no}` : ""}
                  {ex.approved_by_name ? ` • অনুমোদন: ${ex.approved_by_name}` : ""}
                  {ex.rejection_reason ? ` • কারণ: ${ex.rejection_reason}` : ""}
                  {ex.status === "VOID" ? ` • VOID (${ex.void_reason})` : ""}
                </p>
                {ex.bill_attachment_url && (
                  <button
                    type="button"
                    onClick={() => onPreviewImage(ex.bill_attachment_url!)}
                    className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] underline"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>বিল/ভাউচার দেখুন</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`text-sm font-bold ${
                    ex.status === "VOID" || ap === "REJECTED"
                      ? "text-slate-400 line-through"
                      : "text-[#B91C1C]"
                  }`}
                >
                  {formatBdt(ex.amount)}
                </span>

                {canApprove && ex.status === "ACTIVE" && ap === "PENDING" && (
                  <>
                    <button
                      type="button"
                      disabled={busy || isSelfBlocked}
                      title={
                        isSelfBlocked
                          ? "নিজের খরচ নিজে অনুমোদন করা যাবে না"
                          : "অনুমোদন করুন"
                      }
                      onClick={() => handleDecide(ex.id, "APPROVED")}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-emerald-600 px-3 font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>অনুমোদন</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy || isSelfBlocked}
                      onClick={() => handleDecide(ex.id, "REJECTED")}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-red-300 px-3 font-bold text-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>বাতিল</span>
                    </button>
                  </>
                )}

                {canApprove && ex.status === "ACTIVE" && ap === "APPROVED" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDecide(ex.id, "PAID")}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[#1E3A8A] px-3 font-bold text-white"
                  >
                    <Coins className="h-3.5 w-3.5" />
                    <span>পরিশোধিত (Mark Paid)</span>
                  </button>
                )}

                {isSuperAdmin && ex.status === "ACTIVE" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleVoid(ex.id)}
                    className="min-h-[40px] rounded-xl border border-red-200 px-3 font-bold text-red-700"
                  >
                    ভয়েড
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {filtered.length === 0 && (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
            কোনো খরচের রেকর্ড পাওয়া যায়নি।
          </p>
        )}
      </div>
    </div>
  );
}
