"use client";

import { useState } from "react";
import { Loader2, Search } from "lucide-react";
import { DigitalTicketCard } from "@/components/DigitalTicketCard";
import {
  formatBdt,
  getPaymentStatusLabelBn,
  getRegistrationStatusLabelBn,
  isValidBdPhone,
  normalizeBdPhone,
} from "@/lib/bengali";
import type { LookupRegistrationResult } from "@/types/picnic";

interface MyTicketLookupProps {
  initialTracking?: string;
  logoSrc: string;
  eventTitle: string;
  organizerName: string;
  eventDate: string;
  venue: string;
  helplinePhone: string;
}

export function MyTicketLookup({
  initialTracking = "",
  logoSrc,
  eventTitle,
  organizerName,
  eventDate,
  venue,
  helplinePhone,
}: MyTicketLookupProps) {
  const [trackingCode, setTrackingCode] = useState(initialTracking);
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<LookupRegistrationResult[]>([]);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResults([]);

    const trimmedTracking = trackingCode.trim();
    const trimmedPhone = phone.trim();

    if (!trimmedTracking && !trimmedPhone) {
      setError("ট্র্যাকিং কোড অথবা মোবাইল নম্বর দিন।");
      return;
    }
    if (trimmedTracking && trimmedTracking.length < 4) {
      setError("সঠিক ট্র্যাকিং কোড লিখুন (যেমন: ANV27-XXXXXX)।");
      return;
    }
    if (trimmedPhone && !isValidBdPhone(trimmedPhone)) {
      setError("সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।");
      return;
    }

    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (trimmedTracking) params.set("tracking_code", trimmedTracking);
      if (trimmedPhone) params.set("phone", normalizeBdPhone(trimmedPhone));

      const res = await fetch(`/api/v1/registrations/lookup?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "তথ্য পাওয়া যায়নি।");
        return;
      }

      const families = Array.isArray(data?.families)
        ? (data.families as LookupRegistrationResult[])
        : [data as LookupRegistrationResult];
      setResults(families);
    } catch {
      setError("তথ্য খুঁজতে সমস্যা হয়েছে। আবার চেষ্টা করুন।");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleSearch}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 print:hidden"
      >
        <div>
          <label
            htmlFor="lookup-tracking"
            className="mb-1.5 block text-sm font-bold text-slate-800"
          >
            ট্র্যাকিং কোড
          </label>
          <input
            id="lookup-tracking"
            type="text"
            value={trackingCode}
            onChange={(e) => setTrackingCode(e.target.value)}
            placeholder="যেমন: ANV27-A1B2C3"
            className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-base uppercase text-slate-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
          />
        </div>

        <div>
          <label
            htmlFor="lookup-phone"
            className="mb-1.5 block text-sm font-bold text-slate-800"
          >
            মোবাইল নম্বর
          </label>
          <input
            id="lookup-phone"
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="017XXXXXXXX"
            className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
          />
          <p className="mt-1 text-xs text-slate-500">
            ট্র্যাকিং কোড অথবা মোবাইল নম্বর — যেকোনো একটি বা উভয়টি দিয়ে খুঁজতে পারেন।
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
          >
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#1E3A8A] px-5 text-base font-bold text-white hover:bg-[#172554] disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>খোঁজা হচ্ছে...</span>
            </>
          ) : (
            <>
              <Search className="h-5 w-5" />
              <span>আমার টিকিট ও স্ট্যাটাস দেখুন</span>
            </>
          )}
        </button>
      </form>

      {results.map((result) => (
        <div
          key={result.tracking_code}
          className="rounded-2xl border border-amber-300 bg-white p-4 shadow-sm sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 print:hidden">
            <div>
              <p className="text-xs font-semibold text-slate-500">ট্র্যাকিং কোড</p>
              <p className="font-mono text-lg font-bold text-[#1E3A8A]">
                {result.tracking_code}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-[#1E3A8A]">
                {getRegistrationStatusLabelBn(result.registration_status)}
              </span>
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-[#D97706]">
                {getPaymentStatusLabelBn(result.payment_status)}
              </span>
            </div>
          </div>

          <div className="mt-4 space-y-5">
            {result.participants.map((p) => (
              <DigitalTicketCard
                key={p.id}
                logoSrc={logoSrc}
                eventTitle={eventTitle}
                organizerName={organizerName}
                eventDate={eventDate}
                venue={venue}
                helplinePhone={helplinePhone}
                trackingCode={result.tracking_code}
                registrationStatus={result.registration_status}
                paymentStatus={result.payment_status}
                dueAmount={result.due_amount}
                participant={p}
              />
            ))}
          </div>

          <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50/60 p-3 text-xs text-slate-700 print:hidden">
            <p>
              <strong>মোট ফি:</strong> {formatBdt(result.total_amount, true)} •{" "}
              <strong>পরিশোধিত:</strong> {formatBdt(result.paid_amount)} •{" "}
              <strong>বাকি:</strong> {formatBdt(result.due_amount)}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
