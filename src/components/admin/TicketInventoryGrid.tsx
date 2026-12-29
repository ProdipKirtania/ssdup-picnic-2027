"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Slash,
  UserPlus,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { AdminQrScannerModal } from "@/components/admin/AdminQrScannerModal";
import { useAdminRealtimeSync } from "@/hooks/useAdminRealtimeSync";
import {
  formatBdt,
  formatDhakaDateTimeBn,
  getBookingStatusLabelBn,
  getCanonicalChannelLabelBn,
  getPaymentMethodLabelBn,
  getPaymentStatusLabelBn,
  normalizeCanonicalChannel,
  normalizeDigits,
  toBengaliDigits,
} from "@/lib/bengali";
import type { TicketInventoryRecord, TicketSlotDetail } from "@/types/inventory";
import type { PaymentStatus } from "@/types/picnic";

export interface InventoryGridItem extends TicketInventoryRecord {
  participant_name: string | null;
  participant_phone?: string | null;
  tracking_code: string | null;
  booking_status?: string | null;
  payment_deadline_at?: string | null;
  payment_status: PaymentStatus | null;
  created_by_name?: string | null;
}

export interface InventoryGridOverview {
  summary: {
    total: number;
    available: number;
    reserved: number;
    booked?: number;
    pending_approval?: number;
    sold: number;
    cancelled: number;
    reservation_ttl_minutes: number;
  };
  items: InventoryGridItem[];
}

type CellVisualState =
  | "AVAILABLE"
  | "BOOKED"
  | "PAYMENT_PENDING"
  | "SOLD"
  | "CANCELLED";

function resolveCellState(item: InventoryGridItem): CellVisualState {
  if (item.inventory_status === "AVAILABLE") return "AVAILABLE";
  if (item.inventory_status === "SOLD") return "SOLD";
  if (item.inventory_status === "CANCELLED") return "CANCELLED";
  if (
    item.booking_status === "PENDING_VERIFICATION" ||
    item.payment_status === "PENDING_VERIFICATION" ||
    item.payment_status === "PARTIAL"
  ) {
    return "PAYMENT_PENDING";
  }
  return "BOOKED";
}

const CELL_STYLE_MAP: Record<
  CellVisualState,
  {
    bg: string;
    labelBn: string;
    shortBn: string;
    Icon: typeof CheckCircle2;
  }
> = {
  AVAILABLE: {
    bg: "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100",
    labelBn: "খালি (Available)",
    shortBn: "খালি",
    Icon: CheckCircle2,
  },
  BOOKED: {
    bg: "border-blue-300 bg-blue-50 text-blue-900 hover:bg-blue-100",
    labelBn: "বুকড (Booked)",
    shortBn: "বুকড",
    Icon: Clock,
  },
  PAYMENT_PENDING: {
    bg: "border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100",
    labelBn: "পেমেন্ট অপেক্ষমাণ",
    shortBn: "অপেক্ষা",
    Icon: AlertCircle,
  },
  SOLD: {
    bg: "border-red-300 bg-red-50 text-red-900 hover:bg-red-100",
    labelBn: "বিক্রিত (Sold)",
    shortBn: "বিক্রিত",
    Icon: Lock,
  },
  CANCELLED: {
    bg: "border-slate-300 bg-slate-100 text-slate-600 hover:bg-slate-200",
    labelBn: "বাতিল (Cancelled)",
    shortBn: "বাতিল",
    Icon: Slash,
  },
};

const RANGE_TABS = [
  { key: "1-100", label: "১–১০০", min: 1, max: 100 },
  { key: "101-200", label: "১০১–২০০", min: 101, max: 200 },
  { key: "201-300", label: "২০১–৩০০", min: 201, max: 300 },
  { key: "301-400", label: "৩০১–৪০০", min: 301, max: 400 },
  { key: "401-500", label: "৪০১–৫০০", min: 401, max: 500 },
  { key: "ALL", label: "সব ৫০০", min: 1, max: 500 },
];

export function TicketInventoryGrid({
  initialData,
  canScanSell,
  canViewFinance,
  isSuperAdmin = false,
  initialSelectedTicketCode = "",
}: {
  initialData: InventoryGridOverview;
  canScanSell: boolean;
  canViewFinance: boolean;
  isSuperAdmin?: boolean;
  initialSelectedTicketCode?: string;
}) {
  const router = useRouter();
  const [data, setData] = useState<InventoryGridOverview>(initialData);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [rangeKey, setRangeKey] = useState<string>("1-100");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [channelFilter, setChannelFilter] = useState<string>("ALL");
  const [query, setQuery] = useState<string>("");

  const [scannerOpen, setScannerOpen] = useState(false);
  const [selectedCode, setSelectedCode] = useState<string | null>(
    initialSelectedTicketCode ? initialSelectedTicketCode.toUpperCase() : null
  );
  const [detailLoading, setDetailLoading] = useState(false);
  const [slotDetail, setSlotDetail] = useState<TicketSlotDetail | null>(null);
  const [releaseOpen, setReleaseOpen] = useState(false);
  const [releaseReason, setReleaseReason] = useState("");
  const [releaseBusy, setReleaseBusy] = useState(false);
  const [releaseError, setReleaseError] = useState<string | null>(null);
  const [releaseBanner, setReleaseBanner] = useState<string | null>(null);

  const fetchInventory = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/tickets/inventory", {
        cache: "no-store",
      });
      if (!res.ok) {
        const j = await res.json().catch(() => null);
        setError(j?.message_bn || "ইনভেন্টরি লোড করা যায়নি।");
        return;
      }
      const next = (await res.json()) as InventoryGridOverview;
      setData(next);
    } catch {
      setError("নেটওয়ার্ক ত্রুটি হয়েছে।");
    } finally {
      setRefreshing(false);
    }
  }, []);

  const loadSlotDetail = useCallback(async (ticketCode: string) => {
    setSelectedCode(ticketCode);
    setSlotDetail(null);
    setReleaseOpen(false);
    setReleaseReason("");
    setReleaseError(null);
    setDetailLoading(true);
    try {
      const res = await fetch(
        `/api/v1/admin/tickets/inventory/${encodeURIComponent(ticketCode)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const json = (await res.json()) as TicketSlotDetail;
        setSlotDetail(json);
      }
    } finally {
      setDetailLoading(false);
    }
  }, []);

  async function handleConfirmRelease(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCode || releaseBusy) return;
    const cleanReason = releaseReason.trim();
    if (cleanReason.length < 3) {
      setReleaseError("রিলিজের কারণ কমপক্ষে ৩ অক্ষরের হতে হবে।");
      return;
    }

    setReleaseBusy(true);
    setReleaseError(null);
    try {
      const res = await fetch(
        `/api/v1/admin/tickets/inventory/${encodeURIComponent(selectedCode)}/release`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: cleanReason }),
        }
      );
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setReleaseError(json?.message_bn || "টিকিট রিলিজ করা যায়নি।");
        return;
      }
      setReleaseBanner(
        `${selectedCode} সফলভাবে রিলিজ হয়ে পুনরায় খালি (AVAILABLE) হয়েছে।${
          json?.preserved_payment_count > 0
            ? ` (সংশ্লিষ্ট ${toBengaliDigits(json.preserved_payment_count)}টি পেমেন্ট রেকর্ড অক্ষত রয়েছে)`
            : ""
        }`
      );
      setReleaseOpen(false);
      setReleaseReason("");
      await Promise.all([fetchInventory(), loadSlotDetail(selectedCode)]);
    } catch {
      setReleaseError("নেটওয়ার্ক ত্রুটি হয়েছে। আবার চেষ্টা করুন।");
    } finally {
      setReleaseBusy(false);
    }
  }

  useEffect(() => {
    if (initialSelectedTicketCode) {
      loadSlotDetail(initialSelectedTicketCode.toUpperCase());
    }
  }, [initialSelectedTicketCode, loadSlotDetail]);

  const { liveConnected } = useAdminRealtimeSync({
    enabled: true,
    onInventoryChanged: () => {
      fetchInventory();
      if (selectedCode) {
        loadSlotDetail(selectedCode);
      }
    },
  });

  const safeSummary = data?.summary || {
    total: 0,
    available: 0,
    reserved: 0,
    sold: 0,
    cancelled: 0,
    reservation_ttl_minutes: 2880,
  };
  const safeItems = useMemo(() => (Array.isArray(data?.items) ? data.items : []), [data?.items]);

  const bookedCount =
    safeSummary.booked ??
    safeItems.filter((i) => resolveCellState(i) === "BOOKED").length;
  const pendingApprovalCount =
    safeSummary.pending_approval ??
    safeItems.filter((i) => resolveCellState(i) === "PAYMENT_PENDING").length;

  const activeRange =
    RANGE_TABS.find((t) => t.key === rangeKey) || RANGE_TABS[0];

  const filteredItems = useMemo(() => {
    const q = normalizeDigits(query).trim().toLowerCase();
    return safeItems.filter((item) => {
      if (!q && rangeKey !== "ALL") {
        if (item.ticket_seq < activeRange.min || item.ticket_seq > activeRange.max) {
          return false;
        }
      }
      const visualState = resolveCellState(item);
      if (statusFilter !== "ALL" && visualState !== statusFilter) {
        return false;
      }
      if (channelFilter !== "ALL") {
        const normCh = item.sales_channel
          ? normalizeCanonicalChannel(item.sales_channel)
          : "";
        if (normCh !== channelFilter) return false;
      }
      if (q) {
        const matchesCode = (item.ticket_code || "").toLowerCase().includes(q);
        const matchesSeq = String(item.ticket_seq ?? "") === q;
        const matchesTracking = (item.tracking_code || "").toLowerCase().includes(q);
        const matchesName = (item.participant_name || "").toLowerCase().includes(q);
        const matchesPhone = (item.participant_phone || "").includes(q);
        if (
          !matchesCode &&
          !matchesSeq &&
          !matchesTracking &&
          !matchesName &&
          !matchesPhone
        ) {
          return false;
        }
      }
      return true;
    });
  }, [safeItems, query, rangeKey, activeRange, statusFilter, channelFilter]);

  return (
    <div className="space-y-4">
      {/* Top Action & Realtime Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#286B50]/20 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              liveConnected
                ? "bg-emerald-100 text-emerald-800"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            {liveConnected ? (
              <Wifi className="h-3.5 w-3.5" />
            ) : (
              <WifiOff className="h-3.5 w-3.5" />
            )}
            <span>{liveConnected ? "লাইভ সিঙ্ক সক্রিয়" : "পুনঃসংযোগ হচ্ছে"}</span>
          </span>
          <span className="text-xs text-slate-600">
            মোট ক্যাপ: <strong>{toBengaliDigits(safeSummary.total)}</strong> টি একক টিকিট (SSDUP-0001–0500)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canScanSell && (
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#286B50] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#1E533E]"
            >
              <QrCode className="h-4 w-4" />
              <span>Scan &amp; Sell (QR স্ক্যান)</span>
            </button>
          )}
          <button
            type="button"
            onClick={fetchInventory}
            disabled={refreshing}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            <span>রিফ্রেশ</span>
          </button>
        </div>
      </div>

      {/* Live Reconciliation Summary Cards (Strictly sums to 500) */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-600">মোট ইনভেন্টরি</p>
          <p className="mt-1 text-xl font-extrabold text-[#1E3A8A]">
            {toBengaliDigits(safeSummary.total)}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3 shadow-xs">
          <p className="text-[11px] font-semibold text-emerald-800">খালি (Available)</p>
          <p className="mt-1 text-xl font-extrabold text-emerald-700">
            {toBengaliDigits(safeSummary.available)}
          </p>
        </div>
        <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-3 shadow-xs">
          <p className="text-[11px] font-semibold text-blue-900">বুকড (Reserved)</p>
          <p className="mt-1 text-xl font-extrabold text-blue-700">
            {toBengaliDigits(bookedCount)}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3 shadow-xs">
          <p className="text-[11px] font-semibold text-amber-900">অনুমোদন অপেক্ষায়</p>
          <p className="mt-1 text-xl font-extrabold text-amber-700">
            {toBengaliDigits(pendingApprovalCount)}
          </p>
        </div>
        <div className="rounded-2xl border border-red-200 bg-red-50/60 p-3 shadow-xs">
          <p className="text-[11px] font-semibold text-red-800">বিক্রিত (Sold)</p>
          <p className="mt-1 text-xl font-extrabold text-red-700">
            {toBengaliDigits(safeSummary.sold)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-600">বাতিল (Cancelled)</p>
          <p className="mt-1 text-xl font-extrabold text-slate-700">
            {toBengaliDigits(safeSummary.cancelled)}
          </p>
        </div>
      </div>

      {/* Filters & Range Pagination */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute top-3.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="টিকিট নম্বর (SSDUP-0042 / 42), ট্র্যাকিং কোড বা নাম খুঁজুন..."
              className="min-h-[44px] w-full rounded-xl border border-slate-300 pr-3 pl-9 text-sm"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="ALL">সব স্ট্যাটাস</option>
            <option value="AVAILABLE">খালি (Available)</option>
            <option value="BOOKED">বুকড (Booked)</option>
            <option value="PAYMENT_PENDING">অনুমোদন অপেক্ষমাণ</option>
            <option value="SOLD">বিক্রিত (Sold)</option>
            <option value="CANCELLED">বাতিল (Cancelled)</option>
          </select>
          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="ALL">সব চ্যানেল</option>
            <option value="ONLINE">অনলাইন (Online)</option>
            <option value="COMMITTEE_BOOTH">কমিটি বুথ (Booth)</option>
            <option value="PAPERBOOK">পেপারবুক (Paperbook)</option>
          </select>
        </div>

        {/* Range & Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-1.5">
            {RANGE_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setRangeKey(t.key)}
                className={`min-h-[34px] rounded-lg px-2.5 text-xs font-bold transition-colors ${
                  rangeKey === t.key
                    ? "bg-[#1E3A8A] text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
            {(Object.keys(CELL_STYLE_MAP) as CellVisualState[]).map((key) => {
              const meta = CELL_STYLE_MAP[key];
              const Icon = meta.Icon;
              return (
                <span key={key} className="inline-flex items-center gap-1 text-slate-700">
                  <span
                    className={`inline-flex h-5 w-5 items-center justify-center rounded border ${meta.bg}`}
                  >
                    <Icon className="h-3 w-3" />
                  </span>
                  <span>{meta.shortBn}</span>
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs font-semibold text-red-800">
          {error}
        </div>
      )}
      {releaseBanner && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs font-bold text-emerald-900">
          <span>{releaseBanner}</span>
          <button
            type="button"
            onClick={() => setReleaseBanner(null)}
            className="rounded-lg px-2 py-0.5 text-emerald-800 hover:bg-emerald-100"
          >
            ✕
          </button>
        </div>
      )}

      {/* 500-Ticket Bus-Seat-Style Visual Grid */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          প্রদত্ত ফিল্টার অনুযায়ী কোনো টিকিট পাওয়া যায়নি।
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
          <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10 sm:gap-2">
            {filteredItems.map((item) => {
              const stateKey = resolveCellState(item);
              const meta = CELL_STYLE_MAP[stateKey];
              const Icon = meta.Icon;
              const shortNum = String(item.ticket_seq).padStart(3, "0");
              return (
                <button
                  key={item.ticket_code}
                  type="button"
                  onClick={() => loadSlotDetail(item.ticket_code)}
                  title={`${item.ticket_code} — ${meta.labelBn}${
                    item.participant_name ? ` (${item.participant_name})` : ""
                  }`}
                  className={`flex min-h-[54px] flex-col items-center justify-center rounded-xl border px-1 py-1 text-center transition-transform active:scale-95 ${meta.bg}`}
                >
                  <span className="font-mono text-[11px] font-extrabold leading-tight sm:text-xs">
                    {shortNum}
                  </span>
                  <span className="mt-0.5 inline-flex items-center gap-0.5 text-[9px] font-bold">
                    <Icon className="h-2.5 w-2.5 shrink-0" />
                    <span>{meta.shortBn}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Ticket Detail Modal */}
      {selectedCode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ticket-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2
                  id="ticket-detail-title"
                  className="font-mono text-lg font-extrabold text-[#1E3A8A]"
                >
                  {selectedCode}
                </h2>
                <p className="text-xs text-slate-600">
                  কেন্দ্রীয় ইনভেন্টরি ও লেনদেন বিবরণী
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedCode(null);
                  setSlotDetail(null);
                }}
                aria-label="বন্ধ করুন"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {detailLoading || !slotDetail ? (
              <div className="flex items-center justify-center py-10 text-sm text-slate-600">
                <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1E3A8A]" />
                <span>বিস্তারিত তথ্য লোড হচ্ছে...</span>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-[#FFFDF7] p-3 text-xs border border-slate-200">
                  <div>
                    <p className="text-slate-500">ইনভেন্টরি অবস্থা</p>
                    <p className="font-bold text-slate-900">
                      {slotDetail.slot.inventory_status}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">বুকিং স্ট্যাটাস</p>
                    <p className="font-bold text-slate-900">
                      {slotDetail.slot.booking_status
                        ? getBookingStatusLabelBn(slotDetail.slot.booking_status)
                        : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">চ্যানেল</p>
                    <p className="font-bold text-slate-900">
                      {slotDetail.slot.sales_channel
                        ? getCanonicalChannelLabelBn(slotDetail.slot.sales_channel)
                        : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">QR ভার্সন ও প্রিন্ট</p>
                    <p className="font-bold text-slate-900">
                      v{toBengaliDigits(slotDetail.slot.qr_key_version)} • প্রিন্ট:{" "}
                      {toBengaliDigits(slotDetail.slot.print_count)} বার
                    </p>
                  </div>
                  {slotDetail.slot.tracking_code && (
                    <div>
                      <p className="text-slate-500">অর্ডার / ফ্যামিলি কোড</p>
                      <p className="font-mono font-bold text-[#286B50]">
                        {slotDetail.slot.tracking_code}
                      </p>
                    </div>
                  )}
                  {slotDetail.slot.participant_name && (
                    <div>
                      <p className="text-slate-500">অংশগ্রহণকারী</p>
                      <p className="font-bold text-slate-900">
                        {slotDetail.slot.participant_name}
                      </p>
                    </div>
                  )}
                  {slotDetail.slot.payment_deadline_at && (
                    <div className="col-span-2">
                      <p className="text-slate-500">পেমেন্ট সময়সীমা</p>
                      <p className="font-bold text-amber-800">
                        {formatDhakaDateTimeBn(slotDetail.slot.payment_deadline_at)}
                      </p>
                    </div>
                  )}
                  {slotDetail.slot.created_by_name && (
                    <div className="col-span-2">
                      <p className="text-slate-500">এন্ট্রি / অপারেটর</p>
                      <p className="font-semibold text-slate-800">
                        {slotDetail.slot.created_by_name}
                      </p>
                    </div>
                  )}
                </div>

                {canViewFinance && slotDetail.slot.payment_status && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-xs space-y-1">
                    <p className="font-bold text-[#1E3A8A]">
                      আর্থিক বিবরণী:{" "}
                      {getPaymentStatusLabelBn(slotDetail.slot.payment_status as PaymentStatus)}
                    </p>
                    <p className="text-slate-700">
                      মোট: {formatBdt(slotDetail.slot.total_amount ?? 0)} • জমা:{" "}
                      {formatBdt(slotDetail.slot.paid_amount ?? 0)} • বকেয়া:{" "}
                      {formatBdt(slotDetail.slot.due_amount ?? 0)}
                    </p>
                    {slotDetail.payments.map((pm) => (
                      <div
                        key={pm.id}
                        className="mt-1 flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 border border-amber-200"
                      >
                        <span>
                          {getPaymentMethodLabelBn(pm.method)} ({formatBdt(pm.amount)})
                          {pm.trx_id ? ` • ${pm.trx_id}` : ""}
                        </span>
                        <span className="font-bold">{pm.status}</span>
                      </div>
                    ))}
                  </div>
                )}

                {slotDetail.slot.inventory_status === "AVAILABLE" && canScanSell && (
                  <Link
                    href={`/admin/assisted-registration?channel=PAPERBOOK&ticket=${encodeURIComponent(
                      slotDetail.slot.ticket_code
                    )}`}
                    className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#286B50] px-4 text-sm font-bold text-white shadow hover:bg-[#1E533E]"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>এই টিকিট বিক্রি করুন (Paperbook)</span>
                  </Link>
                )}

                {isSuperAdmin &&
                  slotDetail.slot.inventory_status === "RESERVED" &&
                  slotDetail.slot.payment_status !== "PAID" &&
                  slotDetail.slot.payment_status !== "FREE" && (
                    <div className="rounded-xl border border-red-200 bg-red-50/40 p-3 space-y-2.5">
                      {!releaseOpen ? (
                        <button
                          type="button"
                          onClick={() => {
                            setReleaseOpen(true);
                            setReleaseError(null);
                          }}
                          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-red-300 bg-white px-4 text-xs font-bold text-[#B91C1C] hover:bg-red-50"
                        >
                          <RotateCcw className="h-4 w-4" />
                          <span>Release Ticket (টিকিট রিলিজ করে খালি করুন)</span>
                        </button>
                      ) : (
                        <form onSubmit={handleConfirmRelease} className="space-y-2.5">
                          <p className="text-xs font-bold text-[#B91C1C]">
                            নিশ্চিতকরণ: টিকিট রিলিজ (Super Admin)
                          </p>
                          <div className="rounded-lg bg-white p-2.5 text-[11px] text-slate-700 border border-red-200 space-y-0.5">
                            <p>
                              <strong>Ticket ID:</strong> {slotDetail.slot.ticket_code}
                            </p>
                            <p>
                              <strong>বর্তমান অবস্থা:</strong>{" "}
                              {slotDetail.slot.booking_status
                                ? getBookingStatusLabelBn(slotDetail.slot.booking_status)
                                : slotDetail.slot.inventory_status}
                            </p>
                            <p>
                              <strong>অর্ডার / ফ্যামিলি:</strong>{" "}
                              {slotDetail.slot.tracking_code || "—"}
                            </p>
                            <p>
                              <strong>পেমেন্ট অবস্থা:</strong>{" "}
                              {slotDetail.slot.payment_status
                                ? getPaymentStatusLabelBn(slotDetail.slot.payment_status as PaymentStatus)
                                : "অপরিশোধিত"}
                            </p>
                          </div>
                          <p className="text-[11px] text-slate-600">
                            টিকিটটি সাথে সাথে অনলাইন ও পেপারবুকের জন্য খালি (AVAILABLE) হবে। পূর্বের পেমেন্ট বা ইতিহাস মুছে ফেলা হবে না।
                          </p>
                          <div>
                            <label className="mb-1 block text-xs font-bold text-slate-800">
                              রিলিজ করার কারণ (বাধ্যতামূলক) *
                            </label>
                            <textarea
                              rows={2}
                              required
                              minLength={3}
                              value={releaseReason}
                              onChange={(e) => setReleaseReason(e.target.value)}
                              placeholder="যেমন: ভুল বুকিং বাতিল / অংশগ্রহণকারীর অনুরোধে সিট ছাড়া হলো"
                              className="w-full rounded-xl border border-red-300 bg-white p-2.5 text-xs"
                            />
                          </div>
                          {releaseError && (
                            <p className="text-xs font-bold text-red-700">
                              {releaseError}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="submit"
                              disabled={releaseBusy}
                              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#B91C1C] px-4 text-xs font-bold text-white hover:bg-[#991B1B] disabled:opacity-60"
                            >
                              {releaseBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                              <span>রিলিজ নিশ্চিত করুন</span>
                            </button>
                            <button
                              type="button"
                              disabled={releaseBusy}
                              onClick={() => {
                                setReleaseOpen(false);
                                setReleaseError(null);
                              }}
                              className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700"
                            >
                              বাতিল
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}

                {slotDetail.lifecycle_logs.length > 0 && (
                  <div>
                    <h3 className="mb-1.5 text-xs font-bold text-slate-700">
                      সাম্প্রতিক লাইফসাইকেল ইতিহাস
                    </h3>
                    <div className="max-h-40 space-y-1.5 overflow-y-auto text-[11px]">
                      {slotDetail.lifecycle_logs.map((log) => (
                        <div
                          key={log.id}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5"
                        >
                          <p className="font-bold text-slate-800">
                            {log.previous_status} → {log.new_status} ({log.reason})
                          </p>
                          <p className="text-slate-500">
                            {log.actor_name || log.actor_type} •{" "}
                            {formatDhakaDateTimeBn(log.created_at)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <AdminQrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onSelectAvailable={(scan) => {
          setScannerOpen(false);
          if (scan.ticket_code) {
            router.push(
              `/admin/assisted-registration?channel=PAPERBOOK&ticket=${encodeURIComponent(
                scan.ticket_code
              )}`
            );
          }
        }}
      />
    </div>
  );
}
