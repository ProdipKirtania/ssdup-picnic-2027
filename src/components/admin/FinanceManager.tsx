"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CreditCard,
  Award,
  BarChart3,
  CheckCircle2,
  Coins,
  FileText,
  HandCoins,
  HeartHandshake,
  Image as ImageIcon,
  Loader2,
  Plus,
  Printer,
  Receipt,
  Search,
  ShieldCheck,
  Sliders,
  Ticket,
  TrendingUp,
  X,
  XCircle,
} from "lucide-react";
import { DonationsTab } from "@/components/admin/finance/DonationsTab";
import { ExpensesTab } from "@/components/admin/finance/ExpensesTab";
import { FinancialDashboardTab } from "@/components/admin/finance/FinancialDashboardTab";
import {
  ConsolidatedIncomeTab,
  FinancialSettingsTab,
} from "@/components/admin/finance/IncomeSettingsTabs";
import { PaymentMethodMasterTab } from "@/components/admin/finance/PaymentMethodMasterTab";
import { SponsorshipsTab } from "@/components/admin/finance/SponsorshipsTab";
import {
  formatBdt,
  formatSerialBn,
  getPaymentMethodLabelBn,
  getPaymentStatusLabelBn,
  normalizeDigits,
  toBengaliDigits,
} from "@/lib/bengali";
import type {
  AdminDashboardSummary,
  AdminPaymentRecord,
  AdminRegistrationRecord,
  CashHandoverRecord,
  CashLedgerEntry,
  CollectorBalanceSummary,
  ConsolidatedIncomeRecord,
  DonationRecord,
  ExpenseCategoryRecord,
  ExpenseRecord,
  FinancialSettingsRecord,
  OtherIncomeRecord,
  PaymentVerificationChecklist,
  SponsorshipRecord,
} from "@/types/admin";
import type { PaymentMethod } from "@/types/picnic";

const EMPTY_CHECKLIST: PaymentVerificationChecklist = {
  trx_matched: false,
  sender_checked: false,
  receiver_verified: false,
  amount_matched: false,
  not_previously_used: false,
  successfully_received: false,
};

const CHECKLIST_LABELS: Array<{
  key: keyof PaymentVerificationChecklist;
  label_bn: string;
}> = [
  { key: "trx_matched", label_bn: "ট্রানজেকশন আইডি (TrxID) হুবহু মিলেছে" },
  { key: "sender_checked", label_bn: "প্রেরকের মোবাইল নম্বর যাচাই করা হয়েছে" },
  { key: "receiver_verified", label_bn: "অফিসিয়াল bKash/Nagad রিসিভিং অ্যাকাউন্ট যাচাই হয়েছে" },
  { key: "amount_matched", label_bn: "জমাকৃত টাকার পরিমাণ অর্ডারের সাথে মিলেছে" },
  { key: "not_previously_used", label_bn: "TrxID পূর্বে অন্য কোনো পেমেন্টে ব্যবহৃত হয়নি" },
  { key: "successfully_received", label_bn: "প্রকৃতপক্ষে অ্যাকাউন্টে টাকা সফলভাবে জমা হয়েছে" },
];

const PAYMENT_STATUS_STYLE: Record<string, { label: string; cls: string }> = {
  VERIFIED: { label: "যাচাইকৃত (APPROVED)", cls: "bg-emerald-100 text-emerald-800" },
  PENDING_VERIFICATION: { label: "যাচাই অপেক্ষমাণ (PENDING)", cls: "bg-amber-100 text-amber-900" },
  REJECTED: { label: "বাতিল (REJECTED)", cls: "bg-red-100 text-red-800" },
  REFUNDED: { label: "রিফান্ডকৃত (REFUNDED)", cls: "bg-purple-100 text-purple-800" },
  VOID: { label: "ভয়েড (VOID)", cls: "bg-slate-200 text-slate-700" },
};

interface FinanceManagerProps {
  logoSrc?: string;
  currentUserId?: string;
  canFinanceDashboard: boolean;
  canVerifyPayment: boolean;
  canEnterPayment: boolean;
  canCashHandover: boolean;
  canExpenses: boolean;
  canDonations: boolean;
  canFinanceSettings?: boolean;
  isSuperAdmin: boolean;
}

type FinanceTab =
  | "analytics"
  | "verify"
  | "cash"
  | "donations"
  | "sponsorships"
  | "expenses"
  | "income"
  | "summary"
  | "payment-methods"
  | "settings";

export function FinanceManager({
  logoSrc,
  currentUserId = "",
  canFinanceDashboard,
  canVerifyPayment,
  canEnterPayment,
  canCashHandover,
  canExpenses,
  canDonations,
  canFinanceSettings = false,
  isSuperAdmin,
}: FinanceManagerProps) {
  const allowSettingsTab = isSuperAdmin || canFinanceSettings;
  const availableTabs: FinanceTab[] = [
    ...(canVerifyPayment || canEnterPayment ? (["verify"] as const) : []),
    ...(canFinanceDashboard ? (["analytics"] as const) : []),
    ...(canCashHandover || canEnterPayment ? (["cash"] as const) : []),
    ...(canDonations ? (["donations", "sponsorships"] as const) : []),
    ...(canExpenses ? (["expenses"] as const) : []),
    ...(canFinanceDashboard || canDonations ? (["income"] as const) : []),
    ...(canFinanceDashboard ? (["summary"] as const) : []),
    ...(allowSettingsTab ? (["payment-methods", "settings"] as const) : []),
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
  const [sponsorships, setSponsorships] = useState<SponsorshipRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<
    ExpenseCategoryRecord[]
  >([]);
  const [consolidatedItems, setConsolidatedItems] = useState<
    ConsolidatedIncomeRecord[]
  >([]);
  const [consolidatedSummary, setConsolidatedSummary] = useState({
    ticket_sales: 0,
    donations: 0,
    sponsorships: 0,
    other_income: 0,
    total_gross_income: 0,
  });
  const [otherIncomes, setOtherIncomes] = useState<OtherIncomeRecord[]>([]);
  const [financialSettings, setFinancialSettings] =
    useState<FinancialSettingsRecord | null>(null);

  // Payment verification filters, 6-checklist & receipt modal
  const [payStatusFilter, setPayStatusFilter] = useState("ALL");
  const [payMethodFilter, setPayMethodFilter] = useState("ALL");
  const [payQuery, setPayQuery] = useState("");
  const [payDateFrom, setPayDateFrom] = useState("");
  const [payDateTo, setPayDateTo] = useState("");

  const [approveTargetId, setApproveTargetId] = useState<string | null>(null);
  const [verifyChecklist, setVerifyChecklist] =
    useState<PaymentVerificationChecklist>(EMPTY_CHECKLIST);
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [receiptPayment, setReceiptPayment] =
    useState<AdminPaymentRecord | null>(null);
  const [screenshotModalUrl, setScreenshotModalUrl] = useState<string | null>(
    null
  );

  // Payment Entry (Auto Order & Ticket ID resolution)
  const [showPayEntry, setShowPayEntry] = useState(false);
  const [orderSearchQ, setOrderSearchQ] = useState("");
  const [orderResults, setOrderResults] = useState<AdminRegistrationRecord[]>([]);
  const [selectedOrder, setSelectedOrder] =
    useState<AdminRegistrationRecord | null>(null);
  const [entryMethod, setEntryMethod] = useState<PaymentMethod>("CASH");
  const [entryAmount, setEntryAmount] = useState("");
  const [entrySenderPhone, setEntrySenderPhone] = useState("");
  const [entryTrxId, setEntryTrxId] = useState("");
  const [entryDate, setEntryDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [entryRef, setEntryRef] = useState("");
  const [entryScreenshot, setEntryScreenshot] = useState<string | null>(null);
  const [entryNotes, setEntryNotes] = useState("");
  const [entryUploading, setEntryUploading] = useState(false);

  const [handoverTo, setHandoverTo] = useState("কোষাধ্যক্ষ");
  const [handoverAmount, setHandoverAmount] = useState("");
  const [handoverVarianceReason, setHandoverVarianceReason] = useState("");
  const [handoverPeriodStart, setHandoverPeriodStart] = useState("");
  const [handoverPeriodEnd, setHandoverPeriodEnd] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [handoverDocUrl, setHandoverDocUrl] = useState<string | null>(null);
  const [handoverDocUploading, setHandoverDocUploading] = useState(false);
  const [handoverNotes, setHandoverNotes] = useState("");
  const [cashFilterCollector, setCashFilterCollector] = useState("ALL");
  const [adjCollectorId, setAdjCollectorId] = useState("");
  const [adjAmount, setAdjAmount] = useState("");
  const [adjNotes, setAdjNotes] = useState("");
  const [receiptCashEntry, setReceiptCashEntry] =
    useState<CashLedgerEntry | null>(null);
  const [receiptHandover, setReceiptHandover] =
    useState<CashHandoverRecord | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const canPayments = canVerifyPayment || canEnterPayment;
      const canCash = canCashHandover || canEnterPayment;
      const canDon = canDonations;
      const canExp = canExpenses;
      const canInc = canFinanceDashboard || canDonations;
      const canCats = canExpenses || allowSettingsTab;
      const canSettings =
        allowSettingsTab || canExpenses || canVerifyPayment || canFinanceDashboard;

      const [
        dashRes,
        payRes,
        cashRes,
        donRes,
        sponRes,
        expRes,
        catRes,
        incRes,
        setRes,
      ] = await Promise.all([
        canFinanceDashboard
          ? fetch("/api/v1/admin/dashboard")
          : Promise.resolve(null),
        canPayments ? fetch("/api/v1/admin/payments") : Promise.resolve(null),
        canCash ? fetch("/api/v1/admin/cash-ledger") : Promise.resolve(null),
        canDon ? fetch("/api/v1/admin/donations") : Promise.resolve(null),
        canDon ? fetch("/api/v1/admin/sponsorships") : Promise.resolve(null),
        canExp ? fetch("/api/v1/admin/expenses") : Promise.resolve(null),
        canCats
          ? fetch("/api/v1/admin/expense-categories")
          : Promise.resolve(null),
        canInc ? fetch("/api/v1/admin/incomes") : Promise.resolve(null),
        canSettings
          ? fetch("/api/v1/admin/financial-settings")
          : Promise.resolve(null),
      ]);

      const coreResponses = [
        dashRes,
        payRes,
        cashRes,
        donRes,
        expRes,
      ].filter(Boolean);
      if (coreResponses.some((r) => r && !r.ok)) {
        setError("আর্থিক তথ্য লোড করতে সমস্যা হয়েছে।");
        return;
      }

      const [
        dashJson,
        payJson,
        cashJson,
        donJson,
        sponJson,
        expJson,
        catJson,
        incJson,
        setJson,
      ] = await Promise.all([
        dashRes ? dashRes.json() : Promise.resolve(null),
        payRes ? payRes.json() : Promise.resolve({ payments: [] }),
        cashRes
          ? cashRes.json()
          : Promise.resolve({ entries: [], collectorBalances: [], handovers: [] }),
        donRes ? donRes.json() : Promise.resolve({ donations: [] }),
        sponRes && sponRes.ok
          ? sponRes.json()
          : Promise.resolve({ sponsorships: [] }),
        expRes ? expRes.json() : Promise.resolve({ expenses: [] }),
        catRes && catRes.ok
          ? catRes.json()
          : Promise.resolve({ categories: [] }),
        incRes && incRes.ok
          ? incRes.json()
          : Promise.resolve({
              consolidated: [],
              summary: {
                ticket_sales: 0,
                donations: 0,
                sponsorships: 0,
                other_income: 0,
                total_gross_income: 0,
              },
              other_incomes: [],
            }),
        setRes && setRes.ok
          ? setRes.json()
          : Promise.resolve({ settings: null }),
      ]);

      if (dashJson) setDashboard(dashJson);
      setPayments(payJson.payments || []);
      setCashEntries(cashJson.entries || []);
      setCollectorBalances(cashJson.collectorBalances || []);
      setHandovers(cashJson.handovers || []);
      setDonations(donJson.donations || []);
      setSponsorships(sponJson.sponsorships || []);
      setExpenses(expJson.expenses || []);
      setExpenseCategories(catJson.categories || []);
      setConsolidatedItems(incJson.consolidated || []);
      if (incJson.summary) setConsolidatedSummary(incJson.summary);
      setOtherIncomes(incJson.other_incomes || []);
      if (setJson?.settings) setFinancialSettings(setJson.settings);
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
    allowSettingsTab,
  ]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleApproveVerify(paymentId: string) {
    if (!Object.values(verifyChecklist).every(Boolean)) {
      setError("অনুমোদনের পূর্বে ৬টি যাচাই চেকবক্সই নিশ্চিত করুন।");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/payments/${paymentId}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: "VERIFIED",
          checklist: verifyChecklist,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "যাচাই করা যায়নি।");
        return;
      }
      setApproveTargetId(null);
      setVerifyChecklist(EMPTY_CHECKLIST);
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleSearchOrders(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!orderSearchQ.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/admin/registrations?q=${encodeURIComponent(orderSearchQ.trim())}`
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "অর্ডার খোঁজা যায়নি।");
        return;
      }
      setOrderResults(
        (data.registrations || []).filter(
          (r: AdminRegistrationRecord) =>
            r.registration_status !== "VOID" && r.registration_status !== "REJECTED"
        )
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRecordPaymentSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOrder) return;
    setBusy(true);
    setError(null);
    try {
      const amt = Number.parseInt(
        normalizeDigits(entryAmount).replace(/[^0-9]/g, "") || "0",
        10
      );
      const res = await fetch("/api/v1/admin/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registration_id: selectedOrder.id,
          method: entryMethod,
          amount: amt,
          sender_phone: entrySenderPhone,
          trx_id: entryTrxId,
          payment_date: entryDate,
          payment_reference: entryRef,
          screenshot_url: entryScreenshot,
          notes: entryNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "পেমেন্ট সংরক্ষণ করা যায়নি।");
        return;
      }
      setSelectedOrder(null);
      setOrderResults([]);
      setOrderSearchQ("");
      setEntryAmount("");
      setEntrySenderPhone("");
      setEntryTrxId("");
      setEntryRef("");
      setEntryScreenshot(null);
      setEntryNotes("");
      setShowPayEntry(false);
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  const filteredPayments = useMemo(() => {
    const q = payQuery.trim().toLowerCase();
    return payments.filter((pm) => {
      if (payStatusFilter !== "ALL" && pm.status !== payStatusFilter) return false;
      if (payMethodFilter !== "ALL") {
        if (
          payMethodFilter === "BKASH" ||
          payMethodFilter === "BKASH_PRA"
        ) {
          if (pm.method !== "BKASH" && pm.method !== "BKASH_PRA") return false;
        } else if (pm.method !== payMethodFilter) {
          return false;
        }
      }
      const d = pm.payment_date || pm.created_at.slice(0, 10);
      if (payDateFrom && d < payDateFrom) return false;
      if (payDateTo && d > payDateTo) return false;
      if (q) {
        const hit =
          pm.tracking_code.toLowerCase().includes(q) ||
          (pm.receipt_no || "").toLowerCase().includes(q) ||
          (pm.trx_id || "").toLowerCase().includes(q) ||
          (pm.sender_phone || "").includes(q) ||
          (pm.primary_phone || "").includes(q) ||
          pm.primary_name.toLowerCase().includes(q) ||
          (pm.linked_tickets || []).some(
            (t) =>
              t.participant_name.toLowerCase().includes(q) ||
              (t.ticket_code || "").toLowerCase().includes(q) ||
              String(t.ticket_serial).padStart(4, "0").includes(q)
          );
        if (!hit) return false;
      }
      return true;
    });
  }, [payments, payStatusFilter, payMethodFilter, payQuery, payDateFrom, payDateTo]);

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
          variance_reason: handoverVarianceReason,
          period_start: handoverPeriodStart,
          period_end: handoverPeriodEnd,
          supporting_doc_url: handoverDocUrl,
          notes: handoverNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "হ্যান্ডওভার জমা দেওয়া যায়নি।");
        return;
      }
      setHandoverAmount("");
      setHandoverVarianceReason("");
      setHandoverDocUrl(null);
      setHandoverNotes("");
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateAdjustment(e: React.FormEvent) {
    e.preventDefault();
    if (!adjCollectorId) return;
    setBusy(true);
    setError(null);
    try {
      const clean = normalizeDigits(adjAmount).replace(/[^0-9-]/g, "");
      const amt = Number.parseInt(clean || "0", 10);
      const targetBal = collectorBalances.find(
        (c) => c.collector_user_id === adjCollectorId
      );
      const res = await fetch("/api/v1/admin/cash-ledger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          collector_user_id: adjCollectorId,
          collector_name_bn: targetBal?.collector_name_bn || "",
          amount: amt,
          notes: adjNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "সমন্বয় সংরক্ষণ করা যায়নি।");
        return;
      }
      setAdjAmount("");
      setAdjNotes("");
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
              key: "analytics" as const,
              label: "ড্যাশবোর্ড ও চার্ট",
              icon: BarChart3,
              visible: canFinanceDashboard,
            },
            {
              key: "cash" as const,
              label: "ক্যাশ ও হ্যান্ডওভার",
              icon: Coins,
              visible: canCashHandover || canEnterPayment,
            },
            {
              key: "donations" as const,
              label: "অনুদান",
              icon: HeartHandshake,
              visible: canDonations,
            },
            {
              key: "sponsorships" as const,
              label: "স্পন্সরশিপ",
              icon: Award,
              visible: canDonations,
            },
            {
              key: "expenses" as const,
              label: "খরচ ও অনুমোদন",
              icon: Receipt,
              visible: canExpenses,
            },
            {
              key: "income" as const,
              label: "সমন্বিত আয়",
              icon: TrendingUp,
              visible: canFinanceDashboard || canDonations,
            },
            {
              key: "summary" as const,
              label: "আয়-ব্যয় রিপোর্ট",
              icon: FileText,
              visible: canFinanceDashboard,
            },
            {
              key: "payment-methods" as const,
              label: "পেমেন্ট মাধ্যম",
              icon: CreditCard,
              visible: allowSettingsTab,
            },
            {
              key: "settings" as const,
              label: "আর্থিক সেটিংস",
              icon: Sliders,
              visible: allowSettingsTab,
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

      {/* TAB 1: PAYMENT VERIFICATION & PAYMENT ENTRY */}
      {tab === "verify" && (
        <div className="space-y-4">
          {/* Action Header + Payment Entry Toggle */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="rounded-full bg-amber-100 px-2.5 py-1 font-bold text-amber-900">
                  অপেক্ষমাণ: {toBengaliDigits(pendingPayments.length)} টি
                </span>
                <span className="rounded-full bg-emerald-100 px-2.5 py-1 font-bold text-emerald-800">
                  মোট রেকর্ড: {toBengaliDigits(filteredPayments.length)} টি
                </span>
              </div>
              {canEnterPayment && (
                <button
                  type="button"
                  onClick={() => setShowPayEntry((v) => !v)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-3.5 text-xs font-bold text-white hover:bg-[#172554]"
                >
                  <Plus className="h-4 w-4" />
                  <span>{showPayEntry ? "পেমেন্ট এন্ট্রি বন্ধ করুন" : "নতুন পেমেন্ট / বকেয়া গ্রহণ"}</span>
                </button>
              )}
            </div>

            {/* Filters Bar */}
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
              <div className="relative lg:col-span-2">
                <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={payQuery}
                  onChange={(e) => setPayQuery(e.target.value)}
                  placeholder="Order ID, SSDUP-XXXX, TrxID, রিসিট, নাম বা ফোন"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm"
                />
              </div>
              <select
                value={payStatusFilter}
                onChange={(e) => setPayStatusFilter(e.target.value)}
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="ALL">সব অবস্থা (Status)</option>
                <option value="PENDING_VERIFICATION">যাচাই বাকি (Pending)</option>
                <option value="VERIFIED">অনুমোদিত (Approved)</option>
                <option value="REJECTED">বাতিল (Rejected)</option>
                <option value="REFUNDED">রিফান্ডকৃত (Refunded)</option>
                <option value="VOID">ভয়েড (Void)</option>
              </select>
              <select
                value={payMethodFilter}
                onChange={(e) => setPayMethodFilter(e.target.value)}
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="ALL">সব মাধ্যম (Method)</option>
                <option value="BKASH">বিকাশ (bKash)</option>
                <option value="NAGAD">নগদ (Nagad)</option>
                <option value="CASH">ক্যাশ (Cash)</option>
                <option value="ROCKET">রকেট</option>
                <option value="BANK">ব্যাংক</option>
              </select>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="date"
                  value={payDateFrom}
                  onChange={(e) => setPayDateFrom(e.target.value)}
                  aria-label="শুরুর তারিখ"
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-2 text-xs"
                />
                <input
                  type="date"
                  value={payDateTo}
                  onChange={(e) => setPayDateTo(e.target.value)}
                  aria-label="শেষ তারিখ"
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-2 text-xs"
                />
              </div>
            </div>
          </div>

          {/* Payment Entry Drawer with Automatic Order & Ticket ID Resolution */}
          {canEnterPayment && showPayEntry && (
            <div className="space-y-3 rounded-2xl border-2 border-blue-200 bg-blue-50/40 p-4 shadow-sm">
              <h3 className="text-sm font-bold text-[#1E3A8A]">
                অর্ডার থেকে স্বয়ংক্রিয় টিকিট আইডিসহ পেমেন্ট এন্ট্রি
              </h3>
              <form onSubmit={handleSearchOrders} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={orderSearchQ}
                  onChange={(e) => setOrderSearchQ(e.target.value)}
                  placeholder="ট্র্যাকিং কোড (ANV27-...), মোবাইল, নাম বা টিকিট কোড (SSDUP-...)"
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[44px] rounded-xl bg-[#1E3A8A] px-4 text-xs font-bold text-white"
                >
                  অর্ডার খুঁজুন
                </button>
              </form>

              {orderResults.length > 0 && !selectedOrder && (
                <div className="space-y-2">
                  {orderResults.slice(0, 6).map((ord) => (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => {
                        setSelectedOrder(ord);
                        setEntryAmount(String(ord.due_amount || 0));
                        setEntrySenderPhone(ord.primary_phone || "");
                      }}
                      className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 text-left text-xs hover:border-[#1E3A8A]"
                    >
                      <div>
                        <p className="font-mono font-bold text-[#1E3A8A]">
                          {ord.tracking_code} • {ord.participants[0]?.name} ({ord.building_name_bn})
                        </p>
                        <p className="mt-0.5 text-slate-600">
                          টিকিট ({toBengaliDigits(ord.participants.length)}টি):{" "}
                          {ord.participants
                            .map((pt) => pt.ticket_code || `SSDUP-${String(pt.ticket_serial).padStart(4, "0")}`)
                            .join(", ")}
                        </p>
                      </div>
                      <span className="font-bold text-[#B91C1C]">
                        বকেয়া: {formatBdt(ord.due_amount)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {selectedOrder && (
                <form
                  onSubmit={handleRecordPaymentSubmit}
                  className="space-y-3 rounded-xl border border-blue-200 bg-white p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2">
                    <div>
                      <p className="font-mono text-sm font-bold text-[#1E3A8A]">
                        অর্ডার: {selectedOrder.tracking_code} • {selectedOrder.building_name_bn}
                      </p>
                      <p className="text-xs text-slate-600">
                        মোট ফি: {formatBdt(selectedOrder.total_amount)} • পূর্বে অনুমোদিত:{" "}
                        {formatBdt(selectedOrder.paid_amount)} • বাকি:{" "}
                        <strong className="text-[#B91C1C]">
                          {formatBdt(selectedOrder.due_amount)}
                        </strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedOrder(null)}
                      className="min-h-[36px] rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-600"
                    >
                      অর্ডার পরিবর্তন
                    </button>
                  </div>

                  <div className="rounded-xl bg-emerald-50/70 p-2.5 text-xs">
                    <p className="mb-1 font-bold text-[#286B50]">
                      স্বয়ংক্রিয়ভাবে সংযুক্ত অংশগ্রহণকারী ও টিকিট নম্বর ({toBengaliDigits(selectedOrder.participants.length)}টি):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedOrder.participants.map((pt) => (
                        <span
                          key={pt.id}
                          className="rounded-lg border border-emerald-200 bg-white px-2 py-1 font-medium text-slate-800"
                        >
                          {pt.name} —{" "}
                          <strong className="font-mono text-[#1E3A8A]">
                            {pt.ticket_code || "টিকিট বরাদ্দ হয়নি"}
                          </strong>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <select
                      value={entryMethod}
                      onChange={(e) => setEntryMethod(e.target.value as PaymentMethod)}
                      className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="CASH">নগদ (CASH — তাৎক্ষণিক লেজার)</option>
                      <option value="BKASH_PRA">বিকাশ (bKash — যাচাই বাকি)</option>
                      <option value="NAGAD">নগদ ব্যাংকিং (Nagad)</option>
                      <option value="BANK">ব্যাংক</option>
                    </select>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={entryAmount}
                      onChange={(e) => setEntryAmount(e.target.value)}
                      placeholder="টাকার পরিমাণ (৳) *"
                      className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                    />
                    <input
                      type="date"
                      value={entryDate}
                      onChange={(e) => setEntryDate(e.target.value)}
                      className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                    />
                    {entryMethod !== "CASH" && entryMethod !== "SPONSORED" && (
                      <>
                        <input
                          type="tel"
                          value={entrySenderPhone}
                          onChange={(e) => setEntrySenderPhone(e.target.value)}
                          placeholder="প্রেরকের মোবাইল"
                          className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                        />
                        <input
                          type="text"
                          required
                          value={entryTrxId}
                          onChange={(e) => setEntryTrxId(e.target.value)}
                          placeholder="TrxID *"
                          className="min-h-[44px] rounded-xl border border-slate-300 px-3 font-mono text-sm uppercase"
                        />
                      </>
                    )}
                    <input
                      type="text"
                      value={entryRef}
                      onChange={(e) => setEntryRef(e.target.value)}
                      placeholder="রেফারেন্স (ঐচ্ছিক)"
                      className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                    />
                    <input
                      type="text"
                      value={entryNotes}
                      onChange={(e) => setEntryNotes(e.target.value)}
                      placeholder="মন্তব্য (ঐচ্ছিক)"
                      className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm sm:col-span-2"
                    />
                    <div>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={entryUploading}
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          setEntryUploading(true);
                          try {
                            const fd = new FormData();
                            fd.append("file", f);
                            const r = await fetch("/api/v1/payments/screenshot", {
                              method: "POST",
                              body: fd,
                            });
                            const j = await r.json();
                            if (r.ok && j?.url) setEntryScreenshot(j.url);
                          } finally {
                            setEntryUploading(false);
                          }
                        }}
                        className="block w-full rounded-xl border border-slate-300 p-2 text-xs"
                      />
                      {entryScreenshot && (
                        <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                          ✓ স্ক্রিনশট সংযুক্ত
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy || entryUploading}
                    className="min-h-[44px] rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    পেমেন্ট সংরক্ষণ করুন
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Filtered Payment List */}
          {filteredPayments.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
              নির্বাচিত ফিল্টারে কোনো পেমেন্ট লেনদেন পাওয়া যায়নি।
            </div>
          ) : (
            filteredPayments.map((pm) => {
              const stMeta = PAYMENT_STATUS_STYLE[pm.status] || {
                label: pm.status,
                cls: "bg-slate-100 text-slate-700",
              };
              const linked = pm.linked_tickets || [];
              return (
                <article
                  key={pm.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-[#1E3A8A]">
                          {pm.tracking_code}
                        </span>
                        <span className="text-sm font-bold text-slate-900">
                          • {pm.primary_name}
                        </span>
                        {pm.building_name_bn && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                            {pm.building_name_bn}
                          </span>
                        )}
                        {pm.receipt_no && (
                          <span className="rounded-md bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-bold text-[#1E3A8A]">
                            রিসিট: {pm.receipt_no}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        {getPaymentMethodLabelBn(pm.method)} • প্রেরক:{" "}
                        {pm.sender_phone || pm.primary_phone}
                        {pm.trx_id ? ` • TrxID: ${pm.trx_id}` : ""}
                        {pm.payment_date ? ` • তারিখ: ${pm.payment_date}` : ""}
                        {pm.submitted_by_name ? ` • জমাদানকারী: ${pm.submitted_by_name}` : ""}
                      </p>
                      {pm.payment_reference && (
                        <p className="mt-0.5 text-xs text-slate-500">
                          রেফারেন্স: {pm.payment_reference}
                        </p>
                      )}
                      {pm.needs_reconciliation && (
                        <div className="mt-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-950">
                          ⚠ ম্যানুয়াল রিকনসিলিয়েশন প্রয়োজন:{" "}
                          {pm.reconciliation_note ||
                            "টিকিট রিলিজ করা বুকিংয়ের সাথে সম্পৃক্ত পেমেন্ট।"}
                        </div>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-base font-bold text-[#B91C1C]">
                        জমাকৃত: {formatBdt(pm.amount)}
                      </p>
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${stMeta.cls}`}
                      >
                        {stMeta.label}
                      </span>
                    </div>
                  </div>

                  {/* Order Totals Summary */}
                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-slate-100 bg-[#FFFDF7] p-2.5 text-xs sm:grid-cols-4">
                    <div>
                      <span className="text-slate-500">মোট প্রদেয় ফি:</span>{" "}
                      <strong className="text-slate-900">
                        {formatBdt(pm.order_total_amount ?? pm.amount)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">পূর্বে অনুমোদিত:</span>{" "}
                      <strong className="text-emerald-700">
                        {formatBdt(pm.order_paid_amount ?? 0)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">অবশিষ্ট বকেয়া:</span>{" "}
                      <strong className="text-[#B91C1C]">
                        {formatBdt(pm.order_due_amount ?? 0)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">অর্ডার অবস্থা:</span>{" "}
                      <strong>
                        {pm.order_payment_status
                          ? getPaymentStatusLabelBn(pm.order_payment_status)
                          : "—"}
                      </strong>
                    </div>
                  </div>

                  {/* Automatic Linked Participants & Ticket IDs */}
                  <div className="mt-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-2.5 text-xs">
                    <p className="mb-1 flex items-center gap-1.5 font-bold text-[#286B50]">
                      <Ticket className="h-3.5 w-3.5" />
                      <span>
                        সংযুক্ত অংশগ্রহণকারী ও টিকিট নম্বর (
                        {toBengaliDigits(pm.ticket_count ?? linked.length)}টি টিকিট):
                      </span>
                    </p>
                    {linked.length === 0 ? (
                      <p className="text-amber-800">টিকিট বরাদ্দ হয়নি</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {linked.map((t) => (
                          <span
                            key={t.participant_id}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2 py-1 text-[11px]"
                          >
                            <span className="font-semibold text-slate-800">
                              {t.participant_name}
                            </span>
                            <span>—</span>
                            <span className="font-mono font-bold text-[#1E3A8A]">
                              {t.ticket_code ||
                                (t.ticket_serial > 0
                                  ? formatSerialBn(t.ticket_serial)
                                  : "টিকিট বরাদ্দ হয়নি")}
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Supporting Screenshot */}
                  {pm.screenshot_url && (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/50 px-3 py-2 text-xs">
                      <span className="text-amber-900">
                        সহায়ক স্ক্রিনশট সংযুক্ত (এটি চূড়ান্ত প্রমাণ নয় — অফিসিয়াল অ্যাপে যাচাই করুন)
                      </span>
                      <button
                        type="button"
                        onClick={() => setScreenshotModalUrl(pm.screenshot_url || null)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-white px-2.5 font-bold text-[#1E3A8A] ring-1 ring-amber-300"
                      >
                        <ImageIcon className="h-3.5 w-3.5" />
                        <span>স্ক্রিনশট দেখুন</span>
                      </button>
                    </div>
                  )}

                  {pm.rejection_reason && (
                    <p className="mt-2 rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-800">
                      কারণ: {pm.rejection_reason}
                    </p>
                  )}

                  {/* Verification Audit Trail */}
                  {pm.verification_history && pm.verification_history.length > 0 && (
                    <div className="mt-2 space-y-1 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                      {pm.verification_history.map((vh) => (
                        <p key={vh.id}>
                          <strong>{vh.decision}</strong> — {vh.verified_by_name} (
                          {new Date(vh.created_at).toLocaleString("bn-BD")})
                          {vh.reason ? ` • ${vh.reason}` : ""}
                        </p>
                      ))}
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap gap-2">
                    {canVerifyPayment && pm.status === "PENDING_VERIFICATION" && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setApproveTargetId(
                              approveTargetId === pm.id ? null : pm.id
                            );
                            setVerifyChecklist(EMPTY_CHECKLIST);
                            setRejectTargetId(null);
                          }}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>যাচাই ও অনুমোদন</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectTargetId(pm.id);
                            setApproveTargetId(null);
                          }}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-red-300 bg-white px-3.5 text-xs font-bold text-red-700 hover:bg-red-50"
                        >
                          <XCircle className="h-4 w-4" />
                          <span>বাতিল (Reject)</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setReceiptPayment(pm)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-[#1E3A8A] hover:bg-slate-50"
                    >
                      <Printer className="h-4 w-4" />
                      <span>পেমেন্ট রিসিট</span>
                    </button>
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

                  {/* 6-Checkbox Manual Verification Form */}
                  {approveTargetId === pm.id && (
                    <div className="mt-3 space-y-2.5 rounded-xl border border-emerald-300 bg-emerald-50/70 p-3.5">
                      <p className="text-xs font-bold text-emerald-950">
                        ম্যানুয়াল ভেরিফিকেশন চেকলিস্ট (৬টিই নিশ্চিত করে অনুমোদন করুন):
                      </p>
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {CHECKLIST_LABELS.map((item) => (
                          <label
                            key={item.key}
                            className="flex cursor-pointer items-center gap-2 rounded-lg bg-white px-2.5 py-2 text-xs font-medium text-slate-800 ring-1 ring-emerald-200"
                          >
                            <input
                              type="checkbox"
                              checked={verifyChecklist[item.key]}
                              onChange={(e) =>
                                setVerifyChecklist((prev) => ({
                                  ...prev,
                                  [item.key]: e.target.checked,
                                }))
                              }
                              className="h-4 w-4 accent-emerald-600"
                            />
                            <span>{item.label_bn}</span>
                          </label>
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          disabled={
                            busy || !Object.values(verifyChecklist).every(Boolean)
                          }
                          onClick={() => handleApproveVerify(pm.id)}
                          className="min-h-[44px] rounded-xl bg-emerald-700 px-4 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                        >
                          অনুমোদন নিশ্চিত করুন
                        </button>
                        <button
                          type="button"
                          onClick={() => setApproveTargetId(null)}
                          className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700"
                        >
                          বাতিল
                        </button>
                      </div>
                    </div>
                  )}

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
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: CASH LEDGER & HANDOVER */}
      {tab === "cash" && (() => {
        const myBalance = collectorBalances.find(
          (c) => c.collector_user_id === currentUserId
        );
        const expectedHandoverAmt = myBalance?.unreconciled_collected ?? 0;
        const parsedActualAmt = Number.parseInt(
          normalizeDigits(handoverAmount).replace(/[^0-9]/g, "") || "0",
          10
        );
        const liveVariance =
          handoverAmount.trim() && expectedHandoverAmt > 0
            ? parsedActualAmt - expectedHandoverAmt
            : 0;
        const visibleCashEntries =
          cashFilterCollector === "ALL"
            ? cashEntries
            : cashEntries.filter(
                (e) => e.collector_user_id === cashFilterCollector
              );

        return (
          <div className="space-y-4">
            {/* Collector Balances */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#1E3A8A]">
                  সংগ্রহকারী-ভিত্তিক নগদ হিসাব ও লেজার ব্যালেন্স
                </h2>
                {collectorBalances.length > 1 && (
                  <select
                    value={cashFilterCollector}
                    onChange={(e) => setCashFilterCollector(e.target.value)}
                    className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold"
                  >
                    <option value="ALL">সকল সংগ্রহকারী</option>
                    {collectorBalances.map((c) => (
                      <option key={c.collector_user_id} value={c.collector_user_id}>
                        {c.collector_name_bn}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {collectorBalances.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">
                  এখনো কোনো নগদ সংগ্রহ রেকর্ড হয়নি।
                </p>
              ) : (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {collectorBalances.map((c) => (
                    <div
                      key={c.collector_user_id}
                      className="rounded-xl border border-slate-200 bg-[#FFFDF7] p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-[#1E3A8A]">
                          {c.collector_name_bn}
                        </p>
                        {(c.unreconciled_count ?? 0) > 0 && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                            হ্যান্ডওভার বাকি: {toBengaliDigits(c.unreconciled_count ?? 0)}টি ({formatBdt(c.unreconciled_collected ?? 0)})
                          </span>
                        )}
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                        <span>প্রারম্ভিক: {formatBdt(c.opening_balance ?? 0)}</span>
                        <span>মোট আদায়: {formatBdt(c.total_collected)}</span>
                        <span>সমন্বয়: {formatBdt(c.approved_adjustments ?? 0)}</span>
                        <span className="text-emerald-700">
                          জমা (নিশ্চিত): {formatBdt(c.total_handed_over_confirmed)}
                        </span>
                        <span className="text-amber-800">
                          অপেক্ষমাণ: {formatBdt(c.pending_handover)}
                        </span>
                        <span className="font-bold text-[#B91C1C]">
                          হাতে / সমাপনী: {formatBdt(c.closing_balance ?? c.cash_in_hand)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Submit Handover Request */}
            {(canCashHandover || canEnterPayment) && (
              <form
                onSubmit={handleCreateHandover}
                className="space-y-3 rounded-2xl border border-amber-200 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-[#1E3A8A]">
                    <HandCoins className="h-4 w-4 text-[#D97706]" />
                    <span>কোষাধ্যক্ষের কাছে নগদ অর্থ হ্যান্ডওভার (ট্রান্সফার — নতুন আয় নয়)</span>
                  </h3>
                  <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-[#1E3A8A]">
                    আপনার অমীমাংসিত নগদ: {formatBdt(expectedHandoverAmt)}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    value={handoverTo}
                    onChange={(e) => setHandoverTo(e.target.value)}
                    placeholder="গ্রহণকারী / কোষাধ্যক্ষের নাম *"
                    className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={handoverAmount}
                    onChange={(e) => setHandoverAmount(e.target.value)}
                    placeholder={`প্রকৃত জমার পরিমাণ (প্রত্যাশিত ${expectedHandoverAmt}৳) *`}
                    className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                  <input
                    type="text"
                    value={handoverNotes}
                    onChange={(e) => setHandoverNotes(e.target.value)}
                    placeholder="মন্তব্য (ঐচ্ছিক)"
                    className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                  <input
                    type="date"
                    value={handoverPeriodStart}
                    onChange={(e) => setHandoverPeriodStart(e.target.value)}
                    aria-label="সংগ্রহ শুরুর তারিখ"
                    className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                  <input
                    type="date"
                    value={handoverPeriodEnd}
                    onChange={(e) => setHandoverPeriodEnd(e.target.value)}
                    aria-label="সংগ্রহ শেষ তারিখ"
                    className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                  <div>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={handoverDocUploading}
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setHandoverDocUploading(true);
                        try {
                          const fd = new FormData();
                          fd.append("file", f);
                          const r = await fetch("/api/v1/payments/screenshot", {
                            method: "POST",
                            body: fd,
                          });
                          const j = await r.json();
                          if (r.ok && j?.url) setHandoverDocUrl(j.url);
                        } finally {
                          setHandoverDocUploading(false);
                        }
                      }}
                      className="block w-full rounded-xl border border-slate-300 p-2 text-xs"
                    />
                    {handoverDocUrl && (
                      <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                        ✓ ডকুমেন্ট সংযুক্ত
                      </p>
                    )}
                  </div>
                </div>

                {liveVariance !== 0 && (
                  <div className="space-y-2 rounded-xl border border-red-200 bg-red-50/70 p-3 text-xs">
                    <p className="font-bold text-[#B91C1C]">
                      পার্থক্য শনাক্ত:{" "}
                      {liveVariance < 0
                        ? `ঘাটতি (Shortage) ${formatBdt(Math.abs(liveVariance))}`
                        : `অতিরিক্ত (Excess) ${formatBdt(liveVariance)}`}
                    </p>
                    <input
                      type="text"
                      required
                      value={handoverVarianceReason}
                      onChange={(e) => setHandoverVarianceReason(e.target.value)}
                      placeholder="ঘাটতি বা অতিরিক্ত থাকার কারণ লিখুন (বাধ্যতামূলক) *"
                      className="min-h-[44px] w-full rounded-xl border border-red-300 bg-white px-3 text-sm"
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={busy || handoverDocUploading || expectedHandoverAmt <= 0}
                    className="min-h-[44px] rounded-xl bg-[#1E3A8A] px-4 text-xs font-bold text-white disabled:opacity-50"
                  >
                    হ্যান্ডওভার জমা অনুরোধ পাঠান
                  </button>
                  {expectedHandoverAmt > 0 && !handoverAmount && (
                    <button
                      type="button"
                      onClick={() => setHandoverAmount(String(expectedHandoverAmt))}
                      className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-xs font-semibold text-[#1E3A8A]"
                    >
                      পূর্ণ {formatBdt(expectedHandoverAmt)} বসান
                    </button>
                  )}
                </div>
              </form>
            )}

            {/* Cash Adjustment Form (Hishab / Super Admin) */}
            {(isSuperAdmin || canCashHandover) && collectorBalances.length > 0 && (
              <form
                onSubmit={handleCreateAdjustment}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <h3 className="text-sm font-bold text-[#1E3A8A]">
                  অনুমোদিত ক্যাশ লেজার সমন্বয় (Adjustment)
                </h3>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <select
                    required
                    value={adjCollectorId}
                    onChange={(e) => setAdjCollectorId(e.target.value)}
                    className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="">সংগ্রহকারী নির্বাচন করুন *</option>
                    {collectorBalances.map((c) => (
                      <option key={c.collector_user_id} value={c.collector_user_id}>
                        {c.collector_name_bn}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={adjAmount}
                    onChange={(e) => setAdjAmount(e.target.value)}
                    placeholder="পরিমাণ (+ বা - যেমন: -100 বা 200) *"
                    className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                  <input
                    type="text"
                    required
                    value={adjNotes}
                    onChange={(e) => setAdjNotes(e.target.value)}
                    placeholder="সমন্বয়ের কারণ (কমপক্ষে ৩ অক্ষর) *"
                    className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[44px] rounded-xl bg-slate-800 px-4 text-xs font-bold text-white"
                >
                  সমন্বয় রেকর্ড করুন
                </button>
              </form>
            )}

            {/* Handovers List */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="text-sm font-bold text-[#1E3A8A]">
                ক্যাশ হ্যান্ডওভার ও রিকনসিলিয়েশন ইতিহাস
              </h3>
              {handovers.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">
                  কোনো হ্যান্ডওভার রেকর্ড নেই।
                </p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {handovers.map((h) => {
                    const variance = h.variance_amount ?? 0;
                    const canConfirmThis =
                      (isSuperAdmin || canCashHandover) &&
                      h.status === "PENDING" &&
                      (isSuperAdmin || h.from_user_id !== currentUserId);
                    return (
                      <div
                        key={h.id}
                        className="rounded-xl border border-slate-200 bg-[#FFFDF7] p-3.5 text-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-slate-900">
                              {h.handover_code && (
                                <span className="mr-1.5 rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[11px] text-[#1E3A8A]">
                                  {h.handover_code}
                                </span>
                              )}
                              {h.from_name_bn} → {h.to_name_bn}
                            </p>
                            <p className="mt-1 text-slate-600">
                              প্রত্যাশিত: {formatBdt(h.expected_amount ?? h.amount)} •{" "}
                              প্রকৃত জমা: <strong className="text-[#1E3A8A]">{formatBdt(h.amount)}</strong>
                              {variance !== 0 && (
                                <span className="ml-1.5 font-bold text-[#B91C1C]">
                                  • পার্থক্য ({variance < 0 ? "ঘাটতি" : "অতিরিক্ত"}):{" "}
                                  {formatBdt(Math.abs(variance))}
                                </span>
                              )}
                            </p>
                            {(h.period_start || h.period_end) && (
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                সংগ্রহ সময়কাল: {h.period_start || "—"} থেকে {h.period_end || "—"}
                              </p>
                            )}
                            {h.variance_reason && (
                              <p className="mt-1 text-[11px] font-semibold text-red-700">
                                পার্থক্যের কারণ: {h.variance_reason}
                              </p>
                            )}
                            {h.linked_tickets_summary && h.linked_tickets_summary.length > 0 && (
                              <p className="mt-1 text-[11px] text-[#286B50]">
                                সংযুক্ত টিকিট ({toBengaliDigits(h.linked_tickets_summary.length)}টি):{" "}
                                <span className="font-mono">
                                  {h.linked_tickets_summary.join(", ")}
                                </span>
                              </p>
                            )}
                            <p className="mt-0.5 text-slate-600">
                              {h.notes || "—"}
                              {h.confirmed_by_name
                                ? ` • নিশ্চিতকারী: ${h.confirmed_by_name} (${new Date(
                                    h.confirmed_at || h.created_at
                                  ).toLocaleString("bn-BD")})`
                                : ""}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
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
                            {h.supporting_doc_url && (
                              <button
                                type="button"
                                onClick={() =>
                                  setScreenshotModalUrl(h.supporting_doc_url || null)
                                }
                                className="min-h-[38px] rounded-xl border border-amber-300 bg-white px-2.5 font-semibold text-amber-900"
                              >
                                ডকুমেন্ট
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setReceiptHandover(h)}
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 font-bold text-[#1E3A8A]"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              <span>রিসিট</span>
                            </button>
                            {canConfirmThis && (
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
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Ledger Entries with Linked Ticket IDs & Reconciliation Status */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="text-sm font-bold text-[#1E3A8A]">
                নগদ সংগ্রহ ও লেজার এন্ট্রি ({toBengaliDigits(visibleCashEntries.length)}টি)
              </h3>
              {visibleCashEntries.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">কোনো লেজার এন্ট্রি নেই।</p>
              ) : (
                <div className="mt-3 space-y-2 text-xs">
                  {visibleCashEntries.map((e) => (
                    <div
                      key={e.id}
                      className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-slate-100 bg-[#FFFDF7] p-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {e.receipt_no && (
                            <span className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#1E3A8A]">
                              {e.receipt_no}
                            </span>
                          )}
                          <span className="font-bold text-slate-900">
                            {e.collector_name_bn}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                            {e.entry_type}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              e.handover_id
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-900"
                            }`}
                          >
                            {e.handover_id ? "হ্যান্ডওভার সম্পন্ন" : "হ্যান্ডওভার বাকি"}
                          </span>
                        </div>
                        <p className="text-slate-700">
                          {e.tracking_code ? `${e.tracking_code} • ` : ""}
                          {e.primary_name ? `${e.primary_name} ` : ""}
                          {e.building_name_bn && e.building_name_bn !== "—"
                            ? `(${e.building_name_bn}) • `
                            : ""}
                          {e.notes}
                        </p>
                        {e.linked_tickets && e.linked_tickets.length > 0 && (
                          <p className="text-[11px] font-medium text-[#286B50]">
                            টিকিট ({toBengaliDigits(e.linked_tickets.length)}টি):{" "}
                            <span className="font-mono">
                              {e.linked_tickets
                                .map((t) => t.ticket_code || "টিকিট বরাদ্দ হয়নি")
                                .join(", ")}
                            </span>
                          </p>
                        )}
                        <p className="text-[11px] text-slate-500">
                          তারিখ: {e.collection_date || e.created_at.slice(0, 10)} •{" "}
                          {new Date(e.created_at).toLocaleTimeString("bn-BD")}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-sm font-bold ${
                            e.amount < 0 ? "text-red-700" : "text-emerald-700"
                          }`}
                        >
                          {e.amount < 0 ? "-" : "+"}
                          {formatBdt(Math.abs(e.amount))}
                        </span>
                        <button
                          type="button"
                          onClick={() => setReceiptCashEntry(e)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-bold text-[#1E3A8A]"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          <span>রিসিট</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* TAB 0: FINANCIAL DASHBOARD ANALYTICS */}
      {tab === "analytics" && canFinanceDashboard && (
        <FinancialDashboardTab logoSrc={logoSrc} />
      )}

      {/* TAB 3: DONATIONS */}
      {tab === "donations" && (
        <DonationsTab
          donations={donations}
          canCreate={canDonations}
          canVerify={canVerifyPayment || canDonations}
          isSuperAdmin={isSuperAdmin}
          busy={busy}
          setBusy={setBusy}
          setError={setError}
          onRefresh={loadAll}
          onPreviewImage={setScreenshotModalUrl}
        />
      )}

      {/* TAB 3B: SPONSORSHIPS */}
      {tab === "sponsorships" && (
        <SponsorshipsTab
          sponsorships={sponsorships}
          canCreate={canDonations}
          canRecordPayment={canDonations || canEnterPayment}
          canVerify={canVerifyPayment || canDonations}
          isSuperAdmin={isSuperAdmin}
          busy={busy}
          setBusy={setBusy}
          setError={setError}
          onRefresh={loadAll}
          onPreviewImage={setScreenshotModalUrl}
        />
      )}

      {/* TAB 4: EXPENSES & APPROVAL */}
      {tab === "expenses" && (
        <ExpensesTab
          expenses={expenses}
          categories={expenseCategories}
          currentUserId={currentUserId}
          allowSelfApproval={Boolean(
            financialSettings?.allow_self_expense_approval
          )}
          canCreate={canExpenses}
          canApprove={canExpenses}
          isSuperAdmin={isSuperAdmin}
          busy={busy}
          setBusy={setBusy}
          setError={setError}
          onRefresh={loadAll}
          onPreviewImage={setScreenshotModalUrl}
        />
      )}

      {/* TAB 5: CONSOLIDATED INCOME & OTHER INCOMES */}
      {tab === "income" && (
        <ConsolidatedIncomeTab
          items={consolidatedItems}
          summary={consolidatedSummary}
          otherIncomes={otherIncomes}
          canAddOtherIncome={canFinanceDashboard || canDonations}
          canVerify={canVerifyPayment || canDonations}
          isSuperAdmin={isSuperAdmin}
          busy={busy}
          setBusy={setBusy}
          setError={setError}
          onRefresh={loadAll}
        />
      )}

      {/* TAB 6: INCOME & EXPENSE RECONCILIATION */}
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
            <div className="flex justify-between border-b border-slate-100 pb-2 text-emerald-700">
              <span>যাচাইকৃত অনুদান (টিকিট ও স্পন্সরশিপ থেকে পৃথক)</span>
              <strong>
                {formatBdt(
                  dashboard.financial_summary.total_donations_only ??
                    dashboard.financial_summary.total_donations
                )}
              </strong>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2 text-[#D97706]">
              <span>
                স্পন্সরশিপ প্রাপ্ত (প্রতিশ্রুত:{" "}
                {formatBdt(
                  dashboard.financial_summary.total_sponsorship_committed || 0
                )}{" "}
                • বাকি:{" "}
                {formatBdt(
                  dashboard.financial_summary.total_sponsorship_outstanding || 0
                )}
                )
              </span>
              <strong>
                {formatBdt(
                  dashboard.financial_summary.total_sponsorship_received || 0
                )}
              </strong>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2 text-purple-700">
              <span>অন্যান্য যাচাইকৃত আয়</span>
              <strong>
                {formatBdt(dashboard.financial_summary.total_other_income || 0)}
              </strong>
            </div>
            <div className="flex justify-between border-b border-slate-200 pb-2 font-bold text-[#1E3A8A]">
              <span>মোট যাচাইকৃত আয় (Gross Verified Income)</span>
              <strong>
                {formatBdt(
                  dashboard.financial_summary.total_gross_income ??
                    dashboard.financial_summary.total_ticket_collected +
                      dashboard.financial_summary.total_donations
                )}
              </strong>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2 text-[#B91C1C]">
              <span>
                মোট অনুমোদিত খরচ (অপেক্ষমাণ{" "}
                {toBengaliDigits(
                  dashboard.financial_summary.total_pending_expenses_count || 0
                )}{" "}
                টি ={" "}
                {formatBdt(
                  dashboard.financial_summary.total_pending_expenses_amount || 0
                )}
                )
              </span>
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

      {/* TAB 7: PAYMENT METHOD MASTER DATA */}
      {tab === "payment-methods" && allowSettingsTab && (
        <PaymentMethodMasterTab isSuperAdmin={isSuperAdmin} />
      )}

      {/* TAB 8: FINANCIAL SETTINGS & EXPENSE CATEGORIES */}
      {tab === "settings" && allowSettingsTab && financialSettings && (
        <FinancialSettingsTab
          settings={financialSettings}
          categories={expenseCategories}
          busy={busy}
          setBusy={setBusy}
          setError={setError}
          onRefresh={loadAll}
        />
      )}
      {/* Printable Payment Receipt Modal */}
      {receiptPayment && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="পেমেন্ট রিসিট"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:static print:bg-white print:p-0"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl print:max-h-none print:shadow-none">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 print:hidden">
              <h3 className="text-base font-bold text-[#1E3A8A]">
                অফিসিয়াল পেমেন্ট রিসিট
              </h3>
              <button
                type="button"
                onClick={() => setReceiptPayment(null)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs text-slate-800">
              <div className="rounded-xl bg-[#1E3A8A] p-3.5 text-center text-white">
                <p className="text-xs text-amber-300">
                  সবুজবাগ সার্বজনীন দুর্গাপূজা উদযাপন পরিষদ (SSDuP)
                </p>
                <p className="mt-0.5 text-base font-bold">
                  সার্বজনীন আনন্দ ভ্রমণ ২০২৭ — পেমেন্ট রিসিট
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-[#FFFDF7] p-3">
                <p>
                  রিসিট নং:{" "}
                  <strong className="font-mono">
                    {receiptPayment.receipt_no || receiptPayment.id.slice(0, 8)}
                  </strong>
                </p>
                <p>
                  তারিখ:{" "}
                  <strong>
                    {receiptPayment.payment_date ||
                      receiptPayment.created_at.slice(0, 10)}
                  </strong>
                </p>
                <p>
                  অর্ডার আইডি:{" "}
                  <strong className="font-mono">
                    {receiptPayment.tracking_code}
                  </strong>
                </p>
                <p>
                  বিল্ডিং / বাসা:{" "}
                  <strong>{receiptPayment.building_name_bn || "—"}</strong>
                </p>
                <p>
                  পেমেন্ট মাধ্যম:{" "}
                  <strong>
                    {getPaymentMethodLabelBn(receiptPayment.method)}
                  </strong>
                </p>
                <p>
                  TrxID:{" "}
                  <strong className="font-mono">
                    {receiptPayment.trx_id || "—"}
                  </strong>
                </p>
                <p>
                  জমাকৃত টাকা:{" "}
                  <strong className="text-[#B91C1C]">
                    {formatBdt(receiptPayment.amount)}
                  </strong>
                </p>
                <p>
                  অবস্থা: <strong>{receiptPayment.status}</strong>
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 p-3">
                <p className="mb-1.5 font-bold text-[#1E3A8A]">
                  সংযুক্ত অংশগ্রহণকারী ও টিকিট নম্বরসমূহ:
                </p>
                {(receiptPayment.linked_tickets || []).length === 0 ? (
                  <p className="text-slate-600">টিকিট বরাদ্দ হয়নি</p>
                ) : (
                  <ul className="space-y-1">
                    {(receiptPayment.linked_tickets || []).map((t) => (
                      <li key={t.participant_id} className="flex justify-between">
                        <span>{t.participant_name}</span>
                        <strong className="font-mono text-[#286B50]">
                          {t.ticket_code ||
                            (t.ticket_serial > 0
                              ? formatSerialBn(t.ticket_serial)
                              : "টিকিট বরাদ্দ হয়নি")}
                        </strong>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                <p>জমাদানকারী: {receiptPayment.submitted_by_name || "—"}</p>
                <p>যাচাইকারী: {receiptPayment.verified_by_name || "অপেক্ষমাণ"}</p>
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 text-xs font-bold text-white"
              >
                <Printer className="h-4 w-4" />
                <span>রিসিট প্রিন্ট করুন</span>
              </button>
              <button
                type="button"
                onClick={() => setReceiptPayment(null)}
                className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-xs font-bold text-slate-700"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Cash Receipt & Handover Receipt Modals */}
      {receiptCashEntry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="নগদ সংগ্রহ রিসিট"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:static print:bg-white print:p-0"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl print:max-h-none print:shadow-none">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 print:hidden">
              <h3 className="text-base font-bold text-[#1E3A8A]">
                নগদ সংগ্রহ রিসিট (Cash Receipt)
              </h3>
              <button
                type="button"
                onClick={() => setReceiptCashEntry(null)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs text-slate-800">
              <div className="rounded-xl bg-[#286B50] p-3.5 text-center text-white">
                <p className="text-xs text-[#F5C65D]">সার্বজনীন আনন্দ ভ্রমণ ২০২৭ • SSDuP</p>
                <p className="mt-0.5 text-base font-bold">নগদ সংগ্রহ রিসিট</p>
              </div>
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-[#FFFDF7] p-3">
                <p>রিসিট নং: <strong className="font-mono">{receiptCashEntry.receipt_no || receiptCashEntry.id.slice(0, 8)}</strong></p>
                <p>তারিখ: <strong>{receiptCashEntry.collection_date || receiptCashEntry.created_at.slice(0, 10)}</strong></p>
                <p>সংগ্রহকারী: <strong>{receiptCashEntry.collector_name_bn}</strong></p>
                <p>অর্ডার আইডি: <strong className="font-mono">{receiptCashEntry.tracking_code || "—"}</strong></p>
                <p>পরিমাণ: <strong className="text-[#B91C1C]">{formatBdt(receiptCashEntry.amount)}</strong></p>
                <p>হ্যান্ডওভার: <strong>{receiptCashEntry.handover_id ? "সম্পন্ন" : "বাকি"}</strong></p>
              </div>
              {receiptCashEntry.linked_tickets && receiptCashEntry.linked_tickets.length > 0 && (
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="mb-1 font-bold text-[#1E3A8A]">সংযুক্ত অংশগ্রহণকারী ও টিকিট:</p>
                  <ul className="space-y-1">
                    {receiptCashEntry.linked_tickets.map((t) => (
                      <li key={t.participant_id} className="flex justify-between">
                        <span>{t.participant_name}</span>
                        <strong className="font-mono text-[#286B50]">{t.ticket_code || "টিকিট বরাদ্দ হয়নি"}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="text-[11px] text-slate-600">মন্তব্য: {receiptCashEntry.notes || "—"}</p>
            </div>
            <div className="mt-4 flex justify-end gap-2 print:hidden">
              <button type="button" onClick={() => window.print()} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 text-xs font-bold text-white">
                <Printer className="h-4 w-4" /><span>প্রিন্ট করুন</span>
              </button>
              <button type="button" onClick={() => setReceiptCashEntry(null)} className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-xs font-bold text-slate-700">বন্ধ করুন</button>
            </div>
          </div>
        </div>
      )}

      {receiptHandover && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ক্যাশ হ্যান্ডওভার রিসিট"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:static print:bg-white print:p-0"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl print:max-h-none print:shadow-none">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 print:hidden">
              <h3 className="text-base font-bold text-[#1E3A8A]">ক্যাশ হ্যান্ডওভার রিসিট</h3>
              <button
                type="button"
                onClick={() => setReceiptHandover(null)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs text-slate-800">
              <div className="rounded-xl bg-[#1E3A8A] p-3.5 text-center text-white">
                <p className="text-xs text-amber-300">সার্বজনীন আনন্দ ভ্রমণ ২০২৭ • SSDuP</p>
                <p className="mt-0.5 text-base font-bold">ক্যাশ হ্যান্ডওভার স্লিপ</p>
              </div>
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-[#FFFDF7] p-3">
                <p>হ্যান্ডওভার নং: <strong className="font-mono">{receiptHandover.handover_code || receiptHandover.id.slice(0, 8)}</strong></p>
                <p>অবস্থা: <strong>{receiptHandover.status}</strong></p>
                <p>জমাদানকারী: <strong>{receiptHandover.from_name_bn}</strong></p>
                <p>গ্রহণকারী: <strong>{receiptHandover.to_name_bn}</strong></p>
                <p>প্রত্যাশিত টাকা: <strong>{formatBdt(receiptHandover.expected_amount ?? receiptHandover.amount)}</strong></p>
                <p>প্রকৃত জমা: <strong className="text-[#1E3A8A]">{formatBdt(receiptHandover.amount)}</strong></p>
                <p>পার্থক্য: <strong className="text-[#B91C1C]">{formatBdt(receiptHandover.variance_amount ?? 0)}</strong></p>
                <p>নিশ্চিতকারী: <strong>{receiptHandover.confirmed_by_name || "অপেক্ষমাণ"}</strong></p>
              </div>
              {receiptHandover.variance_reason && (
                <p className="rounded-lg bg-red-50 p-2 text-red-800">পার্থক্যের কারণ: {receiptHandover.variance_reason}</p>
              )}
              {receiptHandover.linked_tickets_summary && receiptHandover.linked_tickets_summary.length > 0 && (
                <p className="rounded-lg bg-emerald-50 p-2 text-[#286B50]">
                  সংযুক্ত টিকিট ({toBengaliDigits(receiptHandover.linked_tickets_summary.length)}টি):{" "}
                  <span className="font-mono">{receiptHandover.linked_tickets_summary.join(", ")}</span>
                </p>
              )}
            </div>
            <div className="mt-4 flex justify-end gap-2 print:hidden">
              <button type="button" onClick={() => window.print()} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 text-xs font-bold text-white">
                <Printer className="h-4 w-4" /><span>প্রিন্ট করুন</span>
              </button>
              <button type="button" onClick={() => setReceiptHandover(null)} className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-xs font-bold text-slate-700">বন্ধ করুন</button>
            </div>
          </div>
        </div>
      )}

      {/* Screenshot Lightbox Modal */}
      {screenshotModalUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="পেমেন্ট স্ক্রিনশট"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="relative max-h-[90vh] w-full max-w-xl rounded-2xl bg-white p-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-bold text-amber-900">
                সহায়ক পেমেন্ট স্ক্রিনশট (যাচাইয়ের আগে অফিসিয়াল অ্যাপে নিশ্চিত হন)
              </p>
              <button
                type="button"
                onClick={() => setScreenshotModalUrl(null)}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={screenshotModalUrl}
              alt="Payment screenshot evidence"
              className="max-h-[75vh] w-full rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
