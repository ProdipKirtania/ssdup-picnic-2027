"use client";

import { useState } from "react";
import { CheckCircle2, Image as ImageIcon, Plus, XCircle } from "lucide-react";
import { formatBdt, getPaymentMethodLabelBn } from "@/lib/bengali";
import type { SponsorshipRecord } from "@/types/admin";
import type { PaymentMethod } from "@/types/picnic";

interface SponsorshipsTabProps {
  sponsorships: SponsorshipRecord[];
  canCreate: boolean;
  canRecordPayment: boolean;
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

export function SponsorshipsTab({
  sponsorships,
  canCreate,
  canRecordPayment,
  canVerify,
  isSuperAdmin,
  busy,
  setBusy,
  setError,
  onRefresh,
  onPreviewImage,
}: SponsorshipsTabProps) {
  const [sponsorName, setSponsorName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [mobile, setMobile] = useState("");
  const [category, setCategory] = useState("CO_SPONSOR");
  const [committedAmt, setCommittedAmt] = useState("");
  const [sponsorshipDate, setSponsorshipDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [remarks, setRemarks] = useState("");

  const [payTargetId, setPayTargetId] = useState<string | null>(null);
  const [payAmt, setPayAmt] = useState("");
  const [payMethod, setPayMethod] =
    useState<Exclude<PaymentMethod, "SPONSORED">>("CASH");
  const [payTrx, setPayTrx] = useState("");
  const [payDate, setPayDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [payDocUrl, setPayDocUrl] = useState<string | null>(null);
  const [payUploading, setPayUploading] = useState(false);

  async function handleCreateSponsorship(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const amt = Number.parseInt(
        normalizeDigitsLocal(committedAmt).replace(/[^0-9]/g, "") || "0",
        10
      );
      const res = await fetch("/api/v1/admin/sponsorships", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sponsor_name: sponsorName,
          contact_person: contactPerson,
          mobile,
          sponsorship_category: category,
          committed_amount: amt,
          sponsorship_date: sponsorshipDate,
          remarks,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "স্পন্সরশিপ সংরক্ষণ করা যায়নি।");
        return;
      }
      setSponsorName("");
      setContactPerson("");
      setMobile("");
      setCommittedAmt("");
      setRemarks("");
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleAddPayment(e: React.FormEvent, spId: string) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const amt = Number.parseInt(
        normalizeDigitsLocal(payAmt).replace(/[^0-9]/g, "") || "0",
        10
      );
      const res = await fetch(`/api/v1/admin/sponsorships/${spId}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: amt,
          method: payMethod,
          trx_reference: payTrx,
          payment_date: payDate,
          supporting_doc_url: payDocUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "পেমেন্ট যোগ করা যায়নি।");
        return;
      }
      setPayTargetId(null);
      setPayAmt("");
      setPayTrx("");
      setPayDocUrl(null);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyPayment(
    paymentId: string,
    decision: "VERIFIED" | "REJECTED"
  ) {
    let reason = "";
    if (decision === "REJECTED") {
      const ans = window.prompt("বাতিলের কারণ লিখুন (কমপক্ষে ৩ অক্ষর):");
      if (!ans || ans.trim().length < 3) return;
      reason = ans.trim();
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/admin/sponsorships/payments/${paymentId}/verify`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision, reason }),
        }
      );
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

  async function handleVoid(spId: string) {
    const reason = window.prompt("স্পন্সরশিপ ভয়েড করার কারণ লিখুন:");
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/sponsorships/${spId}/void`, {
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

  const active = sponsorships.filter((s) => s.status === "ACTIVE");
  const totalCommitted = active.reduce((s, sp) => s + Number(sp.committed_amount || 0), 0);
  const totalReceived = active.reduce((s, sp) => s + Number(sp.received_amount || 0), 0);
  const totalOutstanding = active.reduce((s, sp) => s + Number(sp.outstanding_amount || 0), 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <p className="text-xs font-semibold text-slate-600">
            মোট প্রতিশ্রুত (Committed)
          </p>
          <p className="mt-1 text-xl font-bold text-[#1E3A8A]">
            {formatBdt(totalCommitted)}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5">
          <p className="text-xs font-semibold text-emerald-900">
            মোট প্রাপ্ত ও যাচাইকৃত (Received)
          </p>
          <p className="mt-1 text-xl font-bold text-emerald-800">
            {formatBdt(totalReceived)}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
          <p className="text-xs font-semibold text-amber-900">
            আদায় বাকি (Outstanding)
          </p>
          <p className="mt-1 text-xl font-bold text-amber-900">
            {formatBdt(totalOutstanding)}
          </p>
        </div>
      </div>

      <p className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-950">
        নিয়ম: স্পন্সরশিপ প্রতিশ্রুতি (Committed) সরাসরি প্রাপ্ত আয় হিসেবে গণ্য হয় না। কিস্তি বা সম্পূর্ণ টাকা পরিশোধ ও যাচাই হলে তবেই মোট আয়ে যুক্ত হবে।
      </p>

      {canCreate && (
        <form
          onSubmit={handleCreateSponsorship}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <h2 className="text-base font-bold text-[#1E3A8A]">
            নতুন স্পন্সরশিপ চুক্তি এন্ট্রি
          </h2>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <input
              type="text"
              required
              value={sponsorName}
              onChange={(e) => setSponsorName(e.target.value)}
              placeholder="স্পন্সর / প্রতিষ্ঠানের নাম *"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <input
              type="text"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              placeholder="যোগাযোগকারীর নাম"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <input
              type="tel"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="মোবাইল নম্বর"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base"
            >
              <option value="TITLE_SPONSOR">টাইটেল স্পন্সর</option>
              <option value="CO_SPONSOR">কো-স্পন্সর</option>
              <option value="FOOD_SPONSOR">খাবার / নাশতা স্পন্সর</option>
              <option value="RAFFLE_SPONSOR">র‍্যাফেল / পুরস্কার স্পন্সর</option>
              <option value="TSHIRT_SPONSOR">টি-শার্ট স্পন্সর</option>
              <option value="OTHER">অন্যান্য স্পন্সরশিপ</option>
            </select>
            <input
              type="text"
              inputMode="numeric"
              required
              value={committedAmt}
              onChange={(e) => setCommittedAmt(e.target.value)}
              placeholder="প্রতিশ্রুত পরিমাণ (৳) *"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <input
              type="date"
              value={sponsorshipDate}
              onChange={(e) => setSponsorshipDate(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="শর্তাবলি / মন্তব্য (ঐচ্ছিক)"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base sm:col-span-3"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] rounded-xl bg-[#1E3A8A] px-5 text-xs font-bold text-white"
          >
            স্পন্সরশিপ সংরক্ষণ করুন
          </button>
        </form>
      )}

      <div className="space-y-3">
        {sponsorships.map((sp) => (
          <div
            key={sp.id}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-sm"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                    {sp.sponsorship_code}
                  </span>
                  <span className="text-sm font-bold text-[#1E3A8A]">
                    {sp.sponsor_name}
                  </span>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                    {sp.sponsorship_category}
                  </span>
                  {sp.status === "VOID" && (
                    <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800">
                      VOID ({sp.void_reason})
                    </span>
                  )}
                </div>
                <p className="mt-1 text-slate-600">
                  {sp.contact_person ? `${sp.contact_person} • ` : ""}
                  {sp.mobile || ""} • তারিখ: {sp.sponsorship_date} • এন্ট্রি:{" "}
                  {sp.recorded_by_name}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-right">
                <div className="rounded-xl bg-slate-50 px-3 py-1.5">
                  <p className="text-[10px] text-slate-500">প্রতিশ্রুত</p>
                  <p className="font-bold text-slate-900">
                    {formatBdt(sp.committed_amount)}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50 px-3 py-1.5">
                  <p className="text-[10px] text-emerald-700">প্রাপ্ত</p>
                  <p className="font-bold text-emerald-800">
                    {formatBdt(sp.received_amount)}
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50 px-3 py-1.5">
                  <p className="text-[10px] text-amber-800">বাকি</p>
                  <p className="font-bold text-amber-900">
                    {formatBdt(sp.outstanding_amount)}
                  </p>
                </div>
              </div>
            </div>

            {sp.status === "ACTIVE" && (
              <div className="flex flex-wrap gap-2">
                {canRecordPayment && (
                  <button
                    type="button"
                    onClick={() =>
                      setPayTargetId(payTargetId === sp.id ? null : sp.id)
                    }
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-emerald-600 px-3 font-bold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>স্পন্সরশিপ পেমেন্ট যোগ করুন</span>
                  </button>
                )}
                {isSuperAdmin && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleVoid(sp.id)}
                    className="min-h-[40px] rounded-xl border border-red-200 px-3 font-bold text-red-700"
                  >
                    ভয়েড
                  </button>
                )}
              </div>
            )}

            {payTargetId === sp.id && (
              <form
                onSubmit={(e) => handleAddPayment(e, sp.id)}
                className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3"
              >
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={payAmt}
                    onChange={(e) => setPayAmt(e.target.value)}
                    placeholder="প্রাপ্ত টাকা (৳) *"
                    className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
                  />
                  <select
                    value={payMethod}
                    onChange={(e) =>
                      setPayMethod(
                        e.target.value as Exclude<PaymentMethod, "SPONSORED">
                      )
                    }
                    className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="CASH">নগদ</option>
                    <option value="BKASH_PRA">বিকাশ</option>
                    <option value="NAGAD">নগদ ব্যাংকিং</option>
                    <option value="BANK">ব্যাংক</option>
                  </select>
                  <input
                    type="text"
                    value={payTrx}
                    onChange={(e) => setPayTrx(e.target.value)}
                    placeholder="TrxID / রেফারেন্স"
                    className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
                  />
                  <input
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold">
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>
                      {payUploading
                        ? "আপলোড হচ্ছে..."
                        : payDocUrl
                        ? "প্রমাণপত্র সংযুক্ত ✓"
                        : "প্রমাণপত্র আপলোড"}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={payUploading}
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setPayUploading(true);
                        try {
                          const fd = new FormData();
                          fd.append("file", f);
                          const r = await fetch("/api/v1/payments/screenshot", {
                            method: "POST",
                            body: fd,
                          });
                          const j = await r.json();
                          if (r.ok && j?.url) setPayDocUrl(j.url);
                        } finally {
                          setPayUploading(false);
                        }
                      }}
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={busy || payUploading}
                    className="min-h-[40px] rounded-xl bg-[#1E3A8A] px-4 font-bold text-white"
                  >
                    জমা দিন
                  </button>
                </div>
              </form>
            )}

            {sp.payments && sp.payments.length > 0 && (
              <div className="space-y-1.5 rounded-xl bg-slate-50 p-2.5">
                <p className="font-bold text-slate-700">পেমেন্ট ইতিহাস:</p>
                {sp.payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 ring-1 ring-slate-200"
                  >
                    <div>
                      <span className="font-mono font-bold text-slate-700">
                        {p.receipt_no}
                      </span>{" "}
                      • {getPaymentMethodLabelBn(p.method)} • {p.payment_date}
                      {p.trx_reference ? ` • Ref: ${p.trx_reference}` : ""}
                      {p.supporting_doc_url && (
                        <button
                          type="button"
                          onClick={() => onPreviewImage(p.supporting_doc_url!)}
                          className="ml-2 text-[#1E3A8A] underline"
                        >
                          প্রমাণ দেখুন
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          p.verification_status === "VERIFIED"
                            ? "bg-emerald-100 text-emerald-800"
                            : p.verification_status === "REJECTED"
                            ? "bg-red-100 text-red-800"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {p.verification_status}
                      </span>
                      <strong className="text-emerald-800">
                        {formatBdt(p.amount)}
                      </strong>
                      {canVerify && p.verification_status === "PENDING" && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleVerifyPayment(p.id, "VERIFIED")}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-600 px-2.5 font-bold text-white"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>যাচাই</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleVerifyPayment(p.id, "REJECTED")}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-red-300 px-2.5 font-bold text-red-700"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>বাতিল</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        {sponsorships.length === 0 && (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
            এখনও কোনো স্পন্সরশিপ রেকর্ড নেই।
          </p>
        )}
      </div>
    </div>
  );
}
