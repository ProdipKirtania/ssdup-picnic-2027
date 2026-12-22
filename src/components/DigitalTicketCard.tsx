"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Ban,
  Camera,
  Download,
  ExternalLink,
  Eye,
  Printer,
  Scissors,
  Share2,
  Ticket,
  UserCircle2,
} from "lucide-react";
import { ParticipantPhotoCapture } from "@/components/ParticipantPhotoCapture";
import { QrCodeImage } from "@/components/QrCodeImage";
import {
  formatBdt,
  formatSerialBn,
  getPaymentStatusLabelBn,
  getRegistrationStatusLabelBn,
} from "@/lib/bengali";
import { downloadDigitalTicketPdf } from "@/lib/ticket-pdf";
import { buildTicketPublicPath, buildTicketQrUrl, getPaymentBadgeMeta } from "@/lib/ticket-url";
import type {
  FoodPreference,
  ParticipantPhotoStatus,
  PaymentStatus,
  RegistrationStatus,
  TShirtSize,
} from "@/types/picnic";

export interface DigitalTicketParticipant {
  id: string;
  name: string;
  age_category_label_bn: string;
  fee_snapshot: number;
  food_preference: FoodPreference;
  tshirt_size: TShirtSize;
  ticket_serial: number;
  ticket_code?: string;
  ticket_inventory_status?: "AVAILABLE" | "RESERVED" | "SOLD" | "CANCELLED";
  reserved_until?: string | null;
  is_paper_book?: boolean;
  qr_token?: string | null;
  ticket_status?: "ACTIVE" | "REVOKED";
  photo_url?: string | null;
  photo_status?: ParticipantPhotoStatus;
  photo_rejection_reason?: string;
  phone?: string;
  address?: string;
  special_needs?: string;
  remarks?: string;
}

interface DigitalTicketCardProps {
  logoSrc: string;
  eventTitle: string;
  organizerName: string;
  eventDate: string;
  venue: string;
  helplinePhone: string;
  trackingCode: string;
  registrationStatus: RegistrationStatus;
  paymentStatus: PaymentStatus;
  dueAmount?: number;
  participant: DigitalTicketParticipant;
}

export function DigitalTicketCard({
  logoSrc,
  eventTitle,
  organizerName,
  eventDate,
  venue,
  helplinePhone,
  trackingCode,
  registrationStatus,
  paymentStatus,
  dueAmount = 0,
  participant,
}: DigitalTicketCardProps) {
  const [viewMode, setViewMode] = useState<"digital" | "print-preview">(
    "digital"
  );
  const [downloading, setDownloading] = useState(false);
  const [showPhotoUpload, setShowPhotoUpload] = useState(false);
  const [localPhotoStatus, setLocalPhotoStatus] = useState<ParticipantPhotoStatus>(
    participant.photo_status ?? "NONE"
  );

  const serialBn = formatSerialBn(participant.ticket_serial);
  const isPaperBook =
    Boolean(participant.is_paper_book) || participant.ticket_serial >= 501;
  const isRevoked =
    participant.ticket_status === "REVOKED" ||
    registrationStatus === "VOID" ||
    registrationStatus === "REJECTED";
  const hasActiveQr =
    !isPaperBook && !isRevoked && Boolean(participant.qr_token);
  const paymentMeta = getPaymentBadgeMeta(paymentStatus);
  const qrUrl = participant.qr_token
    ? buildTicketQrUrl(participant.qr_token)
    : "";
  const publicPath = participant.qr_token
    ? buildTicketPublicPath(participant.qr_token)
    : "";

  async function handleDownloadPdf() {
    if (!participant.qr_token || isPaperBook || isRevoked) return;
    setDownloading(true);
    try {
      await downloadDigitalTicketPdf({
        logoSrc,
        eventTitle,
        organizerName,
        eventDate,
        venue,
        helplinePhone,
        trackingCode,
        ticketSerial: participant.ticket_serial,
        ticketCode: participant.ticket_code,
        name: participant.name,
        ageCategoryLabelBn: participant.age_category_label_bn,
        feeSnapshot: participant.fee_snapshot,
        foodPreference: participant.food_preference,
        tshirtSize: participant.tshirt_size,
        registrationStatus,
        paymentStatus,
        dueAmount,
        qrToken: participant.qr_token,
        photoUrl:
          participant.photo_status === "APPROVED"
            ? participant.photo_url ?? null
            : null,
      });
    } finally {
      setDownloading(false);
    }
  }

  function handleWhatsAppShare() {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const ticketUrl = publicPath
      ? `${origin}${publicPath}`
      : `${origin}/my-ticket?tracking=${encodeURIComponent(trackingCode)}`;
    const text = encodeURIComponent(
      `${eventTitle}\nঅংশগ্রহণকারী: ${participant.name}\nক্রমিক নং: #${serialBn}\nপেমেন্ট: ${paymentMeta.label_bn}\nটিকিট দেখুন: ${ticketUrl}`
    );
    window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
  }

  function handlePrint() {
    if (typeof window !== "undefined") {
      window.print();
    }
  }

  return (
    <div className="space-y-2.5">
      {/* View Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <span className="text-xs font-bold text-[#1E3A8A]">
          টিকিট #{serialBn} — {participant.name}
        </span>
        <div className="inline-flex rounded-xl border border-amber-300 bg-white p-0.5">
          <button
            type="button"
            onClick={() => setViewMode("digital")}
            className={`inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2.5 text-xs font-bold transition-colors ${
              viewMode === "digital"
                ? "bg-[#1E3A8A] text-white"
                : "text-slate-700 hover:bg-amber-50"
            }`}
          >
            <Ticket className="h-3.5 w-3.5" />
            <span>ডিজিটাল</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("print-preview")}
            className={`inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2.5 text-xs font-bold transition-colors ${
              viewMode === "print-preview"
                ? "bg-[#1E3A8A] text-white"
                : "text-slate-700 hover:bg-amber-50"
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>৩-অংশ প্রিভিউ</span>
          </button>
        </div>
      </div>

      {viewMode === "digital" ? (
        /* Mobile-First Digital Ticket View */
        <article className="overflow-hidden rounded-2xl border-2 border-[#D97706] bg-[#FFFDF7] p-3 shadow-sm">
          <div className="rounded-xl border border-[#1E3A8A]/30 bg-white p-3.5 sm:p-4">
            {/* Top Bar: Logo + Serial */}
            <div className="flex items-start justify-between gap-2 border-b border-amber-200 pb-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <Image
                  src={logoSrc}
                  alt={organizerName}
                  width={48}
                  height={48}
                  className="shrink-0 rounded-lg bg-white object-contain"
                />
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-600">
                    আয়োজনে: {organizerName}
                  </p>
                  <h3 className="text-base font-bold leading-snug text-[#1E3A8A] sm:text-lg">
                    {eventTitle}
                  </h3>
                </div>
              </div>

              <div className="shrink-0 rounded-xl border border-[#286B50] bg-[#FFF8E9] px-2.5 py-1.5 text-center">
                <p className="text-[10px] font-semibold text-[#286B50]">
                  টিকিট আইডি
                </p>
                <p className="font-mono text-sm font-extrabold leading-tight text-[#26352D]">
                  {participant.ticket_code || `SSDUP-${String(participant.ticket_serial).padStart(4, "0")}`}
                </p>
              </div>
            </div>

            {isRevoked && (
              <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-bold text-red-800">
                <Ban className="h-4 w-4 shrink-0" />
                <span>সতর্কতা: এই টিকিটটি বাতিল বা ভয়েড করা হয়েছে।</span>
              </div>
            )}

            {/* Event Date & Venue */}
            <div className="mt-2.5 rounded-xl bg-blue-50/70 px-3 py-2 text-xs text-slate-800">
              <p>
                <strong>তারিখ:</strong> {eventDate}
              </p>
              <p className="mt-0.5">
                <strong>স্থান:</strong> {venue}
              </p>
            </div>

            {/* Participant Details + QR / Paper-Book No-QR Slot */}
            <div className="mt-3 flex items-stretch gap-3">
              <div className="min-w-0 flex-1 space-y-2 rounded-xl border border-[#78A98B]/50 bg-[#FFF8E9] p-3 text-xs">
                <div className="flex items-center gap-2.5 rounded-lg border border-[#286B50]/35 bg-[#DFF0E3] px-2.5 py-2">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#286B50]/30 bg-white">
                    {participant.photo_status === "APPROVED" &&
                    participant.photo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={participant.photo_url}
                        alt={participant.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <UserCircle2 className="h-7 w-7 text-[#78A98B]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold text-[#286B50]">
                      অংশগ্রহণকারীর নাম
                    </p>
                    <p className="truncate text-base font-extrabold text-[#26352D]">
                      {participant.name}
                    </p>
                    {localPhotoStatus === "PENDING" && (
                      <p className="text-[10px] font-bold text-amber-800">
                        ছবি যাচাইয়ের অপেক্ষায়
                      </p>
                    )}
                    {localPhotoStatus === "REJECTED" && (
                      <p className="text-[10px] font-bold text-rose-700">
                        ছবি বাতিল: {participant.photo_rejection_reason || "নতুন দিন"}
                      </p>
                    )}
                  </div>
                </div>
                <p className="text-slate-700">
                  <strong>বয়স ক্যাটাগরি:</strong>{" "}
                  {participant.age_category_label_bn} (
                  {formatBdt(participant.fee_snapshot, true)})
                </p>
                <p className="text-slate-700">
                  <strong>খাবার:</strong> {participant.food_preference}
                  {participant.tshirt_size !== "NONE"
                    ? ` • টি-শার্ট: ${participant.tshirt_size}`
                    : ""}
                </p>
                <p className="text-slate-700">
                  <strong>ট্র্যাকিং:</strong>{" "}
                  <span className="font-mono font-bold text-[#286B50]">
                    {trackingCode}
                  </span>
                </p>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                      participant.ticket_inventory_status === "SOLD"
                        ? "bg-emerald-100 text-emerald-900"
                        : participant.ticket_inventory_status === "CANCELLED"
                          ? "bg-rose-100 text-rose-900"
                          : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    {participant.ticket_inventory_status === "SOLD"
                      ? "টিকিট: নিশ্চিত (SOLD)"
                      : participant.ticket_inventory_status === "CANCELLED"
                        ? "টিকিট: বাতিল (CANCELLED)"
                        : participant.ticket_inventory_status === "RESERVED"
                          ? "টিকিট: সংরক্ষিত (১৫ মি. মেয়াদ)"
                          : getRegistrationStatusLabelBn(registrationStatus)}
                  </span>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-extrabold ${paymentMeta.badgeClass}`}
                  >
                    {paymentMeta.label_bn}
                  </span>
                </div>
              </div>

              {/* QR Slot (Strictly omitted for Paper Book 501-1000) */}
              {hasActiveQr && participant.qr_token ? (
                <div className="flex w-28 shrink-0 flex-col items-center justify-center rounded-xl border border-[#286B50]/35 bg-white p-2 text-center">
                  <QrCodeImage value={qrUrl} size={84} />
                  <span className="mt-1 text-[10px] font-bold text-[#286B50]">
                    স্ক্যান QR
                  </span>
                </div>
              ) : isPaperBook ? (
                <div className="flex w-24 shrink-0 flex-col items-center justify-center rounded-xl border border-amber-300 bg-amber-50 p-2 text-center">
                  <span className="text-[10px] font-bold text-amber-900">
                    পেপার বুক
                  </span>
                  <span className="mt-1 text-base font-bold text-[#B91C1C]">
                    #{serialBn}
                  </span>
                  <span className="mt-0.5 text-[9px] text-slate-600">
                    QR প্রযোজ্য নয়
                  </span>
                </div>
              ) : (
                <div className="flex w-24 shrink-0 flex-col items-center justify-center rounded-xl border border-red-300 bg-red-50 p-2 text-center">
                  <Ban className="h-6 w-6 text-red-700" />
                  <span className="mt-1 text-[10px] font-bold text-red-800">
                    বাতিলকৃত
                  </span>
                </div>
              )}
            </div>

            {/* 4 Color-Coded Tokens */}
            <div className="mt-3 grid grid-cols-2 gap-1.5 text-[11px] font-bold">
              <div className="rounded-lg border border-yellow-400 bg-yellow-100 px-2.5 py-1.5 text-yellow-950">
                সকালের নাস্তা • নং: {serialBn}
              </div>
              <div className="rounded-lg border border-emerald-400 bg-emerald-100 px-2.5 py-1.5 text-emerald-950">
                দুপুরের খাবার ({participant.food_preference}) • নং: {serialBn}
              </div>
              <div className="rounded-lg border border-orange-400 bg-orange-100 px-2.5 py-1.5 text-orange-950">
                বিকেলের নাস্তা • নং: {serialBn}
              </div>
              <div className="rounded-lg border border-blue-400 bg-blue-100 px-2.5 py-1.5 text-blue-950">
                কুপন (র‍্যাফেল ড্র) • নং: {serialBn}
              </div>
            </div>

            {/* Footer & Red Note */}
            <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-2 text-[11px] text-slate-600">
              <span>যোগাযোগ: {helplinePhone}</span>
              <span>কমিটির স্বাক্ষর</span>
            </div>
            <p className="mt-2 text-center text-xs font-bold text-[#B91C1C]">
              বিঃদ্রঃ টিকিটের এই কপিটি সাথে রাখতে হবে।
            </p>
          </div>
        </article>
      ) : (
        /* 3-Section Reference Ticket Preview (Office Copy | Participant Copy | 2x2 Tokens) */
        <div className="overflow-x-auto rounded-2xl border border-amber-300 bg-white p-2 shadow-sm">
          <div className="grid min-w-[720px] grid-cols-12 rounded-xl border border-amber-200 bg-[#FFFDF7] text-[11px] text-slate-900">
            {/* Left: Office Copy */}
            <div className="col-span-3 flex flex-col justify-between border-r-2 border-dashed border-slate-400 p-2.5">
              <div>
                <div className="rounded-md bg-[#1E3A8A] py-1 text-center text-xs font-bold text-white">
                  অফিস কপি
                </div>
                <div className="mx-auto mt-1.5 w-fit rounded-md border border-[#D97706] bg-amber-100 px-2.5 py-0.5 text-center font-bold text-[#1E3A8A]">
                  ক্রমিক নং: {serialBn}
                </div>
                <div className="mt-2 space-y-1 text-[10px] leading-snug">
                  <p>
                    <strong>নাম:</strong> {participant.name}
                  </p>
                  <p>
                    <strong>ঠিকানা:</strong>{" "}
                    {participant.address || "নিবন্ধিত ঠিকানা"}
                  </p>
                  <p>
                    <strong>ফোন:</strong>{" "}
                    {participant.phone || "যাচাইকৃত নম্বর"}
                  </p>
                  <p>
                    <strong>খাবার:</strong> {participant.food_preference}
                  </p>
                  <p>
                    <strong>বয়স:</strong> {participant.age_category_label_bn}
                  </p>
                  <p>
                    <strong>টি-শার্ট:</strong>{" "}
                    {participant.tshirt_size === "NONE"
                      ? "—"
                      : participant.tshirt_size}
                  </p>
                  <p>
                    <strong>পেমেন্ট:</strong>{" "}
                    {getPaymentStatusLabelBn(paymentStatus)}
                    {dueAmount > 0 ? ` (বকেয়া ${formatBdt(dueAmount)})` : ""}
                  </p>
                  <p>
                    <strong>বিশেষ প্রয়োজন:</strong>{" "}
                    {participant.special_needs || "—"}
                  </p>
                  <p>
                    <strong>মন্তব্য:</strong> {participant.remarks || "—"}
                  </p>
                </div>
              </div>
              <div className="mt-2 flex items-center justify-end text-slate-400">
                <Scissors className="h-3.5 w-3.5" />
              </div>
            </div>

            {/* Center: Participant Copy */}
            <div className="col-span-6 flex flex-col justify-between border-r-2 border-dashed border-slate-400 p-3">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 text-center">
                    <h4 className="text-lg font-bold text-[#1E3A8A]">
                      {eventTitle}
                    </h4>
                    <p className="text-[11px] font-semibold text-slate-800">
                      তারিখ: {eventDate}
                    </p>
                    <p className="text-[10px] text-slate-700">
                      স্থান: {venue}
                    </p>
                  </div>
                  <div className="shrink-0 space-y-1 text-right">
                    <div className="rounded-md border border-[#D97706] bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-[#1E3A8A]">
                      ক্রমিক নং: {serialBn}
                    </div>
                    {hasActiveQr && participant.qr_token ? (
                      <div className="mx-auto rounded-md border border-slate-300 bg-white p-1">
                        <QrCodeImage value={qrUrl} size={56} />
                      </div>
                    ) : (
                      <div className="mx-auto rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-center text-[10px] font-bold text-[#B91C1C]">
                        #{serialBn}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-2 rounded-lg border border-[#286B50]/40 bg-white p-2.5 text-[11px]">
                  <p className="rounded bg-[#DFF0E3] px-2 py-0.5 text-xs font-extrabold text-[#26352D]">
                    নাম: {participant.name}
                  </p>
                  <p className="mt-1">
                    <strong>ট্র্যাকিং কোড:</strong>{" "}
                    <span className="font-mono font-bold">{trackingCode}</span>
                  </p>
                  <p>
                    <strong>বয়স ক্যাটাগরি:</strong>{" "}
                    {participant.age_category_label_bn} •{" "}
                    <strong>খাবার:</strong> {participant.food_preference}
                  </p>
                  <p className="mt-1">
                    <span
                      className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold ${paymentMeta.badgeClass}`}
                    >
                      {paymentMeta.label_bn}
                    </span>
                  </p>
                </div>

                <div className="mt-2.5 flex items-center gap-2.5">
                  <Image
                    src={logoSrc}
                    alt={organizerName}
                    width={42}
                    height={42}
                    className="shrink-0 rounded-md bg-white object-contain"
                  />
                  <div className="text-[10px]">
                    <p className="font-bold text-[#1E3A8A]">
                      আয়োজনে: {organizerName}
                    </p>
                    <p className="text-slate-600">যোগাযোগ: {helplinePhone}</p>
                  </div>
                </div>
              </div>

              <div className="mt-2">
                <div className="flex items-end justify-between border-t border-amber-200 pt-1.5 text-[10px] text-slate-600">
                  <span>তারিখ: {eventDate}</span>
                  <span className="border-t border-slate-400 px-3 pt-0.5">
                    কমিটির স্বাক্ষর
                  </span>
                </div>
                <p className="mt-1 text-center text-[10px] font-bold text-[#B91C1C]">
                  বিঃদ্রঃ টিকিটের এই কপিটি সাথে রাখতে হবে।
                </p>
              </div>
            </div>

            {/* Right: 2x2 Token Grid */}
            <div className="col-span-3 grid grid-cols-2 grid-rows-2 gap-1.5 p-2 text-center">
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-orange-500 bg-orange-100 p-1.5 text-orange-950">
                <p className="font-bold leading-tight">বিকেলের নাস্তা</p>
                <p className="mt-1 text-[10px] font-semibold">নং: {serialBn}</p>
              </div>
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-yellow-600 bg-yellow-100 p-1.5 text-yellow-950">
                <p className="font-bold leading-tight">সকালের নাস্তা</p>
                <p className="mt-1 text-[10px] font-semibold">নং: {serialBn}</p>
              </div>
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-blue-600 bg-blue-100 p-1.5 text-blue-950">
                <p className="font-bold leading-tight">কুপন (র‍্যাফেল ড্র)</p>
                <p className="mt-0.5 max-w-full truncate text-[9px]">
                  {participant.name}
                </p>
                <p className="mt-0.5 text-[10px] font-semibold">
                  নং: {serialBn}
                </p>
              </div>
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-emerald-600 bg-emerald-100 p-1.5 text-emerald-950">
                <p className="font-bold leading-tight">দুপুরের খাবার</p>
                <p className="mt-0.5 text-[10px] font-bold">
                  [{participant.food_preference}]
                </p>
                <p className="mt-0.5 text-[10px] font-semibold">
                  নং: {serialBn}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Action Buttons for Digital Tickets (Download Digital Ticket PDF, Direct Link, WhatsApp, Print) */}
      {!isPaperBook ? (
        <div className="flex flex-wrap gap-2 print:hidden">
          {hasActiveQr && (
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloading}
              className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#286B50] px-3 text-xs font-bold text-white hover:bg-[#1E533E] disabled:opacity-60"
            >
              <Download className="h-4 w-4 text-[#F5C65D]" />
              <span>
                {downloading
                  ? "PDF তৈরি হচ্ছে..."
                  : "Download Digital Ticket (PDF)"}
              </span>
            </button>
          )}
          {hasActiveQr && publicPath && (
            <Link
              href={publicPath}
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-[#286B50]/30 bg-white px-3 text-xs font-bold text-[#286B50] hover:bg-[#DFF0E3]/60"
            >
              <ExternalLink className="h-4 w-4" />
              <span>ডিজিটাল পেজ</span>
            </Link>
          )}
          <button
            type="button"
            onClick={handleWhatsAppShare}
            className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700"
          >
            <Share2 className="h-4 w-4" />
            <span>শেয়ার</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" />
            <span>প্রিন্ট</span>
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950 print:hidden">
          পেপার বুক টিকিটে (#{serialBn}) ডিজিটাল QR কোড জেনারেট হয় না; মূল মুদ্রিত টিকিটটিই ইভেন্টের দিনে ব্যবহৃত হবে।
        </div>
      )}

      {!isRevoked && (
        <div className="space-y-2 print:hidden">
          <button
            type="button"
            onClick={() => setShowPhotoUpload((v) => !v)}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#286B50]/30 bg-[#FFF8E9] px-3 text-xs font-bold text-[#286B50] hover:bg-[#DFF0E3]/60"
          >
            <Camera className="h-4 w-4" />
            <span>
              {showPhotoUpload
                ? "ছবি ও সেলফি অপশন লুকান"
                : localPhotoStatus === "APPROVED"
                  ? "প্রোফাইল ছবি পরিবর্তন করুন (গ্যালারি / সেলফি)"
                  : "নিজের ছবি / সেলফি যোগ করুন"}
            </span>
          </button>

          {showPhotoUpload && (
            <ParticipantPhotoCapture
              mode="existing"
              participantId={participant.id}
              trackingCode={trackingCode}
              qrToken={participant.qr_token}
              defaultPhone={participant.phone || ""}
              initialPhotoUrl={
                participant.photo_status === "APPROVED"
                  ? participant.photo_url ?? null
                  : null
              }
              currentPhotoStatus={localPhotoStatus}
              onExistingSubmitted={(newStatus) => setLocalPhotoStatus(newStatus)}
            />
          )}
        </div>
      )}
    </div>
  );
}
