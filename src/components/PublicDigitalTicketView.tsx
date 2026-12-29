"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Ban,
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Home,
  Loader2,
  Lock,
  MapPin,
  Phone,
  Printer,
  Share2,
  ShieldAlert,
  Ticket,
  UserCheck,
  UserCircle2,
  Utensils,
} from "lucide-react";
import { ParticipantPhotoCapture } from "@/components/ParticipantPhotoCapture";
import { PersonalizedGreetingCard } from "@/components/PersonalizedGreetingCard";
import { QrCodeImage } from "@/components/QrCodeImage";
import {
  formatBdt,
  formatSerialBn,
  getRegistrationStatusLabelBn,
} from "@/lib/bengali";
import { downloadDigitalTicketPdf } from "@/lib/ticket-pdf";
import { buildTicketQrUrl, getPaymentBadgeMeta } from "@/lib/ticket-url";
import type { PaymentMethodMasterRecord } from "@/types/picnic";
import type {
  PublicDigitalTicketData,
  PublicTicketSearchResult,
} from "@/types/ticket";

function formatDeadlineBn(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("bn-BD", {
    timeZone: "Asia/Dhaka",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface PublicDigitalTicketViewProps {
  ticket: PublicDigitalTicketData;
  logoSrc: string;
  eventTitle: string;
  organizerName: string;
  eventDate: string;
  venue: string;
  helplinePhone: string;
}

export function PublicDigitalTicketView({
  ticket,
  logoSrc,
  eventTitle,
  organizerName,
  eventDate,
  venue,
  helplinePhone,
}: PublicDigitalTicketViewProps) {
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [showPhotoUpload, setShowPhotoUpload] = useState(false);
  const [localPhotoStatus, setLocalPhotoStatus] = useState(
    ticket.photo_status ?? "NONE"
  );
  const [ownerPhone, setOwnerPhone] = useState("");
  const [verifyingOwner, setVerifyingOwner] = useState(false);
  const [ownerError, setOwnerError] = useState<string | null>(null);
  const [verifiedOwnerResult, setVerifiedOwnerResult] =
    useState<PublicTicketSearchResult | null>(null);
  const [activeMfsMethods, setActiveMfsMethods] = useState<
    PaymentMethodMasterRecord[]
  >([]);
  const [payMethodCode, setPayMethodCode] = useState<"BKASH" | "NAGAD">("BKASH");
  const [paySenderPhone, setPaySenderPhone] = useState("");
  const [payTrxId, setPayTrxId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [paySuccessMsg, setPaySuccessMsg] = useState<string | null>(null);

  const canonicalTicketId =
    ticket.ticket_code ||
    ticket.public_ticket_id ||
    (ticket.ticket_serial
      ? `SSDUP-${String(ticket.ticket_serial).padStart(4, "0")}`
      : "");

  useEffect(() => {
    if (
      ticket.status === "PAYMENT_PENDING" ||
      ticket.canonical_state === "PAYMENT_PENDING"
    ) {
      fetch("/api/v1/payment-methods")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          const rawList = d?.payment_methods ?? d?.methods;
          if (Array.isArray(rawList)) {
            const mfs = (rawList as PaymentMethodMasterRecord[]).filter(
              (m) => m.code === "BKASH" || m.code === "NAGAD"
            );
            setActiveMfsMethods(mfs);
            if (mfs[0]) {
              setPayMethodCode(mfs[0].code === "NAGAD" ? "NAGAD" : "BKASH");
            }
          }
        })
        .catch(() => {});
    }
  }, [ticket.status, ticket.canonical_state]);

  async function handleVerifyBookingOwner(e: React.FormEvent) {
    e.preventDefault();
    if (!canonicalTicketId) return;
    setVerifyingOwner(true);
    setOwnerError(null);
    try {
      const res = await fetch("/api/v1/tickets/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticket_id: canonicalTicketId,
          mobile: ownerPhone.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ticket) {
        setOwnerError(
          data?.message_bn ||
            "দুঃখিত! প্রদত্ত মোবাইল নম্বরটি এই টিকিটের সাথে মেলেনি।"
        );
        return;
      }
      setVerifiedOwnerResult(data.ticket as PublicTicketSearchResult);
      setPaySenderPhone(ownerPhone.trim());
      setPayAmount(
        String(data.ticket.due_amount || data.ticket.fee_snapshot || "")
      );
    } catch {
      setOwnerError("নেটওয়ার্ক ত্রুটি হয়েছে। আবার চেষ্টা করুন।");
    } finally {
      setVerifyingOwner(false);
    }
  }

  if (ticket.status === "INVALID" || ticket.canonical_state === "INVALID") {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <div
          data-testid="qr-status-card-invalid"
          className="rounded-3xl border-2 border-red-300 bg-white p-6 text-center shadow-md sm:p-8"
        >
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-100 text-red-700">
            <ShieldAlert className="h-9 w-9" />
          </div>
          <span className="mt-3 inline-flex rounded-full border border-red-300 bg-red-50 px-3 py-1 text-xs font-extrabold text-red-800">
            INVALID QR / UNKNOWN TICKET
          </span>
          <h1 className="mt-3 text-xl font-bold text-red-900 sm:text-2xl">
            অবৈধ বা মেয়াদোত্তীর্ণ টিকিট লিংক
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-700">
            {ticket.message_bn ||
              "দুঃখিত, এই ডিজিটাল টিকিটটি খুঁজে পাওয়া যায়নি। অনুগ্রহ করে সঠিক QR কোড স্ক্যান করুন অথবা আপনার Ticket ID দিয়ে টিকিট খুঁজুন।"}
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link
              href="/my-ticket"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#286B50] px-5 text-sm font-bold text-white hover:bg-[#1E533E]"
            >
              <Ticket className="h-4 w-4 text-[#F5C65D]" />
              <span>আমার টিকিট খুঁজুন</span>
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#286B50]/25 bg-[#FFF8E9] px-5 text-sm font-bold text-[#286B50] hover:bg-[#DFF0E3]"
            >
              <Home className="h-4 w-4" />
              <span>হোম পেজে যান</span>
            </Link>
          </div>
        </div>
        <PersonalizedGreetingCard
          state="INVALID"
          eventDateBn={eventDate}
          venueBn={venue}
        />
      </div>
    );
  }

  if (ticket.status === "AVAILABLE" || ticket.canonical_state === "AVAILABLE") {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <div
          data-testid="qr-status-card-available"
          className="rounded-3xl border-2 border-emerald-400 bg-gradient-to-br from-[#DFF0E3]/75 via-white to-[#FFF8E9]/50 p-6 text-center shadow-md sm:p-8"
        >
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <span className="mt-3 inline-flex rounded-full border border-emerald-400 bg-emerald-100 px-3.5 py-1 text-xs font-extrabold text-emerald-900">
            AVAILABLE • বিক্রির জন্য উপলব্ধ
          </span>
          {canonicalTicketId && (
            <p className="mt-3 font-mono text-2xl font-extrabold text-[#286B50]">
              {canonicalTicketId}
            </p>
          )}
          <h1 className="mt-2 text-xl font-bold text-[#1B4936] sm:text-2xl">
            টিকিটটি বর্তমানে বিক্রির জন্য উপলব্ধ।
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-700">
            {eventTitle} — {eventDate} ({venue})
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link
              href="/register"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#286B50] px-6 text-sm font-bold text-white shadow-sm hover:bg-[#1E533E]"
            >
              <Ticket className="h-4 w-4 text-[#F5C65D]" />
              <span>টিকিট বুক / রেজিস্ট্রেশন করুন</span>
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#286B50]/25 bg-white px-5 text-sm font-bold text-[#286B50] hover:bg-[#DFF0E3]"
            >
              <Home className="h-4 w-4" />
              <span>হোম পেজে যান</span>
            </Link>
          </div>
        </div>
        <PersonalizedGreetingCard
          state="AVAILABLE"
          ticketIds={canonicalTicketId ? [canonicalTicketId] : []}
          eventDateBn={eventDate}
          venueBn={venue}
        />
      </div>
    );
  }

  if (ticket.status === "BOOKED" || ticket.canonical_state === "BOOKED") {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <div
          data-testid="qr-status-card-booked"
          className="rounded-3xl border-2 border-blue-300 bg-gradient-to-br from-blue-50 via-white to-[#FFF8E9]/40 p-6 text-center shadow-md sm:p-8"
        >
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
            <UserCheck className="h-9 w-9" />
          </div>
          <span className="mt-3 inline-flex rounded-full border border-blue-300 bg-blue-100 px-3.5 py-1 text-xs font-extrabold text-blue-900">
            BOOKED / RESERVED
          </span>
          {canonicalTicketId && (
            <p className="mt-3 font-mono text-2xl font-extrabold text-blue-950">
              {canonicalTicketId}
            </p>
          )}
          <h1 className="mt-2 text-xl font-bold text-blue-950 sm:text-2xl">
            এই টিকিটটি ইতোমধ্যে বুক করা হয়েছে।
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-700">
            নিরাপত্তার কারণে অপরিচিত দর্শনার্থীর জন্য বুকিংকারীর ব্যক্তিগত তথ্য গোপন রাখা হয়েছে। একই টিকিট পুনরায় বুক করা যাবে না।
          </p>
          {ticket.booking_status && (
            <p className="mt-2 inline-block rounded-xl bg-blue-100/70 px-3 py-1 text-xs font-bold text-blue-900">
              বুকিং অবস্থা: {ticket.booking_status}
            </p>
          )}
          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link
              href="/my-ticket"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#286B50] px-5 text-sm font-bold text-white hover:bg-[#1E533E]"
            >
              <Ticket className="h-4 w-4 text-[#F5C65D]" />
              <span>টিকিট যাচাই করুন</span>
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 text-sm font-bold text-slate-800 hover:bg-slate-50"
            >
              <Home className="h-4 w-4" />
              <span>হোম পেজে যান</span>
            </Link>
          </div>
        </div>
        <PersonalizedGreetingCard
          state="BOOKED"
          ticketIds={canonicalTicketId ? [canonicalTicketId] : []}
          eventDateBn={eventDate}
          venueBn={venue}
        />
      </div>
    );
  }

  if (
    ticket.status === "PAYMENT_PENDING" ||
    ticket.canonical_state === "PAYMENT_PENDING"
  ) {
    const deadlineText = formatDeadlineBn(
      verifiedOwnerResult?.payment_deadline_at ??
        ticket.payment_deadline_at ??
        ticket.reserved_until
    );
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <div
          data-testid="qr-status-card-payment-pending"
          className="rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-white to-[#FFF8E9] p-6 shadow-md sm:p-8"
        >
          <div className="text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
              <Clock className="h-9 w-9" />
            </div>
            <span className="mt-3 inline-flex rounded-full border border-amber-300 bg-amber-100 px-3.5 py-1 text-xs font-extrabold text-amber-950">
              PAYMENT PENDING • পেমেন্ট অপেক্ষমাণ
            </span>
            {canonicalTicketId && (
              <p className="mt-3 font-mono text-2xl font-extrabold text-[#286B50]">
                {canonicalTicketId}
              </p>
            )}
            <h1 className="mt-2 text-xl font-bold text-amber-950 sm:text-2xl">
              আপনার টিকিট বুক করা হয়েছে। অনুগ্রহ করে পেমেন্ট সম্পন্ন করুন।
            </h1>
            {deadlineText && (
              <p className="mt-2 inline-block rounded-xl border border-amber-200 bg-white px-3.5 py-1.5 text-xs font-bold text-amber-900">
                পেমেন্টের সময়সীমা: {deadlineText}
              </p>
            )}
          </div>

          {!verifiedOwnerResult ? (
            <form
              onSubmit={handleVerifyBookingOwner}
              className="mt-5 space-y-3 rounded-2xl border border-amber-200 bg-white p-4 text-left"
            >
              <div className="flex items-start gap-2 text-xs text-slate-700">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  নিরাপত্তার স্বার্থে পেমেন্ট সম্পন্ন করতে (Pay Now) নিবন্ধিত মোবাইল নম্বর দিয়ে মালিকানা যাচাই করুন। অন্য কেউ আপনার পেমেন্ট লিংক দেখতে পারবে না।
                </span>
              </div>
              <input
                type="tel"
                required
                value={ownerPhone}
                onChange={(e) => setOwnerPhone(e.target.value)}
                placeholder="নিবন্ধিত মোবাইল নম্বর (যেমন: 017XXXXXXXX)"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
              {ownerError && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
                  {ownerError}
                </p>
              )}
              <button
                type="submit"
                disabled={verifyingOwner}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#286B50] px-4 text-sm font-bold text-white hover:bg-[#1E533E] disabled:opacity-60"
              >
                {verifyingOwner ? "যাচাই হচ্ছে..." : "পেমেন্ট করুন / Pay Now"}
              </button>
            </form>
          ) : (
            <div className="mt-5 space-y-3 rounded-2xl border border-amber-200 bg-white p-4 text-left text-xs text-slate-800">
              <p className="font-bold text-[#286B50]">
                অংশগ্রহণকারী: {verifiedOwnerResult.participant_name} • বকেয়া:{" "}
                {formatBdt(
                  verifiedOwnerResult.due_amount || verifiedOwnerResult.fee_snapshot,
                  true
                )}
              </p>
              {paySuccessMsg && (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 font-bold text-emerald-900">
                  {paySuccessMsg}
                </div>
              )}
              {(verifiedOwnerResult.payment_status === "UNPAID" ||
                verifiedOwnerResult.payment_status === "REJECTED" ||
                verifiedOwnerResult.payment_status === "PARTIAL") &&
              !paySuccessMsg ? (
                activeMfsMethods.length > 0 ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setPayBusy(true);
                      setPayError(null);
                      try {
                        const res = await fetch("/api/v1/registrations/pay-later", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            booking_ref: verifiedOwnerResult.ticket_id,
                            mobile: ownerPhone.trim(),
                            method: payMethodCode,
                            amount: Number.parseInt(
                              payAmount ||
                                String(
                                  verifiedOwnerResult.due_amount ||
                                    verifiedOwnerResult.fee_snapshot ||
                                    0
                                ),
                              10
                            ),
                            sender_phone: paySenderPhone,
                            trx_id: payTrxId,
                          }),
                        });
                        const data = await res.json();
                        if (!res.ok) {
                          setPayError(data?.message_bn || "পেমেন্ট জমা দেওয়া যায়নি।");
                          return;
                        }
                        setPaySuccessMsg(data.message_bn);
                        setPayTrxId("");
                      } catch {
                        setPayError("নেটওয়ার্ক ত্রুটি হয়েছে।");
                      } finally {
                        setPayBusy(false);
                      }
                    }}
                    className="space-y-2.5"
                  >
                    <div className="flex flex-wrap gap-2">
                      {activeMfsMethods.map((pm) => (
                        <button
                          key={pm.id}
                          type="button"
                          onClick={() =>
                            setPayMethodCode(pm.code === "NAGAD" ? "NAGAD" : "BKASH")
                          }
                          className={`min-h-[38px] rounded-xl border px-3 text-xs font-bold ${
                            payMethodCode === pm.code
                              ? "border-[#286B50] bg-[#286B50] text-white"
                              : "border-slate-300 bg-[#FFF8E9]"
                          }`}
                        >
                          {pm.name_bn} ({pm.receiving_account_number})
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <input
                        type="tel"
                        required
                        value={paySenderPhone}
                        onChange={(e) => setPaySenderPhone(e.target.value)}
                        placeholder="প্রেরক নম্বর"
                        className="min-h-[40px] rounded-xl border border-slate-300 px-3"
                      />
                      <input
                        type="text"
                        required
                        value={payTrxId}
                        onChange={(e) => setPayTrxId(e.target.value)}
                        placeholder="TrxID"
                        className="min-h-[40px] rounded-xl border border-slate-300 px-3 font-mono uppercase"
                      />
                      <input
                        type="number"
                        min={1}
                        required
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        placeholder="টাকা"
                        className="min-h-[40px] rounded-xl border border-slate-300 px-3"
                      />
                    </div>
                    {payError && (
                      <p className="rounded-lg bg-red-50 px-3 py-2 font-bold text-red-700">
                        {payError}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={payBusy}
                      className="min-h-[42px] w-full rounded-xl bg-[#286B50] px-4 font-bold text-white disabled:opacity-50"
                    >
                      {payBusy ? "জমা হচ্ছে..." : "পেমেন্ট তথ্য জমা দিন"}
                    </button>
                  </form>
                ) : (
                  <p className="font-semibold text-amber-900">
                    অনুগ্রহ করে আয়োজক কমিটির বুথ বা হেল্পলাইন ({helplinePhone}) এর মাধ্যমে পেমেন্ট সম্পন্ন করুন।
                  </p>
                )
              ) : (
                <p className="font-semibold text-amber-900">
                  আপনার পেমেন্টের তথ্য যাচাইয়ের জন্য অপেক্ষমাণ রয়েছে। অনুমোদিত হলেই এই QR টিকিট সক্রিয় হবে।
                </p>
              )}
            </div>
          )}
        </div>
        <PersonalizedGreetingCard
          state="PAYMENT_PENDING"
          participantName={verifiedOwnerResult?.participant_name}
          ticketIds={canonicalTicketId ? [canonicalTicketId] : []}
          eventDateBn={eventDate}
          venueBn={venue}
        />
      </div>
    );
  }

  if (
    ticket.status === "REVOKED" ||
    ticket.status === "CANCELLED" ||
    ticket.status === "EXPIRED" ||
    ticket.canonical_state === "CANCELLED" ||
    ticket.canonical_state === "EXPIRED"
  ) {
    const isExpired =
      ticket.status === "EXPIRED" || ticket.canonical_state === "EXPIRED";
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <div
          data-testid={
            isExpired ? "qr-status-card-expired" : "qr-status-card-cancelled"
          }
          className="rounded-3xl border-2 border-slate-300 bg-slate-50 p-6 text-center shadow-md sm:p-8"
        >
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-200 text-slate-700">
            <Ban className="h-9 w-9" />
          </div>
          <span className="mt-3 inline-flex rounded-full border border-slate-300 bg-slate-200 px-3.5 py-1 text-xs font-extrabold text-slate-800">
            {isExpired ? "EXPIRED • মেয়াদোত্তীর্ণ" : "CANCELLED • বাতিলকৃত"}
          </span>
          <h1 className="mt-3 text-xl font-bold text-slate-900 sm:text-2xl">
            {isExpired
              ? "এই টিকিটের মেয়াদোত্তীর্ণ হয়েছে"
              : "এই টিকিটটি বাতিল করা হয়েছে"}
          </h1>
          {canonicalTicketId ? (
            <p className="mt-1 font-mono text-sm font-bold text-slate-700">
              Ticket ID: {canonicalTicketId}
            </p>
          ) : ticket.ticket_serial ? (
            <p className="mt-1 font-mono text-sm font-bold text-slate-700">
              টিকিট নং #{formatSerialBn(ticket.ticket_serial)}
            </p>
          ) : null}
          <p className="mt-2 text-sm leading-relaxed text-slate-700">
            {ticket.message_bn ||
              "এই টিকিটটি বর্তমানে ব্যবহারের জন্য বৈধ নয়। প্রয়োজনে আয়োজক কমিটির সাথে যোগাযোগ করুন।"}
          </p>
          {helplinePhone && (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-sm font-bold text-[#286B50] ring-1 ring-slate-200">
              <Phone className="h-4 w-4" />
              <span>হেল্পলাইন: {helplinePhone}</span>
            </p>
          )}
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link
              href="/register"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#286B50] px-5 text-sm font-bold text-white"
            >
              <Ticket className="h-4 w-4 text-[#F5C65D]" />
              <span>নতুন রেজিস্ট্রেশন করুন</span>
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 text-sm font-bold text-slate-800"
            >
              <Home className="h-4 w-4" />
              <span>মূল পাতায় ফিরে যান</span>
            </Link>
          </div>
        </div>
        <PersonalizedGreetingCard
          state={isExpired ? "EXPIRED" : "CANCELLED"}
          eventDateBn={eventDate}
          venueBn={venue}
        />
      </div>
    );
  }

  const serial = ticket.ticket_serial ?? 0;
  const serialBn = formatSerialBn(serial);
  const trackingCode = ticket.tracking_code || "";
  const paymentStatus = ticket.payment_status || "UNPAID";
  const registrationStatus = ticket.registration_status || "PENDING";
  const paymentMeta = getPaymentBadgeMeta(paymentStatus);
  const qrUrl = ticket.qr_token ? buildTicketQrUrl(ticket.qr_token) : "";
  const effectiveTicketId =
    canonicalTicketId || `SSDUP-${String(serial).padStart(4, "0")}`;
  const isPaid = paymentStatus === "PAID" || paymentStatus === "FREE";
  const greetingState = ticket.already_checked_in
    ? "CHECKED_IN"
    : ticket.ticket_inventory_status === "RESERVED" && !isPaid
    ? "PAYMENT_PENDING"
    : !isPaid
    ? "PAYMENT_PENDING"
    : "ASSIGNED";

  async function handleDownloadPdf() {
    if (!ticket.qr_token || !ticket.name) return;
    setDownloadingPdf(true);
    try {
      await downloadDigitalTicketPdf({
        logoSrc,
        eventTitle,
        organizerName,
        eventDate,
        venue,
        helplinePhone,
        trackingCode,
        ticketSerial: serial,
        ticketCode: ticket.ticket_code,
        name: ticket.name,
        ageCategoryLabelBn: ticket.age_category_label_bn || "",
        feeSnapshot: ticket.fee_snapshot ?? 0,
        foodPreference: ticket.food_preference || "আমিষ",
        tshirtSize: ticket.tshirt_size || "NONE",
        registrationStatus,
        paymentStatus,
        dueAmount: ticket.due_amount,
        qrToken: ticket.qr_token,
        photoUrl:
          ticket.photo_status === "APPROVED" ? ticket.photo_url ?? null : null,
      });
    } finally {
      setDownloadingPdf(false);
    }
  }

  function handleShareWhatsApp() {
    const shareUrl = qrUrl || (typeof window !== "undefined" ? window.location.href : "");
    const text = encodeURIComponent(
      `${eventTitle}\nঅংশগ্রহণকারী: ${ticket.name}\nটিকিট নং: #${serialBn}\nপেমেন্ট: ${paymentMeta.label_bn}\nডিজিটাল টিকিট: ${shareUrl}`
    );
    window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="print:hidden">
        <PersonalizedGreetingCard
          state={greetingState}
          participantName={ticket.name}
          ticketIds={[effectiveTicketId]}
          checkedInAt={ticket.checked_in_at}
          eventDateBn={eventDate}
          venueBn={venue}
        />
      </div>
      {isPaid && (
        <div
          data-testid="qr-status-card-sold"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-red-300 bg-red-50 px-4 py-2.5 text-red-900 print:hidden"
        >
          <span className="inline-flex items-center gap-2 text-xs font-extrabold sm:text-sm">
            <span className="rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
              SOLD
            </span>
            <span>এই টিকিটটি ইতোমধ্যে বিক্রি হয়েছে।</span>
          </span>
          <span className="font-mono text-xs font-bold text-red-800">
            নিবন্ধন অবস্থা: {getRegistrationStatusLabelBn(registrationStatus)}
          </span>
        </div>
      )}
      <article className="overflow-hidden rounded-3xl border-2 border-[#286B50] bg-white shadow-xl">
        {/* Top Branded Header */}
        <header className="bg-gradient-to-br from-[#286B50] to-[#1D513C] p-4 text-white sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="shrink-0 overflow-hidden rounded-2xl bg-white p-1.5 shadow-sm">
                <Image
                  src={logoSrc}
                  alt={organizerName}
                  width={56}
                  height={56}
                  className="h-12 w-12 object-contain sm:h-14 sm:w-14"
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#F5C65D]">
                  {organizerName}
                </p>
                <h1 className="text-lg font-extrabold leading-snug sm:text-2xl">
                  {eventTitle}
                </h1>
              </div>
            </div>

            <div className="shrink-0 rounded-2xl border-2 border-[#F5C65D] bg-[#FFF8E9] px-3 py-1.5 text-center text-[#1B4936]">
              <p className="text-[10px] font-bold uppercase">টিকিট আইডি</p>
              <p className="font-mono text-base font-extrabold leading-tight text-[#286B50] sm:text-lg">
                {ticket.ticket_code || `SSDUP-${String(serial).padStart(4, "0")}`}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-1.5 rounded-2xl bg-white/10 px-3.5 py-2.5 text-xs text-[#DFF0E3] sm:flex-row sm:items-center sm:justify-between sm:text-sm">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <CalendarDays className="h-4 w-4 shrink-0 text-[#F5C65D]" />
              {eventDate}
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <MapPin className="h-4 w-4 shrink-0 text-[#F5C65D]" />
              {venue}
            </span>
          </div>
        </header>

        <div className="space-y-4 p-4 sm:p-6">
          {/* Highlighted Participant Name Banner (+ Approved Portrait) */}
          <div className="flex flex-col gap-3 rounded-2xl border-2 border-[#286B50]/35 bg-gradient-to-r from-[#DFF0E3] via-[#ECF7EF] to-[#FFF8E9] p-4 shadow-xs sm:flex-row sm:items-center">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-[#286B50]/40 bg-white shadow-xs sm:h-24 sm:w-24">
              {ticket.photo_status === "APPROVED" && ticket.photo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={ticket.photo_url}
                  alt={ticket.name || "অংশগ্রহণকারী"}
                  className="h-full w-full object-cover"
                />
              ) : (
                <UserCircle2 className="h-12 w-12 text-[#78A98B]" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-wide text-[#286B50]">
                অংশগ্রহণকারীর নাম
              </p>
              <p
                data-testid="ticket-participant-name"
                className="mt-1 text-2xl font-extrabold tracking-tight text-[#26352D] sm:text-3xl"
              >
                {ticket.name}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                {ticket.public_ticket_id && (
                  <p className="font-mono text-xs font-bold text-[#286B50]">
                    Ticket ID: {ticket.public_ticket_id}
                  </p>
                )}
                {localPhotoStatus === "PENDING" && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
                    ছবি যাচাইয়ের অপেক্ষায়
                  </span>
                )}
                {localPhotoStatus === "REJECTED" && (
                  <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
                    ছবি বাতিল: {ticket.photo_rejection_reason || "নতুন ছবি দিন"}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Prominent Payment Status Indicator */}
          <div
            data-testid="ticket-payment-badge"
            className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 px-4 py-3 ${paymentMeta.badgeClass}`}
          >
            <div className="flex items-center gap-2">
              {paymentMeta.key === "PAID" ? (
                <CheckCircle2 className="h-5 w-5 shrink-0" />
              ) : paymentMeta.key === "FAILED" ? (
                <Ban className="h-5 w-5 shrink-0" />
              ) : (
                <Clock className="h-5 w-5 shrink-0" />
              )}
              <div>
                <p className="text-[11px] font-semibold opacity-90">
                  পেমেন্ট অবস্থা (Live Status)
                </p>
                <p className="text-base font-extrabold">{paymentMeta.label_bn}</p>
              </div>
            </div>
            {(ticket.due_amount ?? 0) > 0 && (
              <span className="rounded-xl bg-white/90 px-3 py-1 text-xs font-extrabold text-[#26352D]">
                বকেয়া: {formatBdt(ticket.due_amount ?? 0)}
              </span>
            )}
          </div>

          {/* Details & QR Code Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
            <div className="space-y-2.5 rounded-2xl border border-[#78A98B]/40 bg-[#FFF8E9] p-4 text-sm text-[#26352D] sm:col-span-7">
              <div className="flex justify-between gap-2 border-b border-[#78A98B]/25 pb-2">
                <span className="text-xs font-semibold text-[#286B50]">
                  ট্র্যাকিং কোড
                </span>
                <span className="font-mono font-bold">{trackingCode}</span>
              </div>
              <div className="flex justify-between gap-2 border-b border-[#78A98B]/25 pb-2">
                <span className="text-xs font-semibold text-[#286B50]">
                  বয়স ক্যাটাগরি ও ফি
                </span>
                <span className="font-bold">
                  {ticket.age_category_label_bn} (
                  {formatBdt(ticket.fee_snapshot ?? 0, true)})
                </span>
              </div>
              <div className="flex justify-between gap-2 border-b border-[#78A98B]/25 pb-2">
                <span className="text-xs font-semibold text-[#286B50]">
                  খাবারের পছন্দ
                </span>
                <span className="inline-flex items-center gap-1 font-bold">
                  <Utensils className="h-3.5 w-3.5 text-[#286B50]" />
                  {ticket.food_preference}
                </span>
              </div>
              {ticket.tshirt_size && ticket.tshirt_size !== "NONE" && (
                <div className="flex justify-between gap-2 border-b border-[#78A98B]/25 pb-2">
                  <span className="text-xs font-semibold text-[#286B50]">
                    টি-শার্ট সাইজ
                  </span>
                  <span className="font-bold">{ticket.tshirt_size}</span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-xs font-semibold text-[#286B50]">
                  টিকিট অবস্থা
                </span>
                <span className="font-bold">
                  {ticket.ticket_inventory_status === "SOLD"
                    ? "নিশ্চিত (SOLD / ASSIGNED)"
                    : ticket.ticket_inventory_status === "CANCELLED"
                      ? "বাতিল (CANCELLED)"
                      : ticket.ticket_inventory_status === "RESERVED"
                        ? "সংরক্ষিত (RESERVED)"
                        : getRegistrationStatusLabelBn(registrationStatus)}
                </span>
              </div>
            </div>

            {/* Scannable Unique QR Code */}
            <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-[#286B50]/30 bg-white p-4 text-center sm:col-span-5">
              {qrUrl ? (
                <>
                  <QrCodeImage value={qrUrl} size={136} />
                  <p className="mt-2 text-xs font-bold text-[#286B50]">
                    ভেরিফিকেশন QR কোড
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    স্ক্যান করলে সর্বশেষ স্ট্যাটাস দেখা যাবে
                  </p>
                </>
              ) : null}
            </div>
          </div>

          {/* 4 Meal & Raffle Tokens */}
          <div className="grid grid-cols-2 gap-2 text-xs font-bold">
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-amber-950">
              সকালের নাস্তা • #{serialBn}
            </div>
            <div className="rounded-xl border border-emerald-400 bg-[#DFF0E3] px-3 py-2 text-[#1B4936]">
              দুপুরের খাবার ({ticket.food_preference}) • #{serialBn}
            </div>
            <div className="rounded-xl border border-orange-300 bg-orange-50 px-3 py-2 text-orange-950">
              বিকেলের নাস্তা • #{serialBn}
            </div>
            <div className="rounded-xl border border-blue-300 bg-blue-50 px-3 py-2 text-blue-950">
              কুপন (র‍্যাফেল ড্র) • #{serialBn}
            </div>
          </div>

          {/* Mobile Download & Share Actions */}
          <div className="space-y-2.5 pt-1 print:hidden">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloadingPdf || !ticket.qr_token}
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#286B50] px-5 text-base font-bold text-white shadow-md transition hover:bg-[#1E533E] disabled:opacity-60"
            >
              {downloadingPdf ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span>PDF তৈরি হচ্ছে...</span>
                </>
              ) : (
                <>
                  <Download className="h-5 w-5 text-[#F5C65D]" />
                  <span>Download Digital Ticket (PDF)</span>
                </>
              )}
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-[#78A98B] bg-[#DFF0E3]/65 px-4 text-sm font-bold text-[#286B50] hover:bg-[#DFF0E3]"
              >
                <Share2 className="h-4 w-4" />
                <span>শেয়ার করুন</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50"
              >
                <Printer className="h-4 w-4" />
                <span>প্রিন্ট করুন</span>
              </button>
            </div>

            {ticket.participant_id && ticket.qr_token && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowPhotoUpload((v) => !v)}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-[#286B50]/30 bg-[#FFF8E9] px-4 text-xs font-bold text-[#286B50] hover:bg-[#DFF0E3]/60"
                >
                  <Camera className="h-4 w-4" />
                  <span>
                    {showPhotoUpload
                      ? "ছবি আপলোড অপশন লুকান"
                      : "টিকিটের ছবি / সেলফি যোগ বা পরিবর্তন করুন"}
                  </span>
                </button>
                {showPhotoUpload && (
                  <div className="mt-2.5">
                    <ParticipantPhotoCapture
                      mode="existing"
                      participantId={ticket.participant_id}
                      qrToken={ticket.qr_token}
                      initialPhotoUrl={
                        ticket.photo_status === "APPROVED"
                          ? ticket.photo_url ?? null
                          : null
                      }
                      currentPhotoStatus={localPhotoStatus}
                      onExistingSubmitted={(newStatus) => {
                        setLocalPhotoStatus(newStatus);
                      }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="border-t border-slate-200 pt-3 text-center text-xs text-slate-600">
            <p className="font-bold text-[#B91C1C]">
              বিঃদ্রঃ পিকনিকের দিন ডিজিটাল অথবা প্রিন্টকৃত টিকিটটি সাথে রাখতে হবে।
            </p>
            {helplinePhone && (
              <p className="mt-1 font-medium">হেল্পলাইন: {helplinePhone}</p>
            )}
          </div>
        </div>
      </article>

      <div className="flex justify-center print:hidden">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-bold text-[#286B50] hover:underline"
        >
          <ExternalLink className="h-4 w-4" />
          <span>ইভেন্ট হোম পেজে ফিরে যান</span>
        </Link>
      </div>
    </div>
  );
}
