import { jsPDF } from "jspdf";
import { formatBdt, toBengaliDigits } from "@/lib/bengali";
import type { FinanceAnalyticsData } from "@/types/admin";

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
 * Generates an A4 Portrait Bengali Financial Statement PDF using Canvas + jsPDF
 * so Bengali typography and figures render crisply across all devices.
 */
export async function downloadFinancialStatementPdf(
  analytics: FinanceAnalyticsData,
  logoSrc?: string
): Promise<void> {
  if (typeof document === "undefined") return;
  if ("fonts" in document) {
    await document.fonts.ready;
  }

  const W = 1240;
  const H = 1754; // A4 @ 150 DPI
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const fontStack = '"Anek Bangla", "Inter", system-ui, sans-serif';
  const k = analytics.kpis;

  // White background
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  // Header Banner
  ctx.fillStyle = "#1E3A8A";
  drawRoundedRect(ctx, 48, 42, W - 96, 150, 18);
  ctx.fill();

  if (logoSrc) {
    try {
      const img = await loadImage(logoSrc);
      ctx.save();
      ctx.beginPath();
      ctx.arc(125, 117, 46, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(79, 71, 92, 92);
      ctx.drawImage(img, 81, 73, 88, 88);
      ctx.restore();
    } catch {
      // ignore missing logo in offline tests
    }
  }

  ctx.fillStyle = "#FFFFFF";
  ctx.font = `700 32px ${fontStack}`;
  ctx.fillText("সবুজবাগ সার্বজনীন দুর্গাপূজা উদযাপন পরিষদ (SSDuP)", 192, 96);
  ctx.fillStyle = "#FCD34D";
  ctx.font = `700 24px ${fontStack}`;
  ctx.fillText("সার্বজনীন আনন্দ ভ্রমণ ২০২৭ — চূড়ান্ত আর্থিক বিবরণী", 192, 136);
  ctx.fillStyle = "#DBEAFE";
  ctx.font = `500 18px ${fontStack}`;
  const rangeLabel =
    analytics.filters.from || analytics.filters.to
      ? `সময়কাল: ${analytics.filters.from || "শুরু"} থেকে ${analytics.filters.to || "আজ"}`
      : "সময়কাল: সকল যাচাইকৃত লেনদেন";
  ctx.fillText(
    `${rangeLabel} • প্রিন্ট তারিখ: ${new Date().toLocaleDateString("bn-BD")}`,
    192,
    170
  );

  let y = 225;

  const drawSectionHeader = (title: string, color: string) => {
    ctx.fillStyle = color;
    drawRoundedRect(ctx, 48, y, W - 96, 44, 10);
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `700 22px ${fontStack}`;
    ctx.fillText(title, 68, y + 30);
    y += 58;
  };

  const drawRow = (label: string, value: string, bold = false, accent = "#0F172A") => {
    ctx.fillStyle = bold ? "#F8FAFC" : "#FFFFFF";
    ctx.fillRect(54, y - 24, W - 108, 36);
    ctx.strokeStyle = "#E2E8F0";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(54, y + 12);
    ctx.lineTo(W - 54, y + 12);
    ctx.stroke();

    ctx.fillStyle = bold ? "#0F172A" : "#334155";
    ctx.font = `${bold ? "700" : "500"} 21px ${fontStack}`;
    ctx.fillText(label, 70, y);

    ctx.fillStyle = accent;
    ctx.font = `700 21px ${fontStack}`;
    ctx.textAlign = "right";
    ctx.fillText(value, W - 70, y);
    ctx.textAlign = "left";
    y += 40;
  };

  // Section 1: Income Summary
  drawSectionHeader("১. আয়ের বিবরণ (শুধুমাত্র যাচাইকৃত ও প্রাপ্ত আয়)", "#286B50");
  drawRow("টিকিট বিক্রয় (যাচাইকৃত ডিজিটাল ও নগদ)", formatBdt(k.total_ticket_collected));
  drawRow("অনুদান (যাচাইকৃত)", formatBdt(k.total_donations));
  drawRow(
    `স্পন্সরশিপ প্রাপ্ত (মোট প্রতিশ্রুতি: ${formatBdt(k.total_sponsorship_committed)}, বাকি: ${formatBdt(k.total_sponsorship_outstanding)})`,
    formatBdt(k.total_sponsorship_received)
  );
  drawRow("অন্যান্য যাচাইকৃত আয়", formatBdt(k.total_other_income));
  drawRow("সর্বমোট যাচাইকৃত আয় (Gross Verified Income)", formatBdt(k.total_gross_income), true, "#166534");
  y += 14;

  // Section 2: Expense Summary
  drawSectionHeader("২. ব্যয়ের বিবরণ (শুধুমাত্র অনুমোদিত ও পরিশোধিত খরচ)", "#B91C1C");
  if (analytics.expense_by_category.length === 0) {
    drawRow("কোনো অনুমোদিত খরচ নেই", formatBdt(0));
  } else {
    for (const cat of analytics.expense_by_category.slice(0, 8)) {
      drawRow(
        `${cat.label_bn} (${toBengaliDigits(cat.count)}টি ভাউচার)`,
        formatBdt(cat.amount)
      );
    }
  }
  drawRow(
    `মোট অনুমোদিত খরচ (অপেক্ষমাণ ${toBengaliDigits(k.total_pending_expenses_count)}টি = ${formatBdt(k.total_pending_expenses_amount)})`,
    formatBdt(k.total_approved_expenses),
    true,
    "#991B1B"
  );
  y += 14;

  // Section 3: Net Balance & Fund Position
  drawSectionHeader("৩. তহবিল অবস্থান ও নিট উদ্বৃত্ত / ঘাটতি", "#1E3A8A");
  drawRow("বিকাশ সংগ্রহ (মোট যাচাইকৃত)", formatBdt(k.bkash_collected));
  drawRow("নগদ মোবাইল ব্যাংকিং সংগ্রহ", formatBdt(k.nagad_collected));
  drawRow("ক্যাশ (নগদ) সংগ্রহ", formatBdt(k.cash_collected));
  drawRow("ব্যাংক / অন্যান্য মাধ্যমে সংগ্রহ", formatBdt(k.bank_other_collected));
  drawRow("সংগ্রহকারীর হাতে নগদ (Cash in Hand)", formatBdt(k.cash_in_hand));
  drawRow("টিকিট ফি অনাদায়ী / বকেয়া", formatBdt(k.total_ticket_due));

  // Net Surplus Highlight Box
  y += 10;
  ctx.fillStyle = "#1E3A8A";
  drawRoundedRect(ctx, 48, y, W - 96, 74, 14);
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `700 26px ${fontStack}`;
  ctx.fillText("নিট উদ্বৃত্ত / ঘাটতি (মোট যাচাইকৃত আয় − অনুমোদিত ব্যয়)", 70, y + 46);
  ctx.fillStyle = "#FCD34D";
  ctx.font = `700 30px ${fontStack}`;
  ctx.textAlign = "right";
  const netStr = `${k.net_surplus < 0 ? "-" : ""}${formatBdt(Math.abs(k.net_surplus))}`;
  ctx.fillText(netStr, W - 70, y + 48);
  ctx.textAlign = "left";

  // Footer signatures
  ctx.fillStyle = "#475569";
  ctx.font = `600 18px ${fontStack}`;
  ctx.fillText("প্রস্তুতকারী (হিসাব বিভাগ)", 80, H - 70);
  ctx.fillText("কোষাধ্যক্ষের স্বাক্ষর", W / 2 - 70, H - 70);
  ctx.fillText("আহ্বায়ক / সভাপতি অনুমোদন", W - 300, H - 70);

  const imgData = canvas.toDataURL("image/png", 1.0);
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
  });
  pdf.addImage(imgData, "PNG", 0, 0, 595.28, 841.89);
  const stamp = new Date().toISOString().slice(0, 10);
  pdf.save(`SSDuP-Financial-Statement-${stamp}.pdf`);
}
