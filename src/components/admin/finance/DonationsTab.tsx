"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Image as ImageIcon,
  Printer,
  X,
  XCircle,
} from "lucide-react";
import { formatBdt, getPaymentMethodLabelBn } from "@/lib/bengali";
import type { DonationRecord } from "@/types/admin";
import type { PaymentMethod } from "@/types/picnic";

interface DonationsTabProps {
  donations: DonationRecord[];
  canCreate: boolean;
  canVerify: boolean;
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

export function DonationsTab({
  donations,
  canCreate,
  canVerify,
  isSuperAdmin,
  busy,
  setBusy,
  setError,
  onRefresh,
  onPreviewImage,
}: DonationsTabProps) {
  const [donorName, setDonorName] = useState("");
  const [donorPhone, setDonorPhone] = useState("");
  const [donorAddress, setDonorAddress] = useState("");
  const [donorDate, setDonorDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [donorMethod, setDonorMethod] =
    useState<Exclude<PaymentMethod, "SPONSORED">>("CASH");
  const [donorAmount, setDonorAmount] = useState("");
  const [donorRef, setDonorRef] = useState("");
  const [donorNotes, setDonorNotes] = useState("");
  const [docUrl, setDocUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [receiptDonation, setReceiptDonation] = useState<DonationRecord | null>(
    null
  );

  async function handleAddDonation(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const amt = Number.parseInt(
        normalizeDigitsLocal(donorAmount).replace(/[^0-9]/g, "") || "0",
        10
      );
      const res = await fetch("/api/v1/admin/donations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          donor_name: donorName,
          phone: donorPhone,
          address: donorAddress,
          donation_date: donorDate,
          category: "DONATION",
          method: donorMethod,
          amount: amt,
          reference: donorRef,
          supporting_doc_url: docUrl,
          notes: donorNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "অনুদান সংরক্ষণ করা যায়নি।");
        return;
      }
      setDonorName("");
      setDonorPhone("");
      setDonorAddress("");
      setDonorAmount("");
      setDonorRef("");
      setDonorNotes("");
      setDocUrl(null);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify(id: string, decision: "VERIFIED" | "REJECTED") {
    let reason = "";
    if (decision === "REJECTED") {
      const ans = window.prompt("অনুদান বাতিলের কারণ লিখুন (কমপক্ষে ৩ অক্ষর):");
      if (!ans || ans.trim().length < 3) return;
      reason = ans.trim();
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/donations/${id}/verify`, {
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
    const reason = window.prompt("অনুদান ভয়েড করার কারণ লিখুন:");
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/donations/${id}/void`, {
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

  const donationItems = donations.filter((d) => d.category !== "SPONSORSHIP");
  const filtered = donationItems.filter((d) => {
    if (statusFilter === "ALL") return true;
    if (statusFilter === "VOID") return d.status === "VOID";
    return (
      d.status === "ACTIVE" &&
      (d.verification_status || "VERIFIED") === statusFilter
    );
  });

  const verifiedSum = donationItems
    .filter(
      (d) =>
        d.status === "ACTIVE" &&
        (d.verification_status || "VERIFIED") === "VERIFIED"
    )
    .reduce((s, d) => s + Number(d.amount || 0), 0);
  const pendingSum = donationItems
    .filter(
      (d) => d.status === "ACTIVE" && d.verification_status === "PENDING"
    )
    .reduce((s, d) => s + Number(d.amount || 0), 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5">
          <p className="text-xs font-semibold text-emerald-900">
            যাচাইকৃত মোট অনুদান (টিকিট ও স্পন্সরশিপ থেকে পৃথক)
          </p>
          <p className="mt-1 text-xl font-bold text-emerald-800">
            {formatBdt(verifiedSum)}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
          <p className="text-xs font-semibold text-amber-900">
            যাচাই অপেক্ষমাণ ডিজিটাল অনুদান
          </p>
          <p className="mt-1 text-xl font-bold text-amber-800">
            {formatBdt(pendingSum)}
          </p>
        </div>
      </div>

      {canCreate && (
        <form
          onSubmit={handleAddDonation}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <h2 className="text-base font-bold text-[#1E3A8A]">
            নতুন অনুদান এন্ট্রি (Donation)
          </h2>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <input
              type="text"
              required
              value={donorName}
              onChange={(e) => setDonorName(e.target.value)}
              placeholder="দাতার নাম *"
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
              value={donorAddress}
              onChange={(e) => setDonorAddress(e.target.value)}
              placeholder="ঠিকানা / বিল্ডিং (ঐচ্ছিক)"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <select
              value={donorMethod}
              onChange={(e) =>
                setDonorMethod(
                  e.target.value as Exclude<PaymentMethod, "SPONSORED">
                )
              }
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base"
            >
              <option value="CASH">নগদ (তাৎক্ষণিক অনুমোদিত)</option>
              <option value="BKASH_PRA">বিকাশ (যাচাই অপেক্ষমাণ)</option>
              <option value="NAGAD">নগদ ব্যাংকিং (যাচাই অপেক্ষমাণ)</option>
              <option value="ROCKET">রকেট (যাচাই অপেক্ষমাণ)</option>
              <option value="BANK">ব্যাংক (যাচাই অপেক্ষমাণ)</option>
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
              type="date"
              value={donorDate}
              onChange={(e) => setDonorDate(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <input
              type="text"
              value={donorRef}
              onChange={(e) => setDonorRef(e.target.value)}
              placeholder="রেফারেন্স / TrxID (ঐচ্ছিক)"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <input
              type="text"
              value={donorNotes}
              onChange={(e) => setDonorNotes(e.target.value)}
              placeholder="মন্তব্য (ঐচ্ছিক)"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base sm:col-span-2"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100">
              <ImageIcon className="h-4 w-4" />
              <span>
                {uploading
                  ? "আপলোড হচ্ছে..."
                  : docUrl
                  ? "প্রমাণপত্র সংযুক্ত ✓"
                  : "প্রমাণপত্র / রিসিট ছবি (ঐচ্ছিক)"}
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
                    if (r.ok && j?.url) setDocUrl(j.url);
                  } finally {
                    setUploading(false);
                  }
                }}
              />
            </label>
            <button
              type="submit"
              disabled={busy || uploading}
              className="min-h-[44px] rounded-xl bg-[#1E3A8A] px-5 text-xs font-bold text-white disabled:opacity-60"
            >
              অনুদান সংরক্ষণ করুন
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ["ALL", "সব অনুদান"],
            ["VERIFIED", "যাচাইকৃত"],
            ["PENDING", "অপেক্ষমাণ"],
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
        {filtered.map((d) => {
          const vs = d.verification_status || "VERIFIED";
          return (
            <div
              key={d.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-xs shadow-sm"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {d.receipt_no && (
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                      {d.receipt_no}
                    </span>
                  )}
                  <span className="text-sm font-bold text-[#1E3A8A]">
                    {d.donor_name}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      d.status === "VOID"
                        ? "bg-slate-200 text-slate-700"
                        : vs === "VERIFIED"
                        ? "bg-emerald-100 text-emerald-800"
                        : vs === "REJECTED"
                        ? "bg-red-100 text-red-800"
                        : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    {d.status === "VOID" ? "VOID" : vs}
                  </span>
                </div>
                <p className="text-slate-600">
                  {getPaymentMethodLabelBn(d.method)} • তারিখ:{" "}
                  {d.donation_date || d.created_at.slice(0, 10)} • এন্ট্রি:{" "}
                  {d.recorded_by_name}
                  {d.reference ? ` • Ref: ${d.reference}` : ""}
                  {d.address ? ` • ${d.address}` : ""}
                  {d.status === "VOID" ? ` • VOID (${d.void_reason})` : ""}
                </p>
                {d.supporting_doc_url && (
                  <button
                    type="button"
                    onClick={() => onPreviewImage(d.supporting_doc_url!)}
                    className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] underline"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>প্রমাণপত্র দেখুন</span>
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`text-sm font-bold ${
                    d.status === "VOID" || vs === "REJECTED"
                      ? "text-slate-400 line-through"
                      : "text-emerald-700"
                  }`}
                >
                  {formatBdt(d.amount)}
                </span>
                {canVerify && d.status === "ACTIVE" && vs === "PENDING" && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleVerify(d.id, "VERIFIED")}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-emerald-600 px-3 font-bold text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>যাচাই</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleVerify(d.id, "REJECTED")}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-red-300 px-3 font-bold text-red-700"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>বাতিল</span>
                    </button>
                  </>
                )}
                {d.status === "ACTIVE" && vs === "VERIFIED" && (
                  <button
                    type="button"
                    onClick={() => setReceiptDonation(d)}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-300 px-3 font-bold text-[#1E3A8A]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>রিসিট</span>
                  </button>
                )}
                {isSuperAdmin && d.status === "ACTIVE" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleVoid(d.id)}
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
            কোনো অনুদান রেকর্ড পাওয়া যায়নি।
          </p>
        )}
      </div>

      {receiptDonation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="অনুদান রিসিট"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:static print:bg-white print:p-0"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl print:shadow-none">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 print:hidden">
              <h3 className="text-base font-bold text-[#1E3A8A]">
                অনুদান গ্রহণ রিসিট
              </h3>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-[#1E3A8A] px-3 text-xs font-bold text-white"
                >
                  <Printer className="h-4 w-4" />
                  <span>প্রিন্ট</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptDonation(null)}
                  className="min-h-[38px] rounded-lg border border-slate-300 px-2.5"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="mt-4 space-y-2 text-xs">
              <div className="text-center">
                <p className="text-sm font-bold text-[#1E3A8A]">
                  সবুজবাগ সার্বজনীন দুর্গাপূজা উদযাপন পরিষদ (SSDuP)
                </p>
                <p className="text-[11px] text-slate-600">
                  সার্বজনীন আনন্দ ভ্রমণ ২০২৭ — অনুদান রিসিট
                </p>
              </div>
              <div className="mt-3 space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex justify-between">
                  <span>রিসিট নং:</span>
                  <strong className="font-mono">
                    {receiptDonation.receipt_no || receiptDonation.id.slice(0, 8)}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span>দাতার নাম:</span>
                  <strong>{receiptDonation.donor_name}</strong>
                </div>
                {receiptDonation.phone && (
                  <div className="flex justify-between">
                    <span>মোবাইল:</span>
                    <strong>{receiptDonation.phone}</strong>
                  </div>
                )}
                {receiptDonation.address && (
                  <div className="flex justify-between">
                    <span>ঠিকানা:</span>
                    <strong>{receiptDonation.address}</strong>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>তারিখ ও মাধ্যম:</span>
                  <strong>
                    {receiptDonation.donation_date ||
                      receiptDonation.created_at.slice(0, 10)}{" "}
                    ({getPaymentMethodLabelBn(receiptDonation.method)})
                  </strong>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm text-emerald-800">
                  <span>অনুদানের পরিমাণ:</span>
                  <strong>{formatBdt(receiptDonation.amount)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>এন্ট্রি / যাচাইকারী:</span>
                  <span>
                    {receiptDonation.recorded_by_name} /{" "}
                    {receiptDonation.verified_by_name || "-"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
