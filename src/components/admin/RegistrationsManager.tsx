"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Building2,
  Camera,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Search,
  Ticket,
  Trash2,
  UserCircle2,
  X,
  XCircle,
} from "lucide-react";
import {
  formatBdt,
  formatDhakaDateTimeBn,
  formatSerialBn,
  getBookingStatusLabelBn,
  getCanonicalChannelLabelBn,
  getPaymentMethodLabelBn,
  getPaymentStatusLabelBn,
  getRegistrationStatusLabelBn,
  normalizeDigits,
  toBengaliDigits,
} from "@/lib/bengali";
import type {
  AdminRegistrationRecord,
  BuildingSummaryReportRow,
} from "@/types/admin";
import type { BuildingOption, PaymentMethod } from "@/types/picnic";

function escapeCsvCell(value: string | number): string {
  const s = String(value ?? "");
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function downloadCsvFile(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  if (typeof document === "undefined") return;
  const csvLines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((r) => r.map(escapeCsvCell).join(",")),
  ];
  // UTF-8 BOM ensures Excel/Google Sheets open Bengali text cleanly
  const blob = new Blob(["\uFEFF" + csvLines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

interface RegistrationsManagerProps {
  canEditRegistration: boolean;
  canCancelTicket: boolean;
  canVoidRegistration: boolean;
  canEnterPayment: boolean;
  canSeeFinance: boolean;
}

export function RegistrationsManager({
  canEditRegistration,
  canCancelTicket,
  canVoidRegistration,
  canEnterPayment,
  canSeeFinance,
}: RegistrationsManagerProps) {
  const [items, setItems] = useState<AdminRegistrationRecord[]>([]);
  const [buildings, setBuildings] = useState<BuildingOption[]>([]);
  const [buildingReport, setBuildingReport] = useState<BuildingSummaryReportRow[]>([]);
  const [showBuildingReport, setShowBuildingReport] = useState(true);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [channel, setChannel] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [buildingFilter, setBuildingFilter] = useState("ALL");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState("ALL");
  const [photoFilter, setPhotoFilter] = useState("ALL");

  // Building management modal state
  const [buildingModalOpen, setBuildingModalOpen] = useState(false);
  const [newBuildingName, setNewBuildingName] = useState("");
  const [editingBuildingId, setEditingBuildingId] = useState<string | null>(null);
  const [editingBuildingName, setEditingBuildingName] = useState("");
  const [buildingError, setBuildingError] = useState<string | null>(null);

  const [activePayRegId, setActivePayRegId] = useState<string | null>(null);
  const [payMethod, setPayMethod] = useState<PaymentMethod>("CASH");
  const [payAmount, setPayAmount] = useState("");
  const [payTrxId, setPayTrxId] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  const [voidTargetId, setVoidTargetId] = useState<string | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voidActionType, setVoidActionType] = useState<"REJECTED" | "VOID">(
    "REJECTED"
  );

  const loadBuildingsAndReport = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/admin/buildings");
      if (!res.ok) return;
      const data = await res.json();
      setBuildings(data.buildings || []);
      setBuildingReport(data.report || []);
    } catch {
      // Non-blocking fallback
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (channel !== "ALL") params.set("channel", channel);
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (buildingFilter !== "ALL") params.set("building_id", buildingFilter);
      if (photoFilter !== "ALL") params.set("photo_status", photoFilter);
      if (canSeeFinance && paymentStatusFilter !== "ALL") {
        params.set("payment_status", paymentStatusFilter);
      }

      const [regRes] = await Promise.all([
        fetch(`/api/v1/admin/registrations?${params.toString()}`),
        loadBuildingsAndReport(),
      ]);
      const data = await regRes.json();
      if (!regRes.ok) {
        setError(data?.message_bn || "তালিকা লোড করা যায়নি।");
        return;
      }
      setItems(data.registrations || []);
    } catch {
      setError("তালিকা লোড করতে নেটওয়ার্ক সমস্যা হয়েছে।");
    } finally {
      setLoading(false);
    }
  }, [
    query,
    channel,
    statusFilter,
    buildingFilter,
    photoFilter,
    paymentStatusFilter,
    canSeeFinance,
    loadBuildingsAndReport,
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadData]);

  async function handleConfirmStatus(regId: string) {
    setActionBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/registrations/${regId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "CONFIRMED" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "আপডেট করা যায়নি।");
        return;
      }
      await loadData();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSubmitRejectOrVoid(e: React.FormEvent) {
    e.preventDefault();
    if (!voidTargetId) return;
    setActionBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/admin/registrations/${voidTargetId}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: voidActionType,
            reason: voidReason,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "অবস্থা পরিবর্তন করা যায়নি।");
        return;
      }
      setVoidTargetId(null);
      setVoidReason("");
      await loadData();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleModeratePhoto(
    participantId: string,
    action: "APPROVE" | "REJECT" | "REMOVE"
  ) {
    let reason = "";
    if (action === "REJECT") {
      const promptInput = window.prompt(
        "ছবি বাতিলের কারণ লিখুন (ঐচ্ছিক):",
        "স্পষ্ট মুখাবয়বসহ ছবি পুনরায় আপলোড করুন।"
      );
      if (promptInput === null) return;
      reason = promptInput;
    }

    setActionBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/admin/participants/${participantId}/photo`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, reason }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "ছবির অবস্থা হালনাগাদ করা যায়নি।");
        return;
      }
      await loadData();
    } catch {
      setError("ছবি অনুমোদনের সময় নেটওয়ার্ক ত্রুটি হয়েছে।");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!activePayRegId) return;
    setActionBusy(true);
    setError(null);
    try {
      const parsedAmount = Number.parseInt(
        normalizeDigits(payAmount).replace(/[^0-9]/g, "") || "0",
        10
      );
      const res = await fetch("/api/v1/admin/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registration_id: activePayRegId,
          method: payMethod,
          amount: parsedAmount,
          trx_id: payTrxId,
          notes: payNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "পেমেন্ট জমা দেওয়া যায়নি।");
        return;
      }
      setActivePayRegId(null);
      setPayAmount("");
      setPayTrxId("");
      setPayNotes("");
      await loadData();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleAddBuilding(e: React.FormEvent) {
    e.preventDefault();
    if (!newBuildingName.trim()) return;
    setActionBusy(true);
    setBuildingError(null);
    try {
      const res = await fetch("/api/v1/admin/buildings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name_bn: newBuildingName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBuildingError(data?.message_bn || "বিল্ডিং যুক্ত করা যায়নি।");
        return;
      }
      setNewBuildingName("");
      await loadData();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSaveBuildingRename(id: string) {
    if (!editingBuildingName.trim()) return;
    setActionBusy(true);
    setBuildingError(null);
    try {
      const res = await fetch("/api/v1/admin/buildings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, name_bn: editingBuildingName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBuildingError(data?.message_bn || "নাম পরিবর্তন করা যায়নি।");
        return;
      }
      setEditingBuildingId(null);
      setEditingBuildingName("");
      await loadData();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleToggleBuildingActive(b: BuildingOption) {
    setActionBusy(true);
    setBuildingError(null);
    try {
      const res = await fetch("/api/v1/admin/buildings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: b.id, is_active: !b.is_active }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBuildingError(data?.message_bn || "অবস্থা পরিবর্তন করা যায়নি।");
        return;
      }
      await loadData();
    } finally {
      setActionBusy(false);
    }
  }

  function handleExportBuildingSummaryCsv() {
    const headers = canSeeFinance
      ? [
          "বিল্ডিং / বাসার নাম",
          "মোট পরিবার",
          "মোট অংশগ্রহণকারী",
          "পরিশোধিত সদস্য",
          "অপেক্ষমাণ/বকেয়া সদস্য",
        ]
      : ["বিল্ডিং / বাসার নাম", "মোট পরিবার", "মোট অংশগ্রহণকারী"];

    const rows = buildingReport.map((r) =>
      canSeeFinance
        ? [
            r.building_name_bn,
            r.total_families,
            r.total_participants,
            r.paid_participants,
            r.pending_participants,
          ]
        : [r.building_name_bn, r.total_families, r.total_participants]
    );

    downloadCsvFile("building-summary-report.csv", headers, rows);
  }

  function handleExportFilteredRegistrationsCsv() {
    const headers = canSeeFinance
      ? [
          "ট্র্যাকিং কোড",
          "বিল্ডিং / বাসার নাম",
          "অংশগ্রহণকারীর নাম",
          "সিরিয়াল নং",
          "ফোন",
          "বয়স ক্যাটাগরি",
          "খাবার",
          "চ্যানেল",
          "নিবন্ধন অবস্থা",
          "পেমেন্ট অবস্থা",
          "পরিবার মোট ফি",
          "জমা",
          "বকেয়া",
        ]
      : [
          "ট্র্যাকিং কোড",
          "বিল্ডিং / বাসার নাম",
          "অংশগ্রহণকারীর নাম",
          "সিরিয়াল নং",
          "ফোন",
          "বয়স ক্যাটাগরি",
          "খাবার",
          "চ্যানেল",
          "নিবন্ধন অবস্থা",
        ];

    const rows: Array<Array<string | number>> = [];
    for (const reg of items) {
      for (const p of reg.participants) {
        rows.push(
          canSeeFinance
            ? [
                reg.tracking_code,
                reg.building_name_bn,
                p.name,
                String(p.ticket_serial).padStart(3, "0"),
                reg.primary_phone,
                p.age_category_label_bn,
                p.food_preference,
                getCanonicalChannelLabelBn(reg.channel),
                getRegistrationStatusLabelBn(reg.registration_status),
                getPaymentStatusLabelBn(reg.payment_status),
                reg.total_amount,
                reg.paid_amount,
                reg.due_amount,
              ]
            : [
                reg.tracking_code,
                reg.building_name_bn,
                p.name,
                String(p.ticket_serial).padStart(3, "0"),
                reg.primary_phone,
                p.age_category_label_bn,
                p.food_preference,
                getCanonicalChannelLabelBn(reg.channel),
                getRegistrationStatusLabelBn(reg.registration_status),
              ]
        );
      }
    }

    downloadCsvFile("building-registrations.csv", headers, rows);
  }

  return (
    <div className="space-y-4">
      {/* Building-Wise Summary Report & Management Card */}
      <section className="rounded-2xl border border-[#78A98B]/50 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            aria-expanded={showBuildingReport}
            onClick={() => setShowBuildingReport((prev) => !prev)}
            className="inline-flex min-h-[44px] items-center gap-2 text-left text-base font-bold text-[#286B50]"
          >
            <Building2 className="h-5 w-5 shrink-0" />
            <span>বিল্ডিং-ভিত্তিক সারসংক্ষেপ রিপোর্ট</span>
            <ChevronDown
              className={`h-4 w-4 transition-transform ${
                showBuildingReport ? "rotate-180" : ""
              }`}
            />
          </button>

          <div className="flex flex-wrap gap-2">
            {canEditRegistration && (
              <button
                type="button"
                onClick={() => {
                  setBuildingError(null);
                  setBuildingModalOpen(true);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#286B50] px-3.5 text-xs font-bold text-white hover:bg-[#1E533E]"
              >
                <Plus className="h-4 w-4" />
                <span>বিল্ডিং পরিচালনা</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportBuildingSummaryCsv}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#286B50]/35 bg-[#DFF0E3]/60 px-3.5 text-xs font-bold text-[#286B50] hover:bg-[#DFF0E3]"
            >
              <Download className="h-4 w-4" />
              <span>রিপোর্ট এক্সপোর্ট (CSV)</span>
            </button>
            <button
              type="button"
              onClick={handleExportFilteredRegistrationsCsv}
              disabled={items.length === 0}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              <span>ফিল্টারকৃত তালিকা (CSV)</span>
            </button>
          </div>
        </div>

        {showBuildingReport && buildingReport.length > 0 && (
          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-xs sm:text-sm">
              <thead className="bg-[#DFF0E3]/70 text-left font-bold text-[#286B50]">
                <tr>
                  <th className="px-3 py-2.5">বিল্ডিং / বাসার নাম</th>
                  <th className="px-3 py-2.5 text-right">মোট পরিবার</th>
                  <th className="px-3 py-2.5 text-right">মোট অংশগ্রহণকারী</th>
                  {canSeeFinance && (
                    <>
                      <th className="px-3 py-2.5 text-right">পরিশোধিত</th>
                      <th className="px-3 py-2.5 text-right">অপেক্ষমাণ/বকেয়া</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {buildingReport.map((row) => {
                  const isSelected = buildingFilter === row.filter_key;
                  return (
                    <tr
                      key={row.filter_key}
                      onClick={() =>
                        setBuildingFilter(isSelected ? "ALL" : row.filter_key)
                      }
                      className={`cursor-pointer transition ${
                        isSelected
                          ? "bg-[#FFF8E9] font-bold"
                          : "hover:bg-slate-50"
                      }`}
                    >
                      <td className="px-3 py-2.5 text-[#26352D]">
                        <span>{row.building_name_bn}</span>
                        {!row.is_active && (
                          <span className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600">
                            নিষ্ক্রিয়
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-[#286B50]">
                        {toBengaliDigits(row.total_families)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-[#26352D]">
                        {toBengaliDigits(row.total_participants)}
                      </td>
                      {canSeeFinance && (
                        <>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold text-emerald-700">
                            {toBengaliDigits(row.paid_participants)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold text-amber-700">
                            {toBengaliDigits(row.pending_participants)}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Search & Filters */}
      <div className="grid grid-cols-1 gap-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="নাম, বিল্ডিং, মোবাইল, ট্র্যাকিং বা সিরিয়াল..."
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-base text-slate-900"
          />
        </div>

        <select
          value={buildingFilter}
          onChange={(e) => setBuildingFilter(e.target.value)}
          aria-label="বিল্ডিং ফিল্টার"
          className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900"
        >
          <option value="ALL">সকল বিল্ডিং</option>
          {buildings.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name_bn}
            </option>
          ))}
          <option value="NOT_SPECIFIED">উল্লেখ নেই (Not Specified)</option>
        </select>

        <select
          value={channel}
          onChange={(e) => setChannel(e.target.value)}
          aria-label="চ্যানেল ফিল্টার"
          className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900"
        >
          <option value="ALL">সকল চ্যানেল</option>
          <option value="ONLINE">অনলাইন (Online)</option>
          <option value="COMMITTEE_BOOTH">কমিটি বুথ (Booth)</option>
          <option value="PAPERBOOK">পেপার বুক (Paperbook)</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="স্ট্যাটাস ফিল্টার"
          className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900"
        >
          <option value="ALL">সকল বুকিং অবস্থা</option>
          <option value="BOOKED">বুকড (অপেক্ষমাণ পেমেন্ট)</option>
          <option value="PENDING_VERIFICATION">পেমেন্ট যাচাই অপেক্ষমাণ</option>
          <option value="CONFIRMED">নিশ্চিত (Confirmed)</option>
          <option value="EXPIRED">মেয়াদোত্তীর্ণ (Expired)</option>
          <option value="CANCELLED">বাতিল (Cancelled / Void)</option>
          <option value="PENDING">পেন্ডিং (লিগ্যাসি)</option>
          <option value="CONFIRMED">নিশ্চিত</option>
          <option value="REJECTED">বাতিল</option>
          <option value="VOID">ভয়েড</option>
        </select>

        {canSeeFinance && (
          <select
            value={paymentStatusFilter}
            onChange={(e) => setPaymentStatusFilter(e.target.value)}
            aria-label="পেমেন্ট স্ট্যাটাস ফিল্টার"
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900"
          >
            <option value="ALL">সকল পেমেন্ট</option>
            <option value="PAID">পরিশোধিত (PAID)</option>
            <option value="FREE">ফ্রি</option>
            <option value="PENDING_VERIFICATION">যাচাইয়ের অপেক্ষায়</option>
            <option value="UNPAID">অপরিশোধিত</option>
            <option value="PARTIAL">আংশিক</option>
            <option value="REJECTED">বাতিল</option>
          </select>
        )}

        <select
          value={photoFilter}
          onChange={(e) => setPhotoFilter(e.target.value)}
          aria-label="ছবি অনুমোদন ফিল্টার"
          className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900"
        >
          <option value="ALL">সকল ছবি স্ট্যাটাস</option>
          <option value="PENDING">ছবি অপেক্ষমাণ (Pending)</option>
          <option value="APPROVED">ছবি অনুমোদিত</option>
          <option value="REJECTED">ছবি বাতিল</option>
        </select>
      </div>

      {/* Quick Pending Photo Moderation Banner */}
      {(() => {
        const pendingPhotoCount = items.reduce(
          (acc, r) =>
            acc +
            r.participants.filter((p) => p.photo_status === "PENDING").length,
          0
        );
        if (pendingPhotoCount === 0 && photoFilter !== "PENDING") return null;
        return (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs sm:text-sm">
            <span className="inline-flex items-center gap-2 font-bold text-amber-950">
              <Camera className="h-4 w-4 text-amber-700" />
              অ্যাডমিন অনুমোদনের অপেক্ষায় থাকা অংশগ্রহণকারীর ছবি:{" "}
              {toBengaliDigits(pendingPhotoCount)}টি
            </span>
            <button
              type="button"
              onClick={() =>
                setPhotoFilter(photoFilter === "PENDING" ? "ALL" : "PENDING")
              }
              className="min-h-[40px] rounded-xl bg-[#286B50] px-3 text-xs font-bold text-white hover:bg-[#1E533E]"
            >
              {photoFilter === "PENDING" ? "সকল নিবন্ধন দেখুন" : "শুধু অপেক্ষমাণ ছবি দেখুন"}
            </button>
          </div>
        );
      })()}

      {/* Central Admin Booking Summary Strip */}
      <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        <div className="rounded-2xl border border-amber-200 bg-[#FFF8E9] p-3">
          <p className="text-[11px] font-bold text-amber-900">বুকড / বাকি (Booked)</p>
          <p className="mt-1 text-lg font-bold text-amber-950">
            {toBengaliDigits(
              items.filter((r) => (r.booking_status || "BOOKED") === "BOOKED").length
            )}{" "}
            অর্ডার
          </p>
        </div>
        <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-3">
          <p className="text-[11px] font-bold text-[#1E3A8A]">যাচাই অপেক্ষমাণ</p>
          <p className="mt-1 text-lg font-bold text-[#1E3A8A]">
            {toBengaliDigits(
              items.filter((r) => r.booking_status === "PENDING_VERIFICATION").length
            )}{" "}
            অর্ডার
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-[#DFF0E3]/60 p-3">
          <p className="text-[11px] font-bold text-[#286B50]">নিশ্চিত (Confirmed)</p>
          <p className="mt-1 text-lg font-bold text-[#286B50]">
            {toBengaliDigits(
              items.filter((r) => r.booking_status === "CONFIRMED").length
            )}{" "}
            অর্ডার
          </p>
        </div>
        <div className="rounded-2xl border border-red-200 bg-red-50/60 p-3">
          <p className="text-[11px] font-bold text-[#B91C1C]">মেয়াদোত্তীর্ণ (Expired)</p>
          <p className="mt-1 text-lg font-bold text-[#B91C1C]">
            {toBengaliDigits(
              items.filter((r) => r.booking_status === "EXPIRED").length
            )}{" "}
            অর্ডার
          </p>
        </div>
        {canSeeFinance && (
          <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-3 sm:col-span-1">
            <p className="text-[11px] font-bold text-slate-600">বকেয়া প্রাপ্য (Receivable)</p>
            <p className="mt-1 text-lg font-bold text-[#B91C1C]">
              {formatBdt(
                items
                  .filter(
                    (r) =>
                      r.booking_status !== "EXPIRED" &&
                      r.booking_status !== "CANCELLED" &&
                      r.registration_status !== "VOID"
                  )
                  .reduce((s, r) => s + r.due_amount, 0)
              )}
            </p>
          </div>
        )}
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-800"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-10 text-sm text-slate-600">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1E3A8A]" />
          <span>নিবন্ধন তালিকা লোড হচ্ছে...</span>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          কোনো নিবন্ধন পাওয়া যায়নি।
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((reg) => (
            <article
              key={reg.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-[#1E3A8A]">
                      {reg.tracking_code}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                      {getCanonicalChannelLabelBn(reg.channel)}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#DFF0E3] px-2 py-0.5 text-xs font-bold text-[#286B50]">
                      <Building2 className="h-3 w-3 shrink-0" />
                      {reg.building_name_bn}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    ফোন: {reg.primary_phone} • সদস্য:{" "}
                    {toBengaliDigits(reg.participants.length)} জন
                    {reg.payment_deadline_at &&
                    (reg.booking_status === "BOOKED" ||
                      reg.booking_status === "PENDING_VERIFICATION")
                      ? ` • শেষ সময়: ${formatDhakaDateTimeBn(reg.payment_deadline_at)}`
                      : ""}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                      reg.booking_status === "EXPIRED"
                        ? "bg-red-100 text-red-900"
                        : reg.booking_status === "CONFIRMED"
                          ? "bg-[#DFF0E3] text-[#286B50]"
                          : "bg-blue-50 text-[#1E3A8A]"
                    }`}
                  >
                    {reg.booking_status
                      ? getBookingStatusLabelBn(reg.booking_status)
                      : getRegistrationStatusLabelBn(reg.registration_status)}
                  </span>
                  {canSeeFinance && (
                    <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-[#D97706]">
                      {getPaymentStatusLabelBn(reg.payment_status)}
                    </span>
                  )}
                </div>
              </div>

              {/* Participants */}
              <div className="mt-3 space-y-2">
                {reg.participants.map((p) => {
                  const pStatus = p.photo_status ?? "NONE";
                  return (
                    <div
                      key={p.id}
                      className="flex flex-col gap-2 rounded-xl bg-[#FFFDF7] px-3 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white">
                          {p.photo_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={p.photo_url}
                              alt={p.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <UserCircle2 className="h-6 w-6 text-slate-300" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate font-bold text-slate-900">
                              {p.name}
                            </p>
                            {pStatus === "PENDING" && (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-950">
                                ছবি অপেক্ষমাণ
                              </span>
                            )}
                            {pStatus === "APPROVED" && (
                              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                                ছবি অনুমোদিত
                              </span>
                            )}
                            {pStatus === "REJECTED" && (
                              <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-800">
                                ছবি বাতিল
                              </span>
                            )}
                          </div>
                          <p className="text-slate-600">
                            {p.age_category_label_bn} • {p.food_preference}
                            {p.tshirt_size !== "NONE" ? ` • ${p.tshirt_size}` : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {canEditRegistration && p.photo_url && (
                          <>
                            {pStatus !== "APPROVED" && (
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={() =>
                                  handleModeratePhoto(p.id, "APPROVE")
                                }
                                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>ছবি অনুমোদন</span>
                              </button>
                            )}
                            {pStatus !== "REJECTED" && (
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={() =>
                                  handleModeratePhoto(p.id, "REJECT")
                                }
                                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>বাতিল</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={actionBusy}
                              aria-label="ছবি সরান"
                              onClick={() => handleModeratePhoto(p.id, "REMOVE")}
                              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#1E3A8A] px-2 py-1 font-bold text-white">
                          <Ticket className="h-3 w-3" />#
                          {formatSerialBn(p.ticket_serial)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Financial Summary & Payment History (Only if authorized) */}
              {canSeeFinance && (
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="flex flex-wrap justify-between gap-2 font-bold">
                    <span>মোট ফি: {formatBdt(reg.total_amount, true)}</span>
                    <span className="text-emerald-700">
                      জমা: {formatBdt(reg.paid_amount)}
                    </span>
                    <span className="text-[#B91C1C]">
                      বকেয়া: {formatBdt(reg.due_amount)}
                    </span>
                  </div>

                  {reg.payments.length > 0 && (
                    <div className="mt-2 space-y-1 border-t border-slate-200 pt-2">
                      {reg.payments.map((pm) => (
                        <div
                          key={pm.id}
                          className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-700"
                        >
                          <span>
                            {getPaymentMethodLabelBn(pm.method)}:{" "}
                            {formatBdt(pm.amount)}
                            {pm.trx_id ? ` (Trx: ${pm.trx_id})` : ""}
                          </span>
                          <span className="font-semibold">{pm.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Actions */}
              {reg.registration_status !== "VOID" && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {canEditRegistration &&
                    reg.registration_status !== "CONFIRMED" && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleConfirmStatus(reg.id)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>নিশ্চিত করুন</span>
                      </button>
                    )}

                  {canEnterPayment &&
                    canSeeFinance &&
                    reg.due_amount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setActivePayRegId(
                            activePayRegId === reg.id ? null : reg.id
                          );
                          setPayAmount(String(reg.due_amount));
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-3 text-xs font-bold text-white hover:bg-[#172554]"
                      >
                        <CreditCard className="h-4 w-4" />
                        <span>পেমেন্ট / বকেয়া আদায়</span>
                      </button>
                    )}

                  {canCancelTicket &&
                    reg.registration_status !== "REJECTED" && (
                      <button
                        type="button"
                        onClick={() => {
                          setVoidTargetId(reg.id);
                          setVoidActionType("REJECTED");
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-red-300 bg-white px-3 text-xs font-bold text-red-700 hover:bg-red-50"
                      >
                        <XCircle className="h-4 w-4" />
                        <span>বাতিল</span>
                      </button>
                    )}

                  {canVoidRegistration && (
                    <button
                      type="button"
                      onClick={() => {
                        setVoidTargetId(reg.id);
                        setVoidActionType("VOID");
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      <span>ভয়েড (VOID)</span>
                    </button>
                  )}
                </div>
              )}

              {/* Inline Payment Entry Drawer */}
              {activePayRegId === reg.id && (
                <form
                  onSubmit={handleRecordPayment}
                  className="mt-3 space-y-3 rounded-xl border border-blue-200 bg-blue-50/50 p-3.5"
                >
                  <p className="text-xs font-bold text-[#1E3A8A]">
                    পেমেন্ট এন্ট্রি ({reg.tracking_code})
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <select
                      value={payMethod}
                      onChange={(e) =>
                        setPayMethod(e.target.value as PaymentMethod)
                      }
                      className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base"
                    >
                      <option value="CASH">নগদ (Cash)</option>
                      <option value="BKASH_PRA">বিকাশ (PRA)</option>
                      <option value="NAGAD">নগদ ব্যাংকিং</option>
                      <option value="ROCKET">রকেট</option>
                      <option value="BANK">ব্যাংক</option>
                      <option value="SPONSORED">স্পন্সরড</option>
                    </select>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      placeholder="টাকার পরিমাণ"
                      className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base"
                    />
                    {payMethod !== "CASH" && payMethod !== "SPONSORED" ? (
                      <input
                        type="text"
                        value={payTrxId}
                        onChange={(e) => setPayTrxId(e.target.value)}
                        placeholder="TrxID"
                        className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 font-mono text-base uppercase"
                      />
                    ) : (
                      <input
                        type="text"
                        value={payNotes}
                        onChange={(e) => setPayNotes(e.target.value)}
                        placeholder="মন্তব্য (ঐচ্ছিক)"
                        className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base"
                      />
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={actionBusy}
                      className="min-h-[44px] rounded-xl bg-[#B91C1C] px-4 text-xs font-bold text-white"
                    >
                      পেমেন্ট সংরক্ষণ করুন
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePayRegId(null)}
                      className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700"
                    >
                      বন্ধ করুন
                    </button>
                  </div>
                </form>
              )}

              {/* Inline Reject / Void Reason Form */}
              {voidTargetId === reg.id && (
                <form
                  onSubmit={handleSubmitRejectOrVoid}
                  className="mt-3 space-y-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5"
                >
                  <p className="text-xs font-bold text-[#B91C1C]">
                    {voidActionType === "VOID"
                      ? "ভয়েড (VOID) করার কারণ লিখুন (সিরিয়াল আর পুনর্ব্যবহার হবে না):"
                      : "বাতিল করার কারণ লিখুন:"}
                  </p>
                  <input
                    type="text"
                    required
                    value={voidReason}
                    onChange={(e) => setVoidReason(e.target.value)}
                    placeholder="সঠিক কারণ উল্লেখ করুন..."
                    className="min-h-[44px] w-full rounded-xl border border-red-300 bg-white px-3 text-base"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={actionBusy}
                      className="min-h-[44px] rounded-xl bg-[#B91C1C] px-4 text-xs font-bold text-white"
                    >
                      নিশ্চিত করুন
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setVoidTargetId(null);
                        setVoidReason("");
                      }}
                      className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700"
                    >
                      ফিরে যান
                    </button>
                  </div>
                </form>
              )}
            </article>
          ))}
        </div>
      )}

      {/* Building Management Modal */}
      {buildingModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="building-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-6"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#78A98B]/50 bg-[#FFF8E9] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#78A98B]/30 pb-3">
              <h2
                id="building-modal-title"
                className="text-lg font-bold text-[#286B50]"
              >
                বিল্ডিং / বাসার নাম পরিচালনা
              </h2>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setBuildingModalOpen(false)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {buildingError && (
              <div
                role="alert"
                className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-800"
              >
                {buildingError}
              </div>
            )}

            <form
              onSubmit={handleAddBuilding}
              className="mt-4 flex flex-col gap-2 sm:flex-row"
            >
              <input
                type="text"
                required
                value={newBuildingName}
                onChange={(e) => setNewBuildingName(e.target.value)}
                placeholder="নতুন বিল্ডিংয়ের নাম লিখুন..."
                className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-base"
              />
              <button
                type="submit"
                disabled={actionBusy}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#286B50] px-4 text-sm font-bold text-white hover:bg-[#1E533E] disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                যুক্ত করুন
              </button>
            </form>

            <div className="mt-4 space-y-2">
              {buildings.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
                >
                  {editingBuildingId === b.id ? (
                    <div className="flex flex-1 flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={editingBuildingName}
                        onChange={(e) => setEditingBuildingName(e.target.value)}
                        className="min-h-[44px] flex-1 rounded-xl border border-slate-300 px-3 text-base"
                      />
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleSaveBuildingRename(b.id)}
                        className="min-h-[44px] rounded-xl bg-[#286B50] px-3 text-xs font-bold text-white"
                      >
                        সংরক্ষণ
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingBuildingId(null)}
                        className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-xs font-semibold text-slate-700"
                      >
                        বাতিল
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#26352D]">
                          {b.name_bn}
                        </span>
                        {b.is_other && (
                          <span className="rounded bg-[#FFF8E9] px-2 py-0.5 text-[10px] font-bold text-[#B27B12] border border-[#F5C65D]">
                            কাস্টম অপশন
                          </span>
                        )}
                        {!b.is_active && (
                          <span className="rounded bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                            নিষ্ক্রিয়
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBuildingId(b.id);
                            setEditingBuildingName(b.name_bn);
                          }}
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          সম্পাদনা
                        </button>
                        {!b.is_other && (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => handleToggleBuildingActive(b)}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            {b.is_active ? (
                              <>
                                <EyeOff className="h-3.5 w-3.5" />
                                নিষ্ক্রিয়
                              </>
                            ) : (
                              <>
                                <Eye className="h-3.5 w-3.5" />
                                সক্রিয়
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
