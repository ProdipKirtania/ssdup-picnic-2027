"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Coins,
  FileText,
  HandCoins,
  HeartHandshake,
  Loader2,
  Receipt,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  formatBdt,
  getPaymentMethodLabelBn,
  normalizeDigits,
  toBengaliDigits,
} from "@/lib/bengali";
import type {
  AdminDashboardSummary,
  AdminPaymentRecord,
  CashHandoverRecord,
  CashLedgerEntry,
  CollectorBalanceSummary,
  DonationRecord,
  ExpenseCategory,
  ExpenseRecord,
} from "@/types/admin";
import type { PaymentMethod } from "@/types/picnic";

interface FinanceManagerProps {
  canFinanceDashboard: boolean;
  canVerifyPayment: boolean;
  canEnterPayment: boolean;
  canCashHandover: boolean;
  canExpenses: boolean;
  canDonations: boolean;
  isSuperAdmin: boolean;
}

type FinanceTab = "verify" | "cash" | "donations" | "expenses" | "summary";

const EXPENSE_CAT_LABELS: Record<ExpenseCategory, string> = {
  TRANSPORT: "বাস ও পরিবহন",
  FOOD: "খাবার ও ক্যাটারিং",
  PRINTING: "প্রিন্টিং ও টিকিট",
  VENUE: "ভেন্যু ও স্পট",
  SOUND_STAGE: "সাউন্ড ও মঞ্চ",
  RAFFLE: "র‍্যাফেল পুরস্কার",
  MISC: "অন্যান্য খরচ",
};

export function FinanceManager({
  canFinanceDashboard,
  canVerifyPayment,
  canEnterPayment,
  canCashHandover,
  canExpenses,
  canDonations,
  isSuperAdmin,
}: FinanceManagerProps) {
  const availableTabs: FinanceTab[] = [
    ...(canVerifyPayment || canEnterPayment ? (["verify"] as const) : []),
    ...(canCashHandover || canEnterPayment ? (["cash"] as const) : []),
    ...(canDonations ? (["donations"] as const) : []),
    ...(canExpenses ? (["expenses"] as const) : []),
    ...(canFinanceDashboard ? (["summary"] as const) : []),
  ];
  const [tab, setTab] = useState<FinanceTab>(availableTabs[0] || "verify");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [dashboard, setDashboard] = useState<AdminDashboardSummary | null>(null);
  const [payments, setPayments] = useState<AdminPaymentRecord[]>([]);
  const [cashEntries, setCashEntries] = useState<CashLedgerEntry[]>([]);
  const [collectorBalances, setCollectorBalances] = useState<
    CollectorBalanceSummary[]
  >([]);
  const [handovers, setHandovers] = useState<CashHandoverRecord[]>([]);
  const [donations, setDonations] = useState<DonationRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);

  // Inline forms
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const [handoverTo, setHandoverTo] = useState("কোষাধ্যক্ষ");
  const [handoverAmount, setHandoverAmount] = useState("");
  const [handoverNotes, setHandoverNotes] = useState("");

  const [donorName, setDonorName] = useState("");
  const [donorPhone, setDonorPhone] = useState("");
  const [donorCategory, setDonorCategory] = useState<"DONATION" | "SPONSORSHIP">(
    "DONATION"
  );
  const [donorMethod, setDonorMethod] =
    useState<Exclude<PaymentMethod, "SPONSORED">>("CASH");
  const [donorAmount, setDonorAmount] = useState("");
  const [donorRef, setDonorRef] = useState("");

  const [expCategory, setExpCategory] = useState<ExpenseCategory>("FOOD");
  const [expTitle, setExpTitle] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expPaidBy, setExpPaidBy] = useState("");
  const [expVoucher, setExpVoucher] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const canPayments = canVerifyPayment || canEnterPayment;
      const canCash = canCashHandover || canEnterPayment;
      const canDon = canDonations;
      const canExp = canExpenses;

      const [dashRes, payRes, cashRes, donRes, expRes] = await Promise.all([
        canFinanceDashboard ? fetch("/api/v1/admin/dashboard") : Promise.resolve(null),
        canPayments ? fetch("/api/v1/admin/payments") : Promise.resolve(null),
        canCash ? fetch("/api/v1/admin/cash-ledger") : Promise.resolve(null),
        canDon ? fetch("/api/v1/admin/donations") : Promise.resolve(null),
        canExp ? fetch("/api/v1/admin/expenses") : Promise.resolve(null),
      ]);

      const responses = [dashRes, payRes, cashRes, donRes, expRes].filter(Boolean);
      if (responses.some((r) => r && !r.ok)) {
        setError("আর্থিক তথ্য লোড করতে সমস্যা হয়েছে।");
        return;
      }

      const [dashJson, payJson, cashJson, donJson, expJson] = await Promise.all([
        dashRes ? dashRes.json() : Promise.resolve(null),
        payRes ? payRes.json() : Promise.resolve({ payments: [] }),
        cashRes
          ? cashRes.json()
          : Promise.resolve({ entries: [], collectorBalances: [], handovers: [] }),
        donRes ? donRes.json() : Promise.resolve({ donations: [] }),
        expRes ? expRes.json() : Promise.resolve({ expenses: [] }),
      ]);

      if (dashJson) setDashboard(dashJson);
      setPayments(payJson.payments || []);
      setCashEntries(cashJson.entries || []);
      setCollectorBalances(cashJson.collectorBalances || []);
      setHandovers(cashJson.handovers || []);
      setDonations(donJson.donations || []);
      setExpenses(expJson.expenses || []);
    } catch {
      setError("নেটওয়ার্ক ত্রুটি হয়েছে।");
    } finally {
      setLoading(false);
    }
  }, [
    canFinanceDashboard,
    canVerifyPayment,
    canEnterPayment,
    canCashHandover,
    canDonations,
    canExpenses,
  ]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleVerify(paymentId: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/payments/${paymentId}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision: "VERIFIED" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "যাচাই করা যায়নি।");
        return;
      }
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleRejectSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!rejectTargetId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/admin/payments/${rejectTargetId}/verify`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision: "REJECTED",
            reason: rejectReason,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "বাতিল করা যায়নি।");
        return;
      }
      setRejectTargetId(null);
      setRejectReason("");
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleVoidPayment(paymentId: string) {
    const reason = window.prompt("পেমেন্ট ভয়েড করার কারণ লিখুন:");
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/payments/${paymentId}/reverse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action_type: "VOID", reason: reason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "ভয়েড করা যায়নি।");
        return;
      }
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateHandover(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const amt = Number.parseInt(
        normalizeDigits(handoverAmount).replace(/[^0-9]/g, "") || "0",
        10
      );
      const res = await fetch("/api/v1/admin/cash-handovers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to_name_bn: handoverTo,
          amount: amt,
          notes: handoverNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "হ্যান্ডওভার জমা দেওয়া যায়নি।");
        return;
      }
      setHandoverAmount("");
      setHandoverNotes("");
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleDecideHandover(
    handoverId: string,
    decision: "CONFIRMED" | "REJECTED"
  ) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/admin/cash-handovers/${handoverId}/decide`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "সিদ্ধান্ত সংরক্ষণ করা যায়নি।");
        return;
      }
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleAddDonation(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const amt = Number.parseInt(
        normalizeDigits(donorAmount).replace(/[^0-9]/g, "") || "0",
        10
      );
      const res = await fetch("/api/v1/admin/donations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          donor_name: donorName,
          phone: donorPhone,
          category: donorCategory,
          method: donorMethod,
          amount: amt,
          reference: donorRef,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "অনুদান সংরক্ষণ করা যায়নি।");
        return;
      }
      setDonorName("");
      setDonorPhone("");
      setDonorAmount("");
      setDonorRef("");
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleVoidDonation(id: string) {
    const reason = window.prompt("অনুদান ভয়েড করার কারণ লিখুন:");
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    try {
      await fetch(`/api/v1/admin/donations/${id}/void`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const amt = Number.parseInt(
        normalizeDigits(expAmount).replace(/[^0-9]/g, "") || "0",
        10
      );
      const res = await fetch("/api/v1/admin/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: expCategory,
          title_bn: expTitle,
          amount: amt,
          paid_by: expPaidBy,
          voucher_no: expVoucher,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "খরচ সংরক্ষণ করা যায়নি।");
        return;
      }
      setExpTitle("");
      setExpAmount("");
      setExpPaidBy("");
      setExpVoucher("");
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleVoidExpense(id: string) {
    const reason = window.prompt("খরচ ভয়েড করার কারণ লিখুন:");
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    try {
      await fetch(`/api/v1/admin/expenses/${id}/void`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-10 text-sm text-slate-600">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1E3A8A]" />
        <span>অর্থ ও হিসাব লোড হচ্ছে...</span>
      </div>
    );
  }

  const pendingPayments = payments.filter(
    (p) => p.status === "PENDING_VERIFICATION"
  );

  return (
    <div className="space-y-4">
      {/* Sub-Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {(
          [
            {
              key: "verify" as const,
              label: `যাচাই (${toBengaliDigits(pendingPayments.length)})`,
              icon: ShieldCheck,
              visible: canVerifyPayment || canEnterPayment,
            },
            {
              key: "cash" as const,
              label: "ক্যাশ ও হ্যান্ডওভার",
              icon: Coins,
              visible: canCashHandover || canEnterPayment,
            },
            {
              key: "donations" as const,
              label: "অনুদান ও স্পন্সর",
              icon: HeartHandshake,
              visible: canDonations,
            },
            {
              key: "expenses" as const,
              label: "খরচ",
              icon: Receipt,
              visible: canExpenses,
            },
            {
              key: "summary" as const,
              label: "আয়-ব্যয় রিপোর্ট",
              icon: FileText,
              visible: canFinanceDashboard,
            },
          ] as const
        )
          .filter((item) => item.visible)
          .map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold sm:text-sm ${
                active
                  ? "border-[#1E3A8A] bg-[#1E3A8A] text-white"
                  : "border-slate-300 bg-white text-slate-700"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-800"
        >
          {error}
        </div>
      )}

      {/* TAB 1: PAYMENT VERIFICATION */}
      {tab === "verify" && (
        <div className="space-y-3">
          {payments.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
              এখনো কোনো পেমেন্ট লেনদেন নেই।
            </div>
          ) : (
            payments.map((pm) => (
              <article
                key={pm.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-sm font-bold text-[#1E3A8A]">
                      {pm.tracking_code} • {pm.primary_name}
                    </p>
                    <p className="text-xs text-slate-600">
                      {getPaymentMethodLabelBn(pm.method)} • প্রেরক:{" "}
                      {pm.sender_phone || pm.primary_phone}
                      {pm.trx_id ? ` • TrxID: ${pm.trx_id}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-base font-bold text-[#B91C1C]">
                      {formatBdt(pm.amount)}
                    </p>
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        pm.status === "VERIFIED"
                          ? "bg-emerald-100 text-emerald-800"
                          : pm.status === "PENDING_VERIFICATION"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-red-100 text-red-800"
                      }`}
                    >
                      {pm.status}
                    </span>
                  </div>
                </div>

                {pm.rejection_reason && (
                  <p className="mt-2 rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-800">
                    কারণ: {pm.rejection_reason}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  {canVerifyPayment && pm.status === "PENDING_VERIFICATION" && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleVerify(pm.id)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>যাচাই অনুমোদন করুন</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejectTargetId(pm.id)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-red-300 bg-white px-3.5 text-xs font-bold text-red-700 hover:bg-red-50"
                      >
                        <XCircle className="h-4 w-4" />
                        <span>বাতিল (Reject)</span>
                      </button>
                    </>
                  )}
                  {isSuperAdmin &&
                    (pm.status === "VERIFIED" ||
                      pm.status === "PENDING_VERIFICATION") && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleVoidPayment(pm.id)}
                        className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-300 px-3 text-xs font-bold text-slate-700 hover:bg-slate-100"
                      >
                        ভয়েড / রিভার্স
                      </button>
                    )}
                </div>

                {rejectTargetId === pm.id && (
                  <form
                    onSubmit={handleRejectSubmit}
                    className="mt-3 space-y-2 rounded-xl border border-red-200 bg-red-50 p-3"
                  >
                    <input
                      type="text"
                      required
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="বাতিল করার কারণ লিখুন (যেমন: ভুয়া বা অমিল TrxID)"
                      className="min-h-[44px] w-full rounded-xl border border-red-300 bg-white px-3 text-base"
                    />
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={busy}
                        className="min-h-[44px] rounded-xl bg-[#B91C1C] px-4 text-xs font-bold text-white"
                      >
                        বাতিল নিশ্চিত করুন
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectTargetId(null);
                          setRejectReason("");
                        }}
                        className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold"
                      >
                        ফিরে যান
                      </button>
                    </div>
                  </form>
                )}
              </article>
            ))
          )}
        </div>
      )}

      {/* TAB 2: CASH LEDGER & HANDOVER */}
      {tab === "cash" && (
        <div className="space-y-4">
          {/* Collector Balances */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-base font-bold text-[#1E3A8A]">
              সংগ্রহকারী-ভিত্তিক নগদ হিসাব
            </h2>
            {collectorBalances.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                এখনো কোনো নগদ সংগ্রহ রেকর্ড হয়নি।
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {collectorBalances.map((c) => (
                  <div
                    key={c.collector_user_id}
                    className="rounded-xl border border-slate-200 bg-[#FFFDF7] p-3 text-xs"
                  >
                    <p className="text-sm font-bold text-[#1E3A8A]">
                      {c.collector_name_bn}
                    </p>
                    <div className="mt-1.5 flex flex-wrap justify-between gap-2">
                      <span>আদায়: {formatBdt(c.total_collected)}</span>
                      <span>
                        জমা (নিশ্চিত): {formatBdt(c.total_handed_over_confirmed)}
                      </span>
                      <span className="font-bold text-[#B91C1C]">
                        হাতে নগদ: {formatBdt(c.cash_in_hand)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Submit Handover */}
          {(canCashHandover || canEnterPayment) && (
            <form
              onSubmit={handleCreateHandover}
              className="space-y-3 rounded-2xl border border-amber-200 bg-white p-4 shadow-sm"
            >
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#1E3A8A]">
                <HandCoins className="h-4 w-4 text-[#D97706]" />
                <span>কোষাধ্যক্ষের কাছে নগদ অর্থ জমা (Handover)</span>
              </h3>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  value={handoverTo}
                  onChange={(e) => setHandoverTo(e.target.value)}
                  placeholder="গ্রহণকারী / কোষাধ্যক্ষের নাম"
                  className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={handoverAmount}
                  onChange={(e) => setHandoverAmount(e.target.value)}
                  placeholder="জমার পরিমাণ (৳)"
                  className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
                />
                <input
                  type="text"
                  value={handoverNotes}
                  onChange={(e) => setHandoverNotes(e.target.value)}
                  placeholder="মন্তব্য (ঐচ্ছিক)"
                  className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[44px] rounded-xl bg-[#1E3A8A] px-4 text-xs font-bold text-white"
              >
                হ্যান্ডওভার জমা অনুরোধ পাঠান
              </button>
            </form>
          )}

          {/* Handovers List */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-sm font-bold text-[#1E3A8A]">
              ক্যাশ হ্যান্ডওভার ইতিহাস
            </h3>
            {handovers.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                কোনো হ্যান্ডওভার রেকর্ড নেই।
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {handovers.map((h) => (
                  <div
                    key={h.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#FFFDF7] p-3 text-xs"
                  >
                    <div>
                      <p className="font-bold">
                        {h.from_name_bn} → {h.to_name_bn} ({formatBdt(h.amount)})
                      </p>
                      <p className="text-slate-600">{h.notes || "—"}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-bold ${
                          h.status === "CONFIRMED"
                            ? "bg-emerald-100 text-emerald-800"
                            : h.status === "PENDING"
                              ? "bg-amber-100 text-amber-900"
                              : "bg-red-100 text-red-800"
                        }`}
                      >
                        {h.status}
                      </span>
                      {(isSuperAdmin || canCashHandover) && h.status === "PENDING" && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDecideHandover(h.id, "CONFIRMED")}
                            className="min-h-[44px] rounded-xl bg-emerald-600 px-3 font-bold text-white"
                          >
                            গ্রহণ নিশ্চিত
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDecideHandover(h.id, "REJECTED")}
                            className="min-h-[44px] rounded-xl border border-red-300 px-3 font-bold text-red-700"
                          >
                            বাতিল
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Ledger Entries */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-sm font-bold text-[#1E3A8A]">নগদ লেজার এন্ট্রি</h3>
            {cashEntries.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">কোনো লেজার এন্ট্রি নেই।</p>
            ) : (
              <div className="mt-2 space-y-1.5 text-xs">
                {cashEntries.map((e) => (
                  <div
                    key={e.id}
                    className="flex items-center justify-between border-b border-slate-100 py-2 last:border-b-0"
                  >
                    <div>
                      <p className="font-semibold text-slate-800">
                        {e.collector_name_bn} — {e.notes}
                      </p>
                    </div>
                    <span
                      className={`font-bold ${
                        e.amount < 0 ? "text-red-700" : "text-emerald-700"
                      }`}
                    >
                      {e.amount < 0 ? "-" : "+"}
                      {formatBdt(Math.abs(e.amount))}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: DONATIONS & SPONSORSHIPS */}
      {tab === "donations" && (
        <div className="space-y-4">
          {canDonations && (
            <form
              onSubmit={handleAddDonation}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <h2 className="text-base font-bold text-[#1E3A8A]">
                নতুন অনুদান বা স্পন্সরশিপ এন্ট্রি (টিকিট আয় থেকে পৃথক)
              </h2>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  value={donorName}
                  onChange={(e) => setDonorName(e.target.value)}
                  placeholder="দাতা / প্রতিষ্ঠানের নাম *"
                  className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
                />
                <select
                  value={donorCategory}
                  onChange={(e) =>
                    setDonorCategory(
                      e.target.value as "DONATION" | "SPONSORSHIP"
                    )
                  }
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base"
                >
                  <option value="DONATION">অনুদান (Donation)</option>
                  <option value="SPONSORSHIP">স্পন্সরশিপ (Sponsorship)</option>
                </select>
                <select
                  value={donorMethod}
                  onChange={(e) =>
                    setDonorMethod(
                      e.target.value as Exclude<PaymentMethod, "SPONSORED">
                    )
                  }
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base"
                >
                  <option value="CASH">নগদ</option>
                  <option value="BKASH_PRA">বিকাশ</option>
                  <option value="NAGAD">নগদ ব্যাংকিং</option>
                  <option value="BANK">ব্যাংক</option>
                </select>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={donorAmount}
                  onChange={(e) => setDonorAmount(e.target.value)}
                  placeholder="পরিমাণ (৳) *"
                  className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
                />
                <input
                  type="tel"
                  value={donorPhone}
                  onChange={(e) => setDonorPhone(e.target.value)}
                  placeholder="মোবাইল (ঐচ্ছিক)"
                  className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
                />
                <input
                  type="text"
                  value={donorRef}
                  onChange={(e) => setDonorRef(e.target.value)}
                  placeholder="রেফারেন্স / TrxID (ঐচ্ছিক)"
                  className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[44px] rounded-xl bg-[#1E3A8A] px-4 text-xs font-bold text-white"
              >
                অনুদান সংরক্ষণ করুন
              </button>
            </form>
          )}

          <div className="space-y-2">
            {donations.map((d) => (
              <div
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 text-xs shadow-sm"
              >
                <div>
                  <p className="text-sm font-bold text-[#1E3A8A]">
                    {d.donor_name}{" "}
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] text-amber-900">
                      {d.category === "SPONSORSHIP" ? "স্পন্সরশিপ" : "অনুদান"}
                    </span>
                  </p>
                  <p className="text-slate-600">
                    {getPaymentMethodLabelBn(d.method)} • এন্ট্রি:{" "}
                    {d.recorded_by_name}
                    {d.status === "VOID" ? ` • VOID (${d.void_reason})` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-sm font-bold ${
                      d.status === "VOID"
                        ? "text-slate-400 line-through"
                        : "text-emerald-700"
                    }`}
                  >
                    {formatBdt(d.amount)}
                  </span>
                  {isSuperAdmin && d.status === "ACTIVE" && (
                    <button
                      type="button"
                      onClick={() => handleVoidDonation(d.id)}
                      className="min-h-[44px] rounded-xl border border-red-200 px-3 font-bold text-red-700"
                    >
                      ভয়েড
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: EXPENSES */}
      {tab === "expenses" && (
        <div className="space-y-4">
          {canExpenses && (
            <form
              onSubmit={handleAddExpense}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <h2 className="text-base font-bold text-[#1E3A8A]">নতুন খরচ এন্ট্রি</h2>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <select
                  value={expCategory}
                  onChange={(e) =>
                    setExpCategory(e.target.value as ExpenseCategory)
                  }
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base"
                >
                  {Object.entries(EXPENSE_CAT_LABELS).map(([code, label]) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder="খরচের বিবরণ *"
                  className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base sm:col-span-2"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="খরচের পরিমাণ (৳) *"
                  className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
                />
                <input
                  type="text"
                  required
                  value={expPaidBy}
                  onChange={(e) => setExpPaidBy(e.target.value)}
                  placeholder="যিনি পরিশোধ করেছেন *"
                  className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
                />
                <input
                  type="text"
                  value={expVoucher}
                  onChange={(e) => setExpVoucher(e.target.value)}
                  placeholder="ভাউচার নং (ঐচ্ছিক)"
                  className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[44px] rounded-xl bg-[#B91C1C] px-4 text-xs font-bold text-white"
              >
                খরচ সংরক্ষণ করুন
              </button>
            </form>
          )}

          <div className="space-y-2">
            {expenses.map((ex) => (
              <div
                key={ex.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 text-xs shadow-sm"
              >
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {ex.title_bn}{" "}
                    <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] text-[#1E3A8A]">
                      {EXPENSE_CAT_LABELS[ex.category]}
                    </span>
                  </p>
                  <p className="text-slate-600">
                    পরিশোধ: {ex.paid_by}
                    {ex.voucher_no ? ` • ভাউচার: ${ex.voucher_no}` : ""}
                    {ex.status === "VOID" ? ` • VOID (${ex.void_reason})` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-sm font-bold ${
                      ex.status === "VOID"
                        ? "text-slate-400 line-through"
                        : "text-[#B91C1C]"
                    }`}
                  >
                    {formatBdt(ex.amount)}
                  </span>
                  {isSuperAdmin && ex.status === "ACTIVE" && (
                    <button
                      type="button"
                      onClick={() => handleVoidExpense(ex.id)}
                      className="min-h-[44px] rounded-xl border border-red-200 px-3 font-bold text-red-700"
                    >
                      ভয়েড
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: INCOME & EXPENSE RECONCILIATION */}
      {tab === "summary" && dashboard?.financial_summary && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-[#1E3A8A]">
            সমন্বিত আয়-ব্যয় ও রিকনসিলিয়েশন রিপোর্ট
          </h2>
          <div className="mt-4 space-y-2.5 text-sm">
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <span>টিকিট থেকে প্রত্যাশিত মোট ফি</span>
              <strong>
                {formatBdt(dashboard.financial_summary.total_ticket_expected)}
              </strong>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2 text-emerald-700">
              <span>টিকিট ফি আদায় (যাচাইকৃত ডিজিটাল + নগদ)</span>
              <strong>
                {formatBdt(dashboard.financial_summary.total_ticket_collected)}
              </strong>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2 text-[#B91C1C]">
              <span>টিকিট ফি বকেয়া</span>
              <strong>
                {formatBdt(dashboard.financial_summary.total_ticket_due)}
              </strong>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2 text-[#D97706]">
              <span>অনুদান ও স্পন্সরশিপ (টিকিট আয় থেকে পৃথক)</span>
              <strong>
                {formatBdt(dashboard.financial_summary.total_donations)}
              </strong>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2 text-[#B91C1C]">
              <span>মোট খরচ</span>
              <strong>
                {formatBdt(dashboard.financial_summary.total_expenses)}
              </strong>
            </div>
            <div className="flex justify-between rounded-xl bg-[#1E3A8A] p-3 font-bold text-white">
              <span>নিট উদ্বৃত্ত / ঘাটতি</span>
              <span className="text-amber-300">
                {dashboard.financial_summary.net_surplus_deficit < 0 ? "-" : ""}
                {formatBdt(
                  Math.abs(dashboard.financial_summary.net_surplus_deficit)
                )}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
