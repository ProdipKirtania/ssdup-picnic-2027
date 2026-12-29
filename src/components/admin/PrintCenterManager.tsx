"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Ban,
  BookOpen,
  CheckCircle2,
  Download,
  ExternalLink,
  History,
  KeyRound,
  Loader2,
  Printer,
  QrCode,
  RefreshCw,
} from "lucide-react";
import { A4QrStickerSheet } from "@/components/admin/A4QrStickerSheet";
import { A4TicketSheet } from "@/components/admin/A4TicketSheet";
import { formatSerialBn, normalizeDigits, toBengaliDigits } from "@/lib/bengali";
import { downloadDigitalTicketPdf } from "@/lib/ticket-pdf";
import { buildTicketPublicPath, getPaymentBadgeMeta } from "@/lib/ticket-url";
import type {
  PrintBatchRecord,
  PrintableTicketData,
  QrStickerItem,
  QrVerificationResult,
  TicketReprintRecord,
} from "@/types/ticket";

interface PrintCenterManagerProps {
  logoSrc: string;
  eventTitle: string;
  organizerName: string;
  eventDate: string;
  venue: string;
  helplinePhone: string;
  canPrint: boolean;
  isSuperAdmin: boolean;
  initialTab?: PrintTab;
}

type PrintTab = "bulk" | "qr-stickers" | "blank-paper" | "history" | "qr-verify";

export function PrintCenterManager({
  logoSrc,
  eventTitle,
  organizerName,
  eventDate,
  venue,
  helplinePhone,
  canPrint,
  isSuperAdmin,
  initialTab = "bulk",
}: PrintCenterManagerProps) {
  const [tab, setTab] = useState<PrintTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters for allocated tickets
  const [serialFrom, setSerialFrom] = useState("");
  const [serialTo, setSerialTo] = useState("");
  const [channel, setChannel] = useState("ALL");
  const [paymentStatus, setPaymentStatus] = useState("ALL");

  // QR Sticker Sheet range (SSDUP-0001..0500)
  const [stickerFrom, setStickerFrom] = useState("1");
  const [stickerTo, setStickerTo] = useState("24");
  const [stickerStatus, setStickerStatus] = useState("ALL");
  const [stickers, setStickers] = useState<QrStickerItem[]>([]);

  // Blank paper book range (501-1000 legacy archive)
  const [blankFrom, setBlankFrom] = useState("501");
  const [blankTo, setBlankTo] = useState("509");

  const [tickets, setTickets] = useState<PrintableTicketData[]>([]);
  const [blankTickets, setBlankTickets] = useState<PrintableTicketData[]>([]);
  const [batches, setBatches] = useState<PrintBatchRecord[]>([]);
  const [reprints, setReprints] = useState<TicketReprintRecord[]>([]);

  // Active preview override (e.g., single reprint)
  const [reprintPreviewTicket, setReprintPreviewTicket] =
    useState<PrintableTicketData | null>(null);

  // QR Verification
  const [qrInput, setQrInput] = useState("");
  const [qrResult, setQrResult] = useState<QrVerificationResult | null>(null);

  const loadAllocatedTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("mode", "allocated");
      if (serialFrom.trim()) params.set("serial_from", serialFrom.trim());
      if (serialTo.trim()) params.set("serial_to", serialTo.trim());
      if (channel !== "ALL") params.set("channel", channel);
      if (paymentStatus !== "ALL") params.set("payment_status", paymentStatus);

      const res = await fetch(`/api/v1/admin/tickets?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "টিকিট তালিকা লোড করা যায়নি।");
        return;
      }
      setTickets(data.tickets || []);
      setBatches(data.history?.batches || []);
      setReprints(data.history?.reprints || []);
    } catch {
      setError("নেটওয়ার্ক সমস্যা হয়েছে।");
    } finally {
      setLoading(false);
    }
  }, [serialFrom, serialTo, channel, paymentStatus]);

  useEffect(() => {
    loadAllocatedTickets();
  }, [loadAllocatedTickets]);

  async function handleLoadBlankTickets(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const from = Number.parseInt(normalizeDigits(blankFrom) || "501", 10);
      const to = Number.parseInt(normalizeDigits(blankTo) || "509", 10);
      const res = await fetch(
        `/api/v1/admin/tickets?mode=blank&serial_from=${from}&serial_to=${to}`
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "ব্ল্যাংক টিকিট তৈরি করা যায়নি।");
        return;
      }
      setBlankTickets(data.tickets || []);
    } finally {
      setBusy(false);
    }
  }

  const loadQrStickers = useCallback(
    async (overrideFrom?: number, overrideTo?: number, overrideStatus?: string) => {
      setBusy(true);
      setError(null);
      try {
        const from =
          overrideFrom ??
          Math.max(1, Number.parseInt(normalizeDigits(stickerFrom) || "1", 10));
        const to =
          overrideTo ??
          Math.min(500, Number.parseInt(normalizeDigits(stickerTo) || "24", 10));
        const st = overrideStatus ?? stickerStatus;
        const res = await fetch(
          `/api/v1/admin/tickets?mode=qr-stickers&serial_from=${from}&serial_to=${to}&status=${encodeURIComponent(st)}`
        );
        const data = await res.json();
        if (!res.ok) {
          setError(data?.message_bn || "QR স্টিকার তালিকা লোড করা যায়নি।");
          return;
        }
        setStickers(data.stickers || []);
        if (data.history) {
          setBatches(data.history.batches || []);
          setReprints(data.history.reprints || []);
        }
      } catch {
        setError("নেটওয়ার্ক সমস্যা হয়েছে।");
      } finally {
        setBusy(false);
      }
    },
    [stickerFrom, stickerTo, stickerStatus]
  );

  useEffect(() => {
    if (tab === "qr-stickers" && stickers.length === 0) {
      loadQrStickers();
    }
    if (tab === "blank-paper" && blankTickets.length === 0) {
      handleLoadBlankTickets();
    }
    if (tab === "history") {
      loadAllocatedTickets();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  async function handleBulkPrint(
    mode: "DIGITAL_BULK" | "PAPER_BOOK_BLANK" | "QR_STICKER_SHEET"
  ) {
    if (mode === "QR_STICKER_SHEET") {
      if (stickers.length === 0) return;
      setBusy(true);
      setError(null);
      try {
        const res = await fetch("/api/v1/admin/tickets/print-batch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            batch_type: "QR_STICKER_SHEET",
            serial_start: stickers[0].ticket_seq,
            serial_end: stickers[stickers.length - 1].ticket_seq,
            filter_channel: "UNIFIED_500",
            filter_payment_status: stickerStatus,
            ticket_count: stickers.length,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data?.message_bn || "QR স্টিকার প্রিন্ট ব্যাচ রেকর্ড করা যায়নি।");
          return;
        }
        await loadQrStickers();
        if (typeof window !== "undefined") {
          window.print();
        }
      } finally {
        setBusy(false);
      }
      return;
    }

    const activeList = mode === "PAPER_BOOK_BLANK" ? blankTickets : tickets;
    if (activeList.length === 0) return;

    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/tickets/print-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batch_type: mode,
          serial_start: activeList[0].ticket_serial,
          serial_end: activeList[activeList.length - 1].ticket_serial,
          filter_channel: mode === "PAPER_BOOK_BLANK" ? "OFFLINE_BOOK" : channel,
          filter_payment_status:
            mode === "PAPER_BOOK_BLANK" ? "ALL" : paymentStatus,
          ticket_count: activeList.length,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "প্রিন্ট ব্যাচ রেকর্ড করা যায়নি।");
        return;
      }
      await loadAllocatedTickets();
      if (typeof window !== "undefined") {
        window.print();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleReprint(participantId: string) {
    const reason = window.prompt("টিকিট রিপ্রিন্ট করার কারণ লিখুন:");
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/admin/tickets/${participantId}/reprint`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: reason.trim() }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "রিপ্রিন্ট রেকর্ড করা যায়নি।");
        return;
      }
      setReprintPreviewTicket(data.ticket);
      await loadAllocatedTickets();
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeTicket(participantId: string) {
    const reason = window.prompt("টিকিট ও QR বাতিল (Revoke) করার কারণ লিখুন:");
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/tickets/${participantId}/revoke`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "বাতিল করা যায়নি।");
        return;
      }
      await loadAllocatedTickets();
    } finally {
      setBusy(false);
    }
  }

  async function handleRegenerateQr(participantId: string) {
    const reason = window.prompt(
      "নতুন QR কোড তৈরি করার কারণ লিখুন (পুরানো QR অবৈধ হয়ে যাবে, ডুপ্লিকেট টিকিট তৈরি হবে না):"
    );
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/admin/tickets/${participantId}/regenerate-qr`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: reason.trim() }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "QR কোড পুনরায় তৈরি করা যায়নি।");
        return;
      }
      await loadAllocatedTickets();
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminDownloadPdf(t: PrintableTicketData) {
    if (!t.qr_token || t.is_paper_book || t.ticket_status === "REVOKED") return;
    setBusy(true);
    try {
      await downloadDigitalTicketPdf({
        logoSrc,
        eventTitle,
        organizerName,
        eventDate,
        venue,
        helplinePhone,
        trackingCode: t.tracking_code,
        ticketSerial: t.ticket_serial,
        ticketCode: t.ticket_code,
        name: t.name,
        ageCategoryLabelBn: t.age_category_label_bn,
        feeSnapshot: t.fee_snapshot,
        foodPreference: t.food_preference,
        tshirtSize: t.tshirt_size,
        registrationStatus: t.registration_status,
        paymentStatus: t.payment_status,
        dueAmount: t.due_amount,
        qrToken: t.qr_token,
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyQr(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setQrResult(null);
    try {
      const res = await fetch("/api/v1/qr/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: qrInput }),
      });
      const data = (await res.json()) as QrVerificationResult;
      setQrResult(data);
    } catch {
      setError("QR যাচাই করতে সমস্যা হয়েছে।");
    } finally {
      setBusy(false);
    }
  }

  const sheetTickets = reprintPreviewTicket
    ? [reprintPreviewTicket]
    : tab === "blank-paper"
      ? blankTickets
      : tickets;

  return (
    <div className="space-y-4">
      {/* Navigation Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 print:hidden">
        {(
          [
            { key: "bulk" as const, label: "A4 ৩-টিকিট প্রিন্ট (বাল্ক)", icon: Printer },
            {
              key: "qr-stickers" as const,
              label: "A4 QR স্টিকার শিট (৫০০)",
              icon: QrCode,
            },
            {
              key: "blank-paper" as const,
              label: "পুরনো ব্ল্যাংক শিট (৫০১–১০০০)",
              icon: BookOpen,
            },
            {
              key: "history" as const,
              label: "প্রিন্ট ও রিপ্রিন্ট হিস্ট্রি",
              icon: History,
            },
            { key: "qr-verify" as const, label: "QR টোকেন যাচাই", icon: QrCode },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.key && !reprintPreviewTicket;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setReprintPreviewTicket(null);
                setTab(item.key);
              }}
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
          className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-800 print:hidden"
        >
          {error}
        </div>
      )}

      {/* Single Reprint Banner */}
      {reprintPreviewTicket && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 print:hidden">
          <div>
            <p className="text-sm font-bold text-[#1E3A8A]">
              রিপ্রিন্ট প্রিভিউ: সিরিয়াল #{formatSerialBn(reprintPreviewTicket.ticket_serial)} —{" "}
              {reprintPreviewTicket.name}
            </p>
            <p className="text-xs text-slate-600">
              রিপ্রিন্ট লগ সংরক্ষিত হয়েছে। নিচের প্রিভিউ প্রিন্ট বা PDF করুন।
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] rounded-xl bg-[#B91C1C] px-4 text-xs font-bold text-white"
            >
              এখনই প্রিন্ট করুন
            </button>
            <button
              type="button"
              onClick={() => setReprintPreviewTicket(null)}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold"
            >
              ফিরে যান
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: BULK PRINT FILTERS & LIST */}
      {tab === "bulk" && !reprintPreviewTicket && (
        <div className="space-y-4 print:hidden">
          <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-5">
            <input
              type="text"
              inputMode="numeric"
              value={serialFrom}
              onChange={(e) => setSerialFrom(e.target.value)}
              placeholder="শুরু সিরিয়াল (১)"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <input
              type="text"
              inputMode="numeric"
              value={serialTo}
              onChange={(e) => setSerialTo(e.target.value)}
              placeholder="শেষ সিরিয়াল (৪০০)"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              aria-label="চ্যানেল ফিল্টার"
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base"
            >
              <option value="ALL">সকল চ্যানেল</option>
              <option value="ONLINE_SELF">অনলাইন</option>
              <option value="BOOTH_DIGITAL">ডিজিটাল বুথ</option>
              <option value="WALK_IN">ওয়াক-ইন</option>
              <option value="OFFLINE_PREPRINTED">প্রি-প্রিন্টেড অফলাইন</option>
              <option value="OFFLINE_BOOK">লিগ্যাসি পেপার বুক</option>
            </select>
            <select
              value={paymentStatus}
              onChange={(e) => setPaymentStatus(e.target.value)}
              aria-label="পেমেন্ট স্ট্যাটাস"
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base"
            >
              <option value="ALL">সকল পেমেন্ট</option>
              <option value="PAID">পরিশোধিত (PAID)</option>
              <option value="FREE">ফ্রি (FREE)</option>
              <option value="PARTIAL">আংশিক (PARTIAL)</option>
              <option value="UNPAID">বাকি (UNPAID)</option>
              <option value="PENDING_VERIFICATION">যাচাই বাকি</option>
            </select>
            <button
              type="button"
              disabled={busy || !canPrint || tickets.length === 0}
              onClick={() => handleBulkPrint("DIGITAL_BULK")}
              className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#B91C1C] px-4 text-xs font-bold text-white hover:bg-[#991B1B] disabled:opacity-50 sm:col-span-1"
            >
              <Printer className="h-4 w-4" />
              <span>বাল্ক প্রিন্ট ({toBengaliDigits(tickets.length)})</span>
            </button>
          </div>

          {/* Individual Ticket Quick Actions (Reprint / Revoke / QR Token Copy) */}
          {tickets.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="text-sm font-bold text-[#1E3A8A]">
                ম্যাচিং টিকিটসমূহ ({toBengaliDigits(tickets.length)} টি —{" "}
                {toBengaliDigits(Math.ceil(tickets.length / 3))} টি A4 পেজ)
              </h2>
              <div className="mt-2.5 max-h-80 space-y-2 overflow-y-auto pr-1">
                {tickets.map((t) => {
                  const payMeta = getPaymentBadgeMeta(t.payment_status);
                  const hasDigitalQr =
                    !t.is_paper_book &&
                    t.ticket_status === "ACTIVE" &&
                    Boolean(t.qr_token);
                  return (
                    <div
                      key={t.participant_id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#FFFDF7] p-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        {t.ticket_code && (
                          <span className="rounded bg-[#286B50] px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                            {t.ticket_code}
                          </span>
                        )}
                        <span className="font-bold text-[#1E3A8A]">
                          #{formatSerialBn(t.ticket_serial)}
                        </span>
                        <span>•</span>
                        <strong className="text-sm text-[#26352D]">{t.name}</strong>
                        <span>({t.food_preference})</span>
                        <span>•</span>
                        <span className="font-mono">{t.tracking_code}</span>
                        <span
                          className={`rounded border px-2 py-0.5 text-[10px] font-bold ${payMeta.badgeClass}`}
                        >
                          {payMeta.label_bn}
                        </span>
                        {t.is_paper_book && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                            পেপার বুক (No QR)
                          </span>
                        )}
                        {t.ticket_status === "REVOKED" && (
                          <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-800">
                            REVOKED
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {hasDigitalQr && t.qr_token && (
                          <>
                            <Link
                              href={buildTicketPublicPath(t.qr_token)}
                              target="_blank"
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#286B50]/40 bg-[#DFF0E3]/60 px-3 font-bold text-[#286B50] hover:bg-[#DFF0E3]"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>ডিজিটাল টিকিট</span>
                            </Link>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleAdminDownloadPdf(t)}
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#286B50] px-3 font-bold text-white hover:bg-[#1E533E] disabled:opacity-50"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>PDF</span>
                            </button>
                          </>
                        )}
                        {canPrint && (
                          <button
                            type="button"
                            onClick={() => handleReprint(t.participant_id)}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 font-bold text-slate-700 hover:bg-slate-50"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>রিপ্রিন্ট</span>
                          </button>
                        )}
                        {canPrint && hasDigitalQr && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleRegenerateQr(t.participant_id)}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 font-bold text-amber-950 hover:bg-amber-100 disabled:opacity-50"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            <span>QR রিজেনারেট</span>
                          </button>
                        )}
                        {isSuperAdmin && t.ticket_status === "ACTIVE" && (
                          <button
                            type="button"
                            onClick={() => handleRevokeTicket(t.participant_id)}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-red-200 bg-white px-3 font-bold text-red-700 hover:bg-red-50"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            <span>বাতিল</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: DEDICATED A4 QR STICKER SHEET (SSDUP-0001 .. SSDUP-0500) */}
      {tab === "qr-stickers" && !reprintPreviewTicket && (
        <div className="space-y-4">
          <div className="space-y-3 rounded-2xl border border-[#286B50]/40 bg-white p-4 shadow-sm print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#286B50]">
                  A4 QR স্টিকার শিট (একীভূত ৫০০ টিকিট: SSDUP-0001–0500)
                </h2>
                <p className="text-xs text-slate-600">
                  ফিজিক্যাল কার্ডে বসানোর জন্য প্রতি A4 পেজে ২৪টি করে QR স্টিকার। পুনঃপ্রিন্ট করলেও প্রতিটি টিকিটের QR পরিচয় অপরিবর্তিত থাকে।
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "১–২৪ (১ পেজ)", f: 1, t: 24 },
                  { label: "১–১০০", f: 1, t: 100 },
                  { label: "১–৫০০ (সব)", f: 1, t: 500 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setStickerFrom(String(preset.f));
                      setStickerTo(String(preset.t));
                      loadQrStickers(preset.f, preset.t, stickerStatus);
                    }}
                    className="min-h-[38px] rounded-xl border border-[#78A98B] bg-[#DFF0E3]/60 px-3 text-xs font-bold text-[#286B50] hover:bg-[#DFF0E3]"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadQrStickers();
              }}
              className="grid grid-cols-2 gap-2.5 sm:grid-cols-5"
            >
              <input
                type="text"
                inputMode="numeric"
                value={stickerFrom}
                onChange={(e) => setStickerFrom(e.target.value)}
                placeholder="শুরু (১)"
                aria-label="স্টিকার শুরু সিরিয়াল"
                className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
              />
              <input
                type="text"
                inputMode="numeric"
                value={stickerTo}
                onChange={(e) => setStickerTo(e.target.value)}
                placeholder="শেষ (৫০০)"
                aria-label="স্টিকার শেষ সিরিয়াল"
                className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
              />
              <select
                value={stickerStatus}
                onChange={(e) => setStickerStatus(e.target.value)}
                aria-label="ইনভেন্টরি স্ট্যাটাস"
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base"
              >
                <option value="ALL">সকল স্ট্যাটাস</option>
                <option value="AVAILABLE">খালি (AVAILABLE)</option>
                <option value="RESERVED">সংরক্ষিত (RESERVED)</option>
                <option value="SOLD">বিক্রিত (SOLD)</option>
                <option value="CANCELLED">বাতিল (CANCELLED)</option>
              </select>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[44px] rounded-xl bg-[#1E3A8A] px-4 text-xs font-bold text-white disabled:opacity-50"
              >
                স্টিকার লোড করুন
              </button>
              <button
                type="button"
                disabled={busy || !canPrint || stickers.length === 0}
                onClick={() => handleBulkPrint("QR_STICKER_SHEET")}
                className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#286B50] px-4 text-xs font-bold text-white hover:bg-[#1E533E] disabled:opacity-50 sm:col-span-1"
              >
                <Printer className="h-4 w-4" />
                <span>QR শিট প্রিন্ট ({toBengaliDigits(stickers.length)})</span>
              </button>
            </form>
          </div>

          <div className="flex items-center justify-between print:hidden">
            <h3 className="text-sm font-bold text-[#286B50]">
              A4 QR স্টিকার প্রিভিউ (প্রতি পেজে ২৪টি • ৩×৮ গ্রিড)
            </h3>
            <span className="text-xs text-slate-600">
              {toBengaliDigits(stickers.length)} টি স্টিকার •{" "}
              {toBengaliDigits(Math.max(1, Math.ceil(stickers.length / 24)))} টি A4 পেজ
            </span>
          </div>

          {stickers.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 print:hidden">
              {busy ? "QR স্টিকার লোড হচ্ছে..." : "এই রেঞ্জে কোনো স্টিকার পাওয়া যায়নি।"}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-300 bg-slate-200/70 p-3 print:overflow-visible print:border-0 print:bg-white print:p-0">
              <A4QrStickerSheet stickers={stickers} eventTitle={eventTitle} />
            </div>
          )}
        </div>
      )}

      {/* TAB 2: BLANK PAPER BOOK PRINT (501-1000) */}
      {tab === "blank-paper" && !reprintPreviewTicket && (
        <form
          onSubmit={handleLoadBlankTickets}
          className="space-y-3 rounded-2xl border border-amber-300 bg-white p-4 shadow-sm print:hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#1E3A8A]">
                ব্ল্যাংক পেপার বুক টিকিট প্রিন্ট (৫০১–১০০০)
              </h2>
              <p className="text-xs text-slate-600">
                মুদ্রিত পেপার বুক টিকিটে কোনো QR কোড থাকবে না; প্রতি A4 পেজে ৩টি করে টিকিট সাজানো হবে।
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
            <input
              type="text"
              inputMode="numeric"
              required
              value={blankFrom}
              onChange={(e) => setBlankFrom(e.target.value)}
              placeholder="শুরু (৫০১)"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <input
              type="text"
              inputMode="numeric"
              required
              value={blankTo}
              onChange={(e) => setBlankTo(e.target.value)}
              placeholder="শেষ (৫০৯)"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] rounded-xl bg-[#1E3A8A] px-4 text-xs font-bold text-white"
            >
              প্রিভিউ আপডেট করুন
            </button>
            <button
              type="button"
              disabled={busy || !canPrint || blankTickets.length === 0}
              onClick={() => handleBulkPrint("PAPER_BOOK_BLANK")}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#B91C1C] px-4 text-xs font-bold text-white disabled:opacity-50"
            >
              <Printer className="h-4 w-4" />
              <span>ব্ল্যাংক বুক প্রিন্ট ({toBengaliDigits(blankTickets.length)})</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: PRINT BATCH & REPRINT HISTORY */}
      {tab === "history" && !reprintPreviewTicket && (
        <div className="space-y-4 print:hidden">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-bold text-[#1E3A8A]">
              বাল্ক প্রিন্ট ব্যাচ ইতিহাস
            </h2>
            {batches.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                এখনো কোনো প্রিন্ট ব্যাচ রেকর্ড হয়নি।
              </p>
            ) : (
              <div className="mt-2.5 space-y-2 text-xs">
                {batches.map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#FFFDF7] p-3"
                  >
                    <div>
                      <p className="font-bold text-[#1E3A8A]">
                        {b.batch_type === "QR_STICKER_SHEET"
                          ? "A4 QR স্টিকার শিট প্রিন্ট"
                          : b.batch_type === "PAPER_BOOK_BLANK"
                            ? "ব্ল্যাংক পেপার বুক প্রিন্ট"
                            : "ডিজিটাল/বাল্ক টিকিট প্রিন্ট"}{" "}
                        ({toBengaliDigits(b.ticket_count)} টি)
                      </p>
                      <p className="text-slate-600">
                        সিরিয়াল:{" "}
                        {b.serial_start ? `#${formatSerialBn(b.serial_start)}` : "—"}–
                        {b.serial_end ? `#${formatSerialBn(b.serial_end)}` : "—"} •
                        প্রিন্টকারী: {b.printed_by_name}
                      </p>
                    </div>
                    <span className="text-slate-500">
                      {new Date(b.created_at).toLocaleString("bn-BD")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-bold text-[#1E3A8A]">
              একক রিপ্রিন্ট ইতিহাস (কারণসহ)
            </h2>
            {reprints.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                এখনো কোনো টিকিট রিপ্রিন্ট হয়নি।
              </p>
            ) : (
              <div className="mt-2.5 space-y-2 text-xs">
                {reprints.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#FFFDF7] p-3"
                  >
                    <div>
                      <p className="font-bold text-slate-900">
                        সিরিয়াল #{formatSerialBn(r.ticket_serial)} —{" "}
                        {r.participant_name}
                      </p>
                      <p className="text-red-700">কারণ: {r.reason}</p>
                      <p className="text-slate-600">
                        রিপ্রিন্টকারী: {r.reprinted_by_name}
                      </p>
                    </div>
                    <span className="text-slate-500">
                      {new Date(r.created_at).toLocaleString("bn-BD")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: QR TOKEN VERIFICATION */}
      {tab === "qr-verify" && !reprintPreviewTicket && (
        <div className="space-y-4 print:hidden">
          <form
            onSubmit={handleVerifyQr}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <h2 className="text-base font-bold text-[#1E3A8A]">
              সার্ভার QR টোকেন যাচাই (টিকিট ভ্যালিডেশন)
            </h2>
            <p className="text-xs text-slate-600">
              ডিজিটাল টিকিটের QR স্ক্যান থেকে প্রাপ্ত URL (/ticket/...), টোকেন অথবা সরাসরি Ticket ID (যেমন: SSDUP-0001) দিয়ে লাইভ অবস্থা যাচাই করুন।
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                required
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                placeholder="https://.../ticket/SSDP27.xxx অথবা SSDUP-0001"
                className="min-h-[46px] flex-1 rounded-xl border border-slate-300 px-3 font-mono text-base"
              />
              <button
                type="submit"
                disabled={busy}
                className="min-h-[46px] rounded-xl bg-[#1E3A8A] px-5 text-sm font-bold text-white"
              >
                যাচাই করুন
              </button>
            </div>
          </form>

          {qrResult && (
            <div
              className={`rounded-2xl border p-4 shadow-sm ${
                qrResult.canonical_state === "AVAILABLE" || qrResult.status === "AVAILABLE"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                  : qrResult.canonical_state === "BOOKED" || qrResult.status === "BOOKED"
                    ? "border-blue-300 bg-blue-50 text-blue-950"
                    : qrResult.canonical_state === "PAYMENT_PENDING" ||
                        qrResult.status === "PAYMENT_PENDING"
                      ? "border-amber-300 bg-amber-50 text-amber-950"
                      : qrResult.canonical_state === "CANCELLED" ||
                          qrResult.canonical_state === "EXPIRED" ||
                          qrResult.status === "CANCELLED" ||
                          qrResult.status === "EXPIRED"
                        ? "border-slate-300 bg-slate-100 text-slate-900"
                        : qrResult.valid
                          ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                          : "border-red-300 bg-red-50 text-red-950"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {qrResult.valid ? (
                    <CheckCircle2 className="h-6 w-6 text-emerald-700" />
                  ) : (
                    <Ban className="h-6 w-6 text-slate-700" />
                  )}
                  <p className="text-base font-bold">{qrResult.message_bn}</p>
                </div>
                <span className="rounded-full bg-white/90 px-3 py-1 font-mono text-xs font-extrabold ring-1 ring-black/10">
                  {qrResult.canonical_state || qrResult.status}
                  {qrResult.ticket_code ? ` • ${qrResult.ticket_code}` : ""}
                </span>
              </div>
              {qrResult.participant && (
                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-white p-3 text-xs text-slate-800 sm:grid-cols-3">
                  <p>
                    <strong>নাম:</strong> {qrResult.participant.name}
                  </p>
                  <p>
                    <strong>টিকিট নং:</strong>{" "}
                    {qrResult.participant.ticket_code ||
                      `#${formatSerialBn(qrResult.participant.ticket_serial)}`}
                  </p>
                  <p>
                    <strong>ট্র্যাকিং:</strong>{" "}
                    {qrResult.participant.tracking_code}
                  </p>
                  <p>
                    <strong>বয়স ক্যাটাগরি:</strong>{" "}
                    {qrResult.participant.age_category_label_bn}
                  </p>
                  <p>
                    <strong>খাবার:</strong>{" "}
                    {qrResult.participant.food_preference}
                  </p>
                  <p>
                    <strong>টি-শার্ট:</strong>{" "}
                    {qrResult.participant.tshirt_size}
                  </p>
                  {qrResult.participant.payment_status && (
                    <p className="col-span-2 sm:col-span-3">
                      <strong>পেমেন্ট:</strong>{" "}
                      <span
                        className={`inline-block rounded border px-2 py-0.5 text-[11px] font-bold ${
                          getPaymentBadgeMeta(qrResult.participant.payment_status)
                            .badgeClass
                        }`}
                      >
                        {
                          getPaymentBadgeMeta(qrResult.participant.payment_status)
                            .label_bn
                        }
                      </span>
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* A4 THREE-TICKET-PER-PAGE PREVIEW & PRINT SHEET */}
      {(tab === "bulk" || tab === "blank-paper" || reprintPreviewTicket) && (
        <div>
          <div className="mb-2 flex items-center justify-between print:hidden">
            <h3 className="text-sm font-bold text-[#1E3A8A]">
              A4 প্রিন্ট প্রিভিউ (প্রতি পেজে ৩টি টিকিট)
            </h3>
            <span className="text-xs text-slate-600">
              {toBengaliDigits(sheetTickets.length)} টি টিকিট •{" "}
              {toBengaliDigits(Math.max(1, Math.ceil(sheetTickets.length / 3)))}{" "}
              টি A4 পেজ
            </span>
          </div>

          {loading && tab === "bulk" ? (
            <div className="flex items-center justify-center py-10 text-sm text-slate-600 print:hidden">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1E3A8A]" />
              <span>A4 প্রিন্ট শিট তৈরি হচ্ছে...</span>
            </div>
          ) : sheetTickets.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 print:hidden">
              প্রিন্ট করার জন্য কোনো টিকিট পাওয়া যায়নি।
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-300 bg-slate-200/70 p-3 print:overflow-visible print:border-0 print:bg-white print:p-0">
              <A4TicketSheet
                tickets={sheetTickets}
                logoSrc={logoSrc}
                eventTitle={eventTitle}
                organizerName={organizerName}
                eventDate={eventDate}
                venue={venue}
                helplinePhone={helplinePhone}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
