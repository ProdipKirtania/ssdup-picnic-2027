"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, Loader2, Plus, UserPlus } from "lucide-react";
import { formatSerialBn, normalizeDigits, toBengaliDigits } from "@/lib/bengali";
import type { PaperBookSerialStatus, TicketBookRecord } from "@/types/admin";

interface PaperBookData {
  books: TicketBookRecord[];
  summary: { total: number; sold: number; available: number; voided: number };
  usedOrVoidedSerials: PaperBookSerialStatus[];
}

export function PaperBookManager({
  canManageBooks,
  canVoidSerial,
}: {
  canManageBooks: boolean;
  canVoidSerial: boolean;
}) {
  const [data, setData] = useState<PaperBookData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [bookCode, setBookCode] = useState("");
  const [startSerial, setStartSerial] = useState("");
  const [endSerial, setEndSerial] = useState("");
  const [holderName, setHolderName] = useState("");
  const [holderPhone, setHolderPhone] = useState("");

  const [voidSerial, setVoidSerial] = useState("");
  const [voidReason, setVoidReason] = useState("");
  const [busy, setBusy] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/admin/paper-book");
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "পেপার বুক তথ্য লোড করা যায়নি।");
        return;
      }
      setData(json as PaperBookData);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  async function handleIssueBook(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/paper-book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          book_code: bookCode,
          start_serial: Number.parseInt(normalizeDigits(startSerial) || "0", 10),
          end_serial: Number.parseInt(normalizeDigits(endSerial) || "0", 10),
          assigned_to_name: holderName,
          assigned_to_phone: holderPhone,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "বই বরাদ্দ করা যায়নি।");
        return;
      }
      setBookCode("");
      setStartSerial("");
      setEndSerial("");
      setHolderName("");
      setHolderPhone("");
      await loadOverview();
    } finally {
      setBusy(false);
    }
  }

  async function handleVoidSerial(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/paper-book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "VOID_SERIAL",
          serial_number: Number.parseInt(normalizeDigits(voidSerial) || "0", 10),
          reason: voidReason,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "সিরিয়াল ভয়েড করা যায়নি।");
        return;
      }
      setVoidSerial("");
      setVoidReason("");
      await loadOverview();
    } finally {
      setBusy(false);
    }
  }

  if (loading || !data) {
    return (
      <div className="flex items-center justify-center py-10 text-sm text-slate-600">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1E3A8A]" />
        <span>পেপার বুক তথ্য লোড হচ্ছে...</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Reconciliation KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-600">কেন্দ্রীয় ৫০০ পুল (লিগ্যাসি বই)</p>
          <p className="mt-1 text-2xl font-bold text-[#1E3A8A]">
            {toBengaliDigits(data.summary.total)}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-emerald-800">ডিজিটাইজড</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">
            {toBengaliDigits(data.summary.sold)}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-amber-900">অবশিষ্ট</p>
          <p className="mt-1 text-2xl font-bold text-[#D97706]">
            {toBengaliDigits(data.summary.available)}
          </p>
        </div>
        <div className="rounded-2xl border border-red-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-red-800">ভয়েড / বাতিল</p>
          <p className="mt-1 text-2xl font-bold text-[#B91C1C]">
            {toBengaliDigits(data.summary.voided)}
          </p>
        </div>
      </div>

      {canManageBooks && (
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/assisted-registration?channel=PAPERBOOK"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#B91C1C] px-4 text-sm font-bold text-white hover:bg-[#991B1B]"
          >
            <UserPlus className="h-4 w-4" />
            <span>QR স্ক্যান ও পেপার বুক নিবন্ধন (SSDUP-0001..0500)</span>
          </Link>
          <Link
            href="/admin/inventory"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1E3A8A] px-4 text-sm font-bold text-white hover:bg-[#1E3A8A]/90"
          >
            <BookOpen className="h-4 w-4" />
            <span>৫০০ টিকিট লাইভ গ্রিড দেখুন</span>
          </Link>
          <Link
            href="/admin/print?mode=qr-stickers"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#286B50] px-4 text-sm font-bold text-white hover:bg-[#1E533E]"
          >
            <BookOpen className="h-4 w-4" />
            <span>A4 QR স্টিকার শিট প্রিন্ট করুন</span>
          </Link>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-800"
        >
          {error}
        </div>
      )}

      {/* Issue Physical Ticket Book */}
      {canManageBooks && (
        <form
          onSubmit={handleIssueBook}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <h2 className="flex items-center gap-2 text-base font-bold text-[#1E3A8A]">
            <BookOpen className="h-5 w-5 text-[#D97706]" />
            <span>নতুন টিকিট বই বরাদ্দ (৫০১–১০০০)</span>
          </h2>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-5">
            <input
              type="text"
              required
              value={bookCode}
              onChange={(e) => setBookCode(e.target.value)}
              placeholder="বই কোড (PB-01)"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base uppercase"
            />
            <input
              type="text"
              inputMode="numeric"
              required
              value={startSerial}
              onChange={(e) => setStartSerial(e.target.value)}
              placeholder="শুরু (৫০১)"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <input
              type="text"
              inputMode="numeric"
              required
              value={endSerial}
              onChange={(e) => setEndSerial(e.target.value)}
              placeholder="শেষ (৫৫০)"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <input
              type="text"
              required
              value={holderName}
              onChange={(e) => setHolderName(e.target.value)}
              placeholder="দায়িত্বপ্রাপ্ত সদস্য"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <input
              type="tel"
              value={holderPhone}
              onChange={(e) => setHolderPhone(e.target.value)}
              placeholder="মোবাইল (ঐচ্ছিক)"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 text-sm font-bold text-white"
          >
            <Plus className="h-4 w-4" />
            <span>বই ইস্যু রেকর্ড করুন</span>
          </button>
        </form>
      )}

      {/* Void Unused Paper Serial (Super Admin Only) */}
      {canVoidSerial && (
        <form
          onSubmit={handleVoidSerial}
          className="space-y-3 rounded-2xl border border-red-200 bg-white p-4 shadow-sm"
        >
          <h2 className="text-sm font-bold text-[#B91C1C]">
            নষ্ট / বাতিলকৃত পেপার বুক সিরিয়াল ভয়েড করুন (সুপার অ্যাডমিন)
          </h2>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <input
              type="text"
              inputMode="numeric"
              required
              value={voidSerial}
              onChange={(e) => setVoidSerial(e.target.value)}
              placeholder="সিরিয়াল নম্বর (৫০১–১০০০)"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <input
              type="text"
              required
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="ভয়েড করার কারণ"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base sm:col-span-2"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] rounded-xl bg-[#B91C1C] px-4 text-xs font-bold text-white"
          >
            সিরিয়াল ভয়েড করুন
          </button>
        </form>
      )}

      {/* Issued Books List */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="text-sm font-bold text-[#1E3A8A]">বরাদ্দকৃত বইসমূহ</h3>
        {data.books.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">এখনো কোনো বই রেকর্ড করা হয়নি।</p>
        ) : (
          <div className="mt-3 space-y-2">
            {data.books.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#FFFDF7] p-3 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-[#1E3A8A]">
                    {b.book_code}
                  </span>{" "}
                  • সিরিয়াল #{formatSerialBn(b.start_serial)}–#
                  {formatSerialBn(b.end_serial)}
                  <p className="mt-0.5 text-slate-600">
                    দায়িত্বে: {b.assigned_to_name}{" "}
                    {b.assigned_to_phone ? `(${b.assigned_to_phone})` : ""}
                  </p>
                </div>
                <span className="rounded-full bg-blue-100 px-2.5 py-0.5 font-bold text-[#1E3A8A]">
                  {b.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Used / Voided Paper Serials */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="text-sm font-bold text-[#1E3A8A]">
          ডিজিটাইজড ও ভয়েডকৃত সিরিয়াল (৫০১–১০০০)
        </h3>
        {data.usedOrVoidedSerials.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">
            এখনো কোনো পেপার বুক সিরিয়াল ডিজিটাইজ বা ভয়েড করা হয়নি।
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {data.usedOrVoidedSerials.map((s) => (
              <div
                key={s.serial_number}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#FFFDF7] p-2.5 text-xs"
              >
                <div>
                  <span className="font-bold text-[#1E3A8A]">
                    সিরিয়াল #{formatSerialBn(s.serial_number)}
                  </span>
                  <p className="text-slate-600">
                    {s.participant_name
                      ? `${s.participant_name} (${s.tracking_code})`
                      : s.void_reason || "—"}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 font-bold ${
                    s.status === "ALLOCATED"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-red-100 text-red-800"
                  }`}
                >
                  {s.status === "ALLOCATED" ? "ডিজিটাইজড" : "ভয়েড"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
