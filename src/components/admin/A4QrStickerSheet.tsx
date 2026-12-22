"use client";

import { QrCodeImage } from "@/components/QrCodeImage";
import { formatSerialBn } from "@/lib/bengali";
import { buildTicketQrUrl } from "@/lib/ticket-url";
import type { QrStickerItem } from "@/types/ticket";

interface A4QrStickerSheetProps {
  stickers: QrStickerItem[];
  eventTitle: string;
}

function chunkStickers(
  stickers: QrStickerItem[],
  size = 24
): QrStickerItem[][] {
  const pages: QrStickerItem[][] = [];
  for (let i = 0; i < stickers.length; i += size) {
    pages.push(stickers.slice(i, i + size));
  }
  return pages;
}

function statusPillMeta(status: QrStickerItem["inventory_status"]): {
  label: string;
  cls: string;
} {
  switch (status) {
    case "SOLD":
      return {
        label: "বিক্রিত",
        cls: "bg-emerald-100 text-emerald-800 border-emerald-300",
      };
    case "RESERVED":
      return {
        label: "সংরক্ষিত",
        cls: "bg-amber-100 text-amber-900 border-amber-300",
      };
    case "CANCELLED":
      return {
        label: "বাতিল",
        cls: "bg-red-100 text-red-800 border-red-300",
      };
    default:
      return {
        label: "খালি",
        cls: "bg-slate-100 text-slate-700 border-slate-300",
      };
  }
}

export function A4QrStickerSheet({
  stickers,
  eventTitle,
}: A4QrStickerSheetProps) {
  const pages = chunkStickers(stickers, 24);

  return (
    <div className="space-y-6 print:space-y-0">
      {pages.map((pageItems, pageIdx) => (
        <section
          key={`qr-sticker-page-${pageIdx}`}
          data-testid="a4-qr-sticker-page"
          className="a4-print-page mx-auto grid w-[198mm] grid-cols-3 grid-rows-8 gap-[2mm] bg-white p-[1mm] shadow-md print:shadow-none"
        >
          {pageItems.map((sticker) => {
            const pill = statusPillMeta(sticker.inventory_status);
            return (
              <div
                key={sticker.ticket_code}
                data-testid="a4-qr-sticker"
                className="a4-ticket-row flex h-[33.5mm] items-center justify-between gap-1.5 rounded-lg border border-dashed border-[#286B50]/60 bg-[#FFFDF7] px-2 py-1.5 text-slate-900"
              >
                {/* Left QR Block */}
                <div className="shrink-0 rounded border border-slate-300 bg-white p-0.5">
                  <QrCodeImage
                    value={buildTicketQrUrl(sticker.qr_token)}
                    size={84}
                  />
                </div>

                {/* Right Identity Block */}
                <div className="flex min-w-0 flex-1 flex-col justify-between self-stretch py-0.5 text-right">
                  <div>
                    <p className="truncate text-[8px] font-bold text-[#286B50]">
                      {eventTitle}
                    </p>
                    <p
                      data-testid="sticker-ticket-code"
                      className="mt-0.5 font-mono text-[13px] font-extrabold tracking-tight text-[#1E3A8A]"
                    >
                      {sticker.ticket_code}
                    </p>
                    <p className="text-[8.5px] font-bold text-slate-700">
                      নং: #{formatSerialBn(sticker.ticket_seq)}
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-1">
                    {sticker.participant_name && (
                      <span className="max-w-[24mm] truncate text-[7.5px] font-semibold text-slate-600 print:hidden">
                        {sticker.participant_name}
                      </span>
                    )}
                    <span
                      className={`rounded border px-1 py-0 text-[7px] font-bold print:hidden ${pill.cls}`}
                    >
                      {pill.label}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
