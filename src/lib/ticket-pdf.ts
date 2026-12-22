import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import {
  formatBdt,
  formatSerialBn,
  formatSerialEn,
  getRegistrationStatusLabelBn,
} from "@/lib/bengali";
import { buildTicketQrUrl, getPaymentBadgeMeta } from "@/lib/ticket-url";
import type {
  FoodPreference,
  PaymentStatus,
  RegistrationStatus,
  TShirtSize,
} from "@/types/picnic";

export interface TicketPdfInput {
  logoSrc: string;
  eventTitle: string;
  organizerName: string;
  eventDate: string;
  venue: string;
  helplinePhone: string;
  trackingCode: string;
  ticketSerial: number;
  ticketCode?: string;
  name: string;
  ageCategoryLabelBn: string;
  feeSnapshot: number;
  foodPreference: FoodPreference;
  tshirtSize: TShirtSize;
  registrationStatus: RegistrationStatus;
  paymentStatus: PaymentStatus;
  dueAmount?: number;
  qrToken: string;
  photoUrl?: string | null;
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

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.closePath();
}

/**
 * Generates a mobile-optimized portrait PDF ticket (`Ticket-[Serial]-[Tracking].pdf`)
 * using high-DPI Canvas rendering so Bengali conjuncts, branding, payment badge,
 * and scannable URL QR code render identically on Android, iOS, and Desktop.
 */
export async function downloadDigitalTicketPdf(
  data: TicketPdfInput
): Promise<void> {
  if (typeof document === "undefined") return;
  if ("fonts" in document) {
    await document.fonts.ready;
  }

  const W = 1080;
  const H = 1520;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const fontStack = '"Anek Bangla", "Inter", system-ui, sans-serif';
  const serialBn = formatSerialBn(data.ticketSerial);
  const serialEn = formatSerialEn(data.ticketSerial);
  const publicTicketId =
    data.ticketCode ||
    (data.trackingCode ? `${data.trackingCode}-${serialEn}` : serialEn);
  const paymentMeta = getPaymentBadgeMeta(data.paymentStatus);
  const qrUrl = buildTicketQrUrl(data.qrToken);

  // 1. Warm Cream Background + Forest Green & Sunshine Yellow borders
  ctx.fillStyle = "#FFF8E9";
  ctx.fillRect(0, 0, W, H);

  drawRoundedRect(ctx, 24, 24, W - 48, H - 48, 36);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#286B50";
  ctx.stroke();

  // 2. Top Forest Green Header Banner
  drawRoundedRect(ctx, 44, 44, W - 88, 220, 26);
  ctx.fillStyle = "#286B50";
  ctx.fill();

  // Organizer Logo
  try {
    const logoImg = await loadImage(data.logoSrc);
    drawRoundedRect(ctx, 72, 74, 128, 128, 20);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.drawImage(logoImg, 80, 82, 112, 112);
  } catch {
    // Graceful skip if image unreachable
  }

  ctx.fillStyle = "#F5C65D";
  ctx.font = `700 22px ${fontStack}`;
  ctx.fillText(data.organizerName, 224, 108, W - 460);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = `800 44px ${fontStack}`;
  ctx.fillText(data.eventTitle, 224, 166, W - 460);

  ctx.fillStyle = "#DFF0E3";
  ctx.font = `600 22px ${fontStack}`;
  ctx.fillText(`তারিখ: ${data.eventDate}`, 224, 210, W - 460);
  ctx.fillText(`স্থান: ${data.venue}`, 224, 242, W - 460);

  // Serial Pill Top-Right
  drawRoundedRect(ctx, W - 244, 68, 176, 124, 20);
  ctx.fillStyle = "#F5C65D";
  ctx.fill();
  ctx.fillStyle = "#26352D";
  ctx.font = `700 20px ${fontStack}`;
  ctx.fillText("টিকিট নং", W - 204, 108);
  ctx.fillStyle = "#1B4936";
  ctx.font = `800 46px ${fontStack}`;
  ctx.fillText(`#${serialBn}`, W - 216, 164);

  // 3. Highlighted Participant Name Box (+ Approved Portrait Photo if available)
  drawRoundedRect(ctx, 52, 290, W - 104, 162, 24);
  ctx.fillStyle = "#DFF0E3";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#286B50";
  ctx.stroke();

  let hasPhoto = false;
  if (data.photoUrl) {
    try {
      const photoImg = await loadImage(data.photoUrl);
      const px = W - 208;
      const py = 307;
      const ps = 128;
      ctx.save();
      drawRoundedRect(ctx, px, py, ps, ps, 22);
      ctx.clip();
      const aspect = photoImg.width / Math.max(1, photoImg.height);
      let sw = photoImg.width;
      let sh = photoImg.height;
      let sx = 0;
      let sy = 0;
      if (aspect > 1) {
        sw = sh;
        sx = (photoImg.width - sw) / 2;
      } else if (aspect < 1) {
        sh = sw;
        sy = (photoImg.height - sh) / 2;
      }
      ctx.drawImage(photoImg, sx, sy, sw, sh, px, py, ps, ps);
      ctx.restore();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#286B50";
      drawRoundedRect(ctx, px, py, ps, ps, 22);
      ctx.stroke();
      hasPhoto = true;
    } catch {
      // Skip portrait cleanly if unavailable
    }
  }

  const nameMaxWidth = hasPhoto ? W - 320 : W - 170;
  ctx.fillStyle = "#286B50";
  ctx.font = `700 22px ${fontStack}`;
  ctx.fillText("অংশগ্রহণকারীর নাম (PARTICIPANT NAME)", 84, 336);

  ctx.fillStyle = "#26352D";
  ctx.font = `800 46px ${fontStack}`;
  ctx.fillText(data.name, 84, 404, nameMaxWidth);

  // 4. Prominent Payment Status Badge Strip
  drawRoundedRect(ctx, 52, 474, W - 104, 98, 22);
  ctx.fillStyle = paymentMeta.hexBg;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = paymentMeta.hexBorder;
  ctx.stroke();

  ctx.fillStyle = paymentMeta.hexText;
  ctx.font = `700 22px ${fontStack}`;
  ctx.fillText("পেমেন্ট অবস্থা (PAYMENT STATUS):", 84, 514);
  ctx.font = `800 32px ${fontStack}`;
  const dueSuffix =
    data.dueAmount && data.dueAmount > 0
      ? ` • বকেয়া ${formatBdt(data.dueAmount)}`
      : "";
  ctx.fillText(`${paymentMeta.label_bn}${dueSuffix}`, 84, 554, W - 170);

  // 5. Middle Two-Column Card: Ticket Metadata (Left) + Scannable QR Code (Right)
  drawRoundedRect(ctx, 52, 594, 588, 370, 24);
  ctx.fillStyle = "#FFF8E9";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#78A98B";
  ctx.stroke();

  ctx.fillStyle = "#286B50";
  ctx.font = `700 22px ${fontStack}`;
  ctx.fillText("টিকিটের বিস্তারিত তথ্য", 82, 640);

  const infoLines = [
    `Ticket ID: ${publicTicketId}`,
    `বয়স ক্যাটাগরি: ${data.ageCategoryLabelBn} (${formatBdt(data.feeSnapshot, true)})`,
    `খাবারের পছন্দ: ${data.foodPreference}`,
    `টি-শার্ট সাইজ: ${data.tshirtSize === "NONE" ? "প্রযোজ্য নয়" : data.tshirtSize}`,
    `নিবন্ধন অবস্থা: ${getRegistrationStatusLabelBn(data.registrationStatus)}`,
  ];
  ctx.fillStyle = "#26352D";
  ctx.font = `600 25px ${fontStack}`;
  infoLines.forEach((line, i) => {
    ctx.fillText(line, 82, 696 + i * 52, 530);
  });

  // Right QR Container
  drawRoundedRect(ctx, 664, 594, 364, 370, 24);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#286B50";
  ctx.stroke();

  const qrDataUrl = await QRCode.toDataURL(qrUrl, {
    width: 560,
    margin: 2,
    errorCorrectionLevel: "M",
    color: { dark: "#1B3A2B", light: "#FFFFFF" },
  });
  const qrImg = await loadImage(qrDataUrl);
  ctx.drawImage(qrImg, 706, 616, 280, 280);

  ctx.fillStyle = "#286B50";
  ctx.font = `700 21px ${fontStack}`;
  ctx.fillText("যাচাই করতে QR স্ক্যান করুন", 726, 934);

  // 6. Four Meal & Coupon Vouchers (2x2 Grid)
  const coupons = [
    {
      title: "সকালের নাস্তা",
      sub: `টিকিট নং #${serialBn}`,
      bg: "#FEF3C7",
      border: "#D97706",
      fg: "#78350F",
    },
    {
      title: `দুপুরের খাবার (${data.foodPreference})`,
      sub: `টিকিট নং #${serialBn}`,
      bg: "#DFF0E3",
      border: "#286B50",
      fg: "#1B4936",
    },
    {
      title: "বিকেলের নাস্তা",
      sub: `টিকিট নং #${serialBn}`,
      bg: "#FFEDD5",
      border: "#EA580C",
      fg: "#7C2D12",
    },
    {
      title: "কুপন (র‍্যাফেল ড্র)",
      sub: `${data.name} • #${serialBn}`,
      bg: "#DBEAFE",
      border: "#2563EB",
      fg: "#1E3A8A",
    },
  ];

  const cardW = 476;
  const cardH = 140;
  coupons.forEach((cp, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 52 + col * (cardW + 24);
    const y = 994 + row * (cardH + 22);

    drawRoundedRect(ctx, x, y, cardW, cardH, 20);
    ctx.fillStyle = cp.bg;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = cp.border;
    ctx.stroke();

    ctx.fillStyle = cp.fg;
    ctx.font = `800 28px ${fontStack}`;
    ctx.fillText(cp.title, x + 24, y + 60, cardW - 48);
    ctx.font = `600 22px ${fontStack}`;
    ctx.fillText(cp.sub, x + 24, y + 104, cardW - 48);
  });

  // 7. Footer Notice & Helpline
  ctx.fillStyle = "#B91C1C";
  ctx.font = `800 26px ${fontStack}`;
  ctx.fillText("বিঃদ্রঃ পিকনিকের দিন এই ডিজিটাল/প্রিন্ট টিকিটটি সাথে রাখতে হবে।", 136, 1384);

  ctx.fillStyle = "#286B50";
  ctx.font = `600 22px ${fontStack}`;
  ctx.fillText(
    `হেল্পলাইন: ${data.helplinePhone || "০১৭০০-০০০০০১"}   •   ${data.organizerName}`,
    84,
    1440,
    W - 168
  );

  // Build mobile-friendly PDF (135mm x 190mm portrait)
  const imgData = canvas.toDataURL("image/jpeg", 0.94);
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [135, 190],
    compress: true,
  });
  pdf.addImage(imgData, "JPEG", 0, 0, 135, 190);

  const safeId = data.ticketCode
    ? data.ticketCode
    : data.trackingCode
      ? `${data.trackingCode}-${serialEn}`
      : serialEn;
  pdf.save(`Ticket-${safeId}.pdf`);
}
