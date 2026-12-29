"use client";

import { useState } from "react";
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
  MapPin,
  Printer,
  Share2,
  ShieldAlert,
  Ticket,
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
import type { PublicDigitalTicketData } from "@/types/ticket";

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

  if (ticket.status === "INVALID") {
    return (
        <div className="mx-auto max-w-lg space-y-4">
          <div className="rounded-3xl border-2 border-red-300 bg-white p-6 text-center shadow-md sm:p-8">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-100 text-red-700">
              <ShieldAlert className="h-9 w-9" />
            </div>
            <h1 className="mt-4 text-xl font-bold text-red-900 sm:text-2xl">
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

  if (ticket.status === "REVOKED") {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <div className="rounded-3xl border-2 border-red-400 bg-white p-6 text-center shadow-md sm:p-8">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-100 text-red-700">
          <Ban className="h-9 w-9" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-red-900 sm:text-2xl">
          এই টিকিটটি বাতিল করা হয়েছে
        </h1>
        {ticket.ticket_serial ? (
          <p className="mt-1 font-mono text-sm font-bold text-red-700">
            টিকিট নং #{formatSerialBn(ticket.ticket_serial)}
          </p>
        ) : null}
        <p className="mt-2 text-sm leading-relaxed text-slate-700">
          {ticket.message_bn ||
            "এই টিকিট ও QR কোড বাতিল করা হয়েছে। প্রয়োজনে আয়োজক কমিটির সাথে যোগাযোগ করুন।"}
        </p>
        {helplinePhone && (
          <p className="mt-3 text-sm font-bold text-[#286B50]">
            জরুরি সহায়তা: {helplinePhone}
          </p>
        )}
        <div className="mt-6 flex justify-center">
          <Link
            href="/"
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#286B50] px-5 text-sm font-bold text-white"
          >
            <Home className="h-4 w-4" />
            <span>মূল পাতায় ফিরে যান</span>
          </Link>
        </div>
      </div>
      <PersonalizedGreetingCard
        state="CANCELLED"
        participantName={ticket.name}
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
  const canonicalTicketId =
    ticket.ticket_code || `SSDUP-${String(serial).padStart(4, "0")}`;
  const isPaid = paymentStatus === "PAID" || paymentStatus === "FREE";
  const greetingState = ticket.already_checked_in
    ? "CHECKED_IN"
    : ticket.ticket_inventory_status === "RESERVED" && !isPaid
    ? "ASSIGNMENT_PENDING"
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
          ticketIds={[canonicalTicketId]}
          checkedInAt={ticket.checked_in_at}
          eventDateBn={eventDate}
          venueBn={venue}
        />
      </div>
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
