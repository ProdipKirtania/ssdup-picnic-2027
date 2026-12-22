"use client";

import { Scissors } from "lucide-react";
import { QrCodeImage } from "@/components/QrCodeImage";
import {
  formatBdt,
  formatSerialBn,
  getPaymentStatusLabelBn,
} from "@/lib/bengali";
import { buildTicketQrUrl, getPaymentBadgeMeta } from "@/lib/ticket-url";
import type { PrintableTicketData } from "@/types/ticket";

interface A4TicketSheetProps {
  tickets: PrintableTicketData[];
  logoSrc: string;
  eventTitle: string;
  organizerName: string;
  eventDate: string;
  venue: string;
  helplinePhone: string;
}

function chunkTickets(
  tickets: PrintableTicketData[],
  size = 3
): PrintableTicketData[][] {
  const pages: PrintableTicketData[][] = [];
  for (let i = 0; i < tickets.length; i += size) {
    pages.push(tickets.slice(i, i + size));
  }
  return pages;
}

function SingleA4Ticket({
  ticket,
  logoSrc,
  eventTitle,
  organizerName,
  eventDate,
  venue,
  helplinePhone,
}: {
  ticket: PrintableTicketData;
  logoSrc: string;
  eventTitle: string;
  organizerName: string;
  eventDate: string;
  venue: string;
  helplinePhone: string;
}) {
  const serialBn = formatSerialBn(ticket.ticket_serial);
  const ticketCode = ticket.ticket_code || "";
  const isBlank = ticket.is_blank_template;
  const showQr =
    !ticket.is_paper_book &&
    !isBlank &&
    ticket.ticket_status === "ACTIVE" &&
    Boolean(ticket.qr_token);
  const paymentMeta = getPaymentBadgeMeta(ticket.payment_status);

  return (
    <div
      data-testid="a4-ticket-row"
      className="a4-ticket-row grid h-[92mm] w-[198mm] grid-cols-[50mm_96mm_52mm] overflow-hidden border border-amber-400 bg-[#FFFDF7] text-[9px] leading-tight text-slate-900"
    >
      {/* LEFT SECTION: OFFICE COPY */}
      <div className="relative flex flex-col justify-between border-r border-dashed border-slate-500 p-2">
        <div>
          <div className="rounded bg-[#1E3A8A] py-0.5 text-center text-[10px] font-bold text-white">
            অফিস কপি
          </div>
          <div className="mx-auto mt-1 w-fit rounded border border-[#D97706] bg-amber-100 px-2 py-0.5 text-center text-[9.5px] font-bold text-[#1E3A8A]">
            {ticketCode ? `${ticketCode} (#${serialBn})` : `ক্রমিক নং: ${serialBn}`}
          </div>

          {isBlank ? (
            <div className="mt-1.5 space-y-1 text-[8.5px]">
              <p className="border-b border-dotted border-slate-500 pb-0.5">
                নাম:
              </p>
              <p className="border-b border-dotted border-slate-500 pb-0.5">
                ঠিকানা:
              </p>
              <p className="border-b border-dotted border-slate-500 pb-0.5">
                ফোন:
              </p>
              <p>খাবার: □ আমিষ  □ নিরামিষ</p>
              <p>বয়স: □ অনূর্ধ্ব ৩  □ ৪–৮  □ ৮+</p>
              <p>টি-শার্ট: □ S □ M □ L □ XL □ XXL</p>
              <p>পেমেন্ট: □ পরিশোধিত  □ বকেয়া (.....৳)</p>
              <p className="border-b border-dotted border-slate-500 pb-0.5">
                বিশেষ প্রয়োজন:
              </p>
              <p className="border-b border-dotted border-slate-500 pb-0.5">
                মন্তব্য:
              </p>
            </div>
          ) : (
            <div className="mt-1.5 space-y-0.5 text-[8.5px]">
              <p className="truncate">
                <strong>নাম:</strong> {ticket.name}
              </p>
              <p className="line-clamp-2">
                <strong>ঠিকানা:</strong> {ticket.address}
              </p>
              <p>
                <strong>ফোন:</strong> {ticket.phone}
              </p>
              <p>
                <strong>খাবার:</strong> {ticket.food_preference} •{" "}
                <strong>বয়স:</strong> {ticket.age_category_label_bn}
              </p>
              <p>
                <strong>টি-শার্ট:</strong>{" "}
                {ticket.tshirt_size === "NONE" ? "—" : ticket.tshirt_size}
              </p>
              <p>
                <strong>পেমেন্ট:</strong>{" "}
                {getPaymentStatusLabelBn(ticket.payment_status)}
                {ticket.due_amount > 0
                  ? ` (বকেয়া ${formatBdt(ticket.due_amount)})`
                  : ""}
              </p>
              <p className="truncate">
                <strong>বিশেষ:</strong> {ticket.special_needs || "—"}
              </p>
              <p className="truncate">
                <strong>মন্তব্য:</strong> {ticket.remarks || "—"}
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between text-[7.5px] text-slate-500">
          <span>{ticket.tracking_code || "পেপার বুক"}</span>
          <Scissors className="h-3 w-3" />
        </div>
      </div>

      {/* CENTER SECTION: PARTICIPANT COPY */}
      <div className="relative flex flex-col justify-between border-r border-dashed border-slate-500 px-2.5 py-2">
        <div>
          <div className="flex items-start justify-between gap-1.5">
            <div className="flex-1 text-center">
              <h3 className="text-[14px] font-bold leading-tight text-[#1E3A8A]">
                {eventTitle}
              </h3>
              <p className="mt-0.5 text-[8.5px] font-semibold text-slate-800">
                তারিখ: {eventDate}
              </p>
              <p className="text-[8px] text-slate-700">স্থান: {venue}</p>
            </div>

            <div className="shrink-0 space-y-1 text-right">
              <div className="rounded border border-[#D97706] bg-amber-50 px-1.5 py-0.5 text-center text-[9px] font-bold text-[#1E3A8A]">
                {ticketCode ? `${ticketCode} • #${serialBn}` : `ক্রমিক নং: ${serialBn}`}
              </div>

              {showQr && ticket.qr_token ? (
                <div
                  data-testid="a4-qr-box"
                  className="mx-auto w-fit rounded border border-slate-300 bg-white p-0.5"
                >
                  <QrCodeImage value={buildTicketQrUrl(ticket.qr_token)} size={48} />
                </div>
              ) : (
                <div
                  data-testid="a4-no-qr-box"
                  className="mx-auto rounded border border-amber-300 bg-amber-50 px-1.5 py-1 text-center text-[8px] font-bold text-[#B91C1C]"
                >
                  সিরিয়াল #{serialBn}
                </div>
              )}
            </div>
          </div>

          <div className="mt-1.5 rounded border border-[#1E3A8A]/40 bg-white px-2 py-1.5 text-[8.5px]">
            {isBlank ? (
              <div className="space-y-1">
                <p className="border-b border-dotted border-slate-500 pb-0.5">
                  নাম:
                </p>
                <p className="border-b border-dotted border-slate-500 pb-0.5">
                  ফোন:
                </p>
                <p>বয়স: □ অনূর্ধ্ব ৩  □ ৪–৮ বছর  □ ৮+  |  খাবার: □ আমিষ  □ নিরামিষ</p>
              </div>
            ) : (
              <div className="space-y-0.5">
                <p className="truncate rounded bg-[#DFF0E3] px-1.5 py-0.5 text-[10px] font-extrabold text-[#26352D]">
                  {ticket.name}
                </p>
                <p>
                  <strong>ফোন:</strong> {ticket.phone} •{" "}
                  <strong>ট্র্যাকিং:</strong>{" "}
                  <span className="font-mono font-bold">
                    {ticket.tracking_code}
                  </span>
                </p>
                <div className="flex items-center justify-between gap-1">
                  <span>
                    <strong>বয়স:</strong> {ticket.age_category_label_bn} •{" "}
                    <strong>খাবার:</strong> {ticket.food_preference}
                  </span>
                  <span
                    className={`rounded border px-1 py-0 text-[7.5px] font-bold ${paymentMeta.badgeClass}`}
                  >
                    {paymentMeta.short_en}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="mt-1.5 flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoSrc}
              alt={organizerName}
              width={32}
              height={32}
              className="h-8 w-8 shrink-0 rounded bg-white object-contain"
            />
            <div className="min-w-0 text-[8px]">
              <p className="truncate font-bold text-[#1E3A8A]">
                আয়োজনে: {organizerName}
              </p>
              <p className="text-slate-600">যোগাযোগ: {helplinePhone}</p>
            </div>
          </div>
        </div>

        <div>
          <div className="flex items-end justify-between border-t border-amber-200 pt-1 text-[8px] text-slate-600">
            <span>তারিখ: {eventDate}</span>
            <span className="border-t border-slate-500 px-3 pt-0.5">
              কমিটির স্বাক্ষর
            </span>
          </div>
          <p className="mt-0.5 text-center text-[8.5px] font-bold text-[#B91C1C]">
            বিঃদ্রঃ টিকিটের এই কপিটি সাথে রাখতে হবে।
          </p>
        </div>
      </div>

      {/* RIGHT SECTION: 2x2 TOKEN GRID */}
      <div className="grid grid-cols-2 grid-rows-2 gap-1.5 p-1.5 text-center">
        {/* Afternoon Snacks (Orange) */}
        <div className="flex flex-col items-center justify-center rounded border border-dashed border-orange-600 bg-orange-100 p-1 text-orange-950">
          <p className="text-[9.5px] font-bold leading-tight">বিকেলের নাস্তা</p>
          <p className="mt-1 text-[8.5px] font-bold">
            {ticketCode || `নং: ${serialBn}`}
          </p>
        </div>

        {/* Breakfast (Yellow) */}
        <div className="flex flex-col items-center justify-center rounded border border-dashed border-yellow-600 bg-yellow-100 p-1 text-yellow-950">
          <p className="text-[9.5px] font-bold leading-tight">সকালের নাস্তা</p>
          <p className="mt-1 text-[8.5px] font-bold">
            {ticketCode || `নং: ${serialBn}`}
          </p>
        </div>

        {/* Raffle Coupon (Blue) */}
        <div className="flex flex-col items-center justify-center rounded border border-dashed border-blue-600 bg-blue-100 p-1 text-blue-950">
          <p className="text-[9px] font-bold leading-tight">
            কুপন (র‍্যাফেল ড্র)
          </p>
          {isBlank ? (
            <p className="mt-1 w-full border-b border-dotted border-blue-700 text-left text-[7.5px]">
              নাম:
            </p>
          ) : (
            <p className="mt-0.5 max-w-full truncate text-[8px] font-semibold">
              {ticket.name}
            </p>
          )}
          <p className="mt-0.5 text-[8.5px] font-bold">
            {ticketCode || `নং: ${serialBn}`}
          </p>
        </div>

        {/* Lunch (Green) */}
        <div className="flex flex-col items-center justify-center rounded border border-dashed border-emerald-700 bg-emerald-100 p-1 text-emerald-950">
          <p className="text-[9.5px] font-bold leading-tight">দুপুরের খাবার</p>
          {isBlank ? (
            <p className="mt-0.5 text-[7.5px] font-semibold">
              □ আমিষ  □ নিরামিষ
            </p>
          ) : (
            <p className="mt-0.5 rounded bg-white/80 px-1.5 py-0.5 text-[8px] font-bold text-emerald-900">
              {ticket.food_preference}
            </p>
          )}
          <p className="mt-0.5 text-[8.5px] font-bold">
            {ticketCode || `নং: ${serialBn}`}
          </p>
        </div>
      </div>
    </div>
  );
}

export function A4TicketSheet({
  tickets,
  logoSrc,
  eventTitle,
  organizerName,
  eventDate,
  venue,
  helplinePhone,
}: A4TicketSheetProps) {
  const pages = chunkTickets(tickets, 3);

  return (
    <div className="space-y-6 print:space-y-0">
      {pages.map((pageTickets, pageIdx) => (
        <section
          key={`a4-page-${pageIdx}`}
          data-testid="a4-print-page"
          className="a4-print-page mx-auto flex w-[198mm] flex-col gap-[3mm] bg-white p-0 shadow-md print:shadow-none"
        >
          {pageTickets.map((ticket) => (
            <SingleA4Ticket
              key={`${ticket.participant_id}-${ticket.ticket_serial}`}
              ticket={ticket}
              logoSrc={logoSrc}
              eventTitle={eventTitle}
              organizerName={organizerName}
              eventDate={eventDate}
              venue={venue}
              helplinePhone={helplinePhone}
            />
          ))}
        </section>
      ))}
    </div>
  );
}
