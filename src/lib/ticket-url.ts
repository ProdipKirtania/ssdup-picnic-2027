import type { PaymentStatus } from "@/types/picnic";

/**
 * Resolves the canonical public path for an individual digital ticket.
 */
export function buildTicketPublicPath(token: string): string {
  return `/ticket/${encodeURIComponent(token.trim())}`;
}

/**
 * Builds the scannable QR URL pointing directly to the secure digital ticket page
 * so live payment status updates are always visible without reissuing QR codes.
 */
export function buildTicketQrUrl(token: string, explicitOrigin?: string): string {
  const cleanToken = token.trim();
  if (!cleanToken) return "";

  const origin =
    explicitOrigin ||
    (typeof window !== "undefined" ? window.location.origin : "") ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    "";

  const path = buildTicketPublicPath(cleanToken);
  if (!origin) return path;
  return `${origin.replace(/\/+$/, "")}${path}`;
}

/**
 * Extracts raw cryptographic QR token from either a scanned URL (/ticket/SSDP27...)
 * or a plain token string (SSDP27...).
 */
export function extractQrTokenFromInput(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return "";

  const match = trimmed.match(/\/ticket\/([^/?#]+)/i);
  if (match && match[1]) {
    try {
      return decodeURIComponent(match[1]).trim();
    } catch {
      return match[1].trim();
    }
  }
  return trimmed;
}

export interface PaymentBadgeMeta {
  key: "PAID" | "PENDING" | "FAILED" | "REFUNDED";
  label_bn: string;
  short_en: string;
  badgeClass: string;
  hexBg: string;
  hexBorder: string;
  hexText: string;
}

export function getPaymentBadgeMeta(status: PaymentStatus): PaymentBadgeMeta {
  if (status === "PAID" || status === "FREE") {
    return {
      key: "PAID",
      label_bn: status === "FREE" ? "ফ্রি (অনূর্ধ্ব ৩)" : "পরিশোধিত (PAID)",
      short_en: status === "FREE" ? "FREE" : "PAID",
      badgeClass:
        "border-emerald-600 bg-emerald-600 text-white",
      hexBg: "#059669",
      hexBorder: "#047857",
      hexText: "#FFFFFF",
    };
  }

  if (status === "REJECTED" || status === "VOID") {
    return {
      key: "FAILED",
      label_bn: status === "VOID" ? "বাতিল / রদকৃত (VOID)" : "পেমেন্ট ব্যর্থ (FAILED)",
      short_en: status === "VOID" ? "VOID" : "FAILED",
      badgeClass:
        "border-red-600 bg-red-600 text-white",
      hexBg: "#DC2626",
      hexBorder: "#B91C1C",
      hexText: "#FFFFFF",
    };
  }

  if (status === "REFUNDED" || status === "REFUND_PENDING") {
    return {
      key: "REFUNDED",
      label_bn:
        status === "REFUNDED"
          ? "রিফান্ড সম্পন্ন (REFUNDED)"
          : "রিফান্ড প্রক্রিয়াধীন",
      short_en: "REFUNDED",
      badgeClass:
        "border-slate-500 bg-slate-200 text-slate-900",
      hexBg: "#E2E8F0",
      hexBorder: "#64748B",
      hexText: "#0F172A",
    };
  }

  // PENDING_VERIFICATION | UNPAID | PARTIAL
  const labelMap: Record<string, string> = {
    PENDING_VERIFICATION: "পেমেন্ট যাচাইয়ের অপেক্ষায় (PENDING)",
    PARTIAL: "আংশিক পরিশোধিত (PENDING)",
    UNPAID: "পেমেন্ট বাকি (PENDING)",
  };
  return {
    key: "PENDING",
    label_bn: labelMap[status] ?? "পেমেন্ট অপেক্ষমাণ (PENDING)",
    short_en: "PENDING",
    badgeClass:
      "border-amber-500 bg-amber-100 text-amber-950",
    hexBg: "#FEF3C7",
    hexBorder: "#D97706",
    hexText: "#78350F",
  };
}
