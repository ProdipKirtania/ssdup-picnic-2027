import QRCode from "qrcode";
import {
  formatBdt,
  formatSerialBn,
  formatSerialEn,
  getPaymentStatusLabelBn,
} from "@/lib/bengali";
import { buildTicketQrUrl } from "@/lib/ticket-url";
import type { FoodPreference, PaymentStatus, TShirtSize } from "@/types/picnic";

export interface TicketPngInput {
  logoSrc: string;
  eventTitle: string;
  organizerName: string;
  eventDate: string;
  venue: string;
  helplinePhone: string;
  trackingCode: string;
  ticketSerial: number;
  name: string;
  ageCategoryLabelBn: string;
  feeSnapshot: number;
  foodPreference: FoodPreference;
  tshirtSize: TShirtSize;
  paymentStatus: PaymentStatus;
  qrToken: string;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Renders a high-DPI PNG digital ticket on HTML5 Canvas and triggers download.
 */
export async function downloadDigitalTicketPng(
  data: TicketPngInput
): Promise<void> {
  if (typeof document === "undefined") return;
  if ("fonts" in document) {
    await document.fonts.ready;
  }

  const width = 1000;
  const height = 640;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const fontStack = '"Anek Bangla", "Inter", system-ui, sans-serif';
  const serialBn = formatSerialBn(data.ticketSerial);

  // Cream background & gold outer border
  ctx.fillStyle = "#FFFDF7";
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "#D97706";
  ctx.lineWidth = 8;
  ctx.strokeRect(16, 16, width - 32, height - 32);

  ctx.strokeStyle = "#1E3A8A";
  ctx.lineWidth = 2;
  ctx.strokeRect(30, 30, width - 60, height - 60);

  // Header Royal Blue bar
  ctx.fillStyle = "#1E3A8A";
  ctx.fillRect(30, 30, width - 60, 118);

  // Logo
  try {
    const logoImg = await loadImage(data.logoSrc);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(48, 44, 90, 90);
    ctx.drawImage(logoImg, 52, 48, 82, 82);
  } catch {
    // Continue gracefully without logo if blocked
  }

  // Event Title & Organizer
  ctx.fillStyle = "#FDE68A";
  ctx.font = `600 18px ${fontStack}`;
  ctx.fillText(`আয়োজনে: ${data.organizerName}`, 156, 70);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = `700 34px ${fontStack}`;
  ctx.fillText(data.eventTitle, 156, 112);

  ctx.fillStyle = "#E0E7FF";
  ctx.font = `500 16px ${fontStack}`;
  ctx.fillText(`${data.eventDate}  |  ${data.venue}`, 156, 137);

  // Serial Badge (top right)
  ctx.fillStyle = "#FEF3C7";
  ctx.fillRect(width - 210, 48, 162, 80);
  ctx.strokeStyle = "#D97706";
  ctx.lineWidth = 3;
  ctx.strokeRect(width - 210, 48, 162, 80);

  ctx.fillStyle = "#92400E";
  ctx.font = `700 15px ${fontStack}`;
  ctx.fillText("ক্রমিক নং", width - 165, 76);

  ctx.fillStyle = "#B91C1C";
  ctx.font = `700 32px ${fontStack}`;
  ctx.fillText(serialBn, width - 165, 114);

  // Participant Details Box
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(52, 174, 620, 250);
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 2;
  ctx.strokeRect(52, 174, 620, 250);

  ctx.fillStyle = "#1E3A8A";
  ctx.font = `700 28px ${fontStack}`;
  ctx.fillText(data.name, 74, 218);

  ctx.fillStyle = "#334155";
  ctx.font = `600 20px ${fontStack}`;
  ctx.fillText(
    `বয়স ক্যাটাগরি: ${data.ageCategoryLabelBn} (${formatBdt(data.feeSnapshot, true)})`,
    74,
    258
  );
  ctx.fillText(
    `খাবারের পছন্দ: ${data.foodPreference}${
      data.tshirtSize !== "NONE" ? `   |   টি-শার্ট: ${data.tshirtSize}` : ""
    }`,
    74,
    296
  );
  ctx.fillText(`ট্র্যাকিং কোড: ${data.trackingCode}`, 74, 334);
  ctx.fillText(
    `পেমেন্ট অবস্থা: ${getPaymentStatusLabelBn(data.paymentStatus)}`,
    74,
    372
  );
  ctx.fillStyle = "#64748B";
  ctx.font = `500 16px ${fontStack}`;
  ctx.fillText(`হেল্পলাইন: ${data.helplinePhone}`, 74, 405);

  // QR Code Box (right side - points to live digital ticket URL)
  const qrDataUrl = await QRCode.toDataURL(buildTicketQrUrl(data.qrToken), {
    width: 440,
    margin: 1,
    errorCorrectionLevel: "M",
  });
  const qrImg = await loadImage(qrDataUrl);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(700, 174, 248, 250);
  ctx.strokeStyle = "#1E3A8A";
  ctx.lineWidth = 2;
  ctx.strokeRect(700, 174, 248, 250);
  ctx.drawImage(qrImg, 724, 186, 200, 200);
  ctx.fillStyle = "#1E3A8A";
  ctx.font = `700 14px ${fontStack}`;
  ctx.fillText("স্ক্যান ভেরিফিকেশন QR", 752, 410);

  // 4 Token Pills
  const tokens = [
    { label: `সকালের নাস্তা • নং ${serialBn}`, bg: "#FEF3C7", border: "#D97706", fg: "#78350F" },
    { label: `দুপুরের খাবার (${data.foodPreference}) • নং ${serialBn}`, bg: "#DCFCE7", border: "#16A34A", fg: "#14532D" },
    { label: `বিকেলের নাস্তা • নং ${serialBn}`, bg: "#FFEDD5", border: "#EA580C", fg: "#7C2D12" },
    { label: `কুপন (র‍্যাফেল ড্র) • নং ${serialBn}`, bg: "#DBEAFE", border: "#2563EB", fg: "#1E3A8A" },
  ];

  const boxW = 214;
  const startX = 52;
  const gap = 13;
  tokens.forEach((tk, idx) => {
    const x = startX + idx * (boxW + gap);
    const y = 448;
    ctx.fillStyle = tk.bg;
    ctx.fillRect(x, y, boxW, 74);
    ctx.strokeStyle = tk.border;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, boxW, 74);

    ctx.fillStyle = tk.fg;
    ctx.font = `700 15px ${fontStack}`;
    ctx.fillText(tk.label, x + 12, y + 43, boxW - 24);
  });

  // Red bottom note
  ctx.fillStyle = "#B91C1C";
  ctx.font = `700 20px ${fontStack}`;
  ctx.fillText("বিঃদ্রঃ টিকিটের এই কপিটি সাথে রাখতে হবে।", 315, 575);

  const link = document.createElement("a");
  link.download = `ssdup-ticket-${formatSerialEn(data.ticketSerial)}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
