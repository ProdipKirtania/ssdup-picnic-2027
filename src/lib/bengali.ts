import type { PaymentMethod, PaymentStatus, RegistrationStatus } from "@/types/picnic";

const BN_TO_EN_DIGITS: Record<string, string> = {
  "০": "0",
  "১": "1",
  "২": "2",
  "৩": "3",
  "৪": "4",
  "৫": "5",
  "৬": "6",
  "৭": "7",
  "৮": "8",
  "৯": "9",
};

const EN_TO_BN_DIGITS: Record<string, string> = {
  "0": "০",
  "1": "১",
  "2": "২",
  "3": "৩",
  "4": "৪",
  "5": "৫",
  "6": "৬",
  "7": "৭",
  "8": "৮",
  "9": "৯",
};

/** Converts Bengali numerals (০-৯) to ASCII English digits (0-9). */
export function normalizeDigits(input: string): string {
  return input.replace(/[০-৯]/g, (ch) => BN_TO_EN_DIGITS[ch] ?? ch);
}

/** Converts ASCII English digits (0-9) to Bengali numerals (০-৯). */
export function toBengaliDigits(value: number | string): string {
  return String(value).replace(/[0-9]/g, (ch) => EN_TO_BN_DIGITS[ch] ?? ch);
}

/** Normalizes a Bangladeshi phone number (e.g. +8801..., 8801..., ০১৭...) to 11-digit 01XXXXXXXXX. */
export function normalizeBdPhone(raw: string): string {
  const digits = normalizeDigits(raw).replace(/[\s\-()]/g, "");
  if (digits.startsWith("+8801") && digits.length === 14) {
    return digits.slice(3);
  }
  if (digits.startsWith("8801") && digits.length === 13) {
    return digits.slice(2);
  }
  return digits;
}

/** Validates standard 11-digit Bangladeshi mobile number (013-019). */
export function isValidBdPhone(raw: string): boolean {
  const normalized = normalizeBdPhone(raw);
  return /^01[3-9]\d{8}$/.test(normalized);
}

/** Formats BDT currency in Bengali numerals, e.g. ৳১,৫০০ or ফ্রি. */
export function formatBdt(amount: number, showFreeLabel = false): string {
  if (showFreeLabel && amount === 0) {
    return "ফ্রি";
  }
  const formatted = new Intl.NumberFormat("en-IN").format(Math.max(0, Math.round(amount)));
  return `৳${toBengaliDigits(formatted)}`;
}

/** Formats ticket serial with 3-digit zero padding in Bengali, e.g. ০০১. */
export function formatSerialBn(serial: number): string {
  return toBengaliDigits(String(serial).padStart(3, "0"));
}

/** Formats ticket serial in ASCII 3-digit zero-padded string, e.g. 001. */
export function formatSerialEn(serial: number): string {
  return String(serial).padStart(3, "0");
}

/** Normalizes Ticket ID (e.g. "ssdup-০০০১", "SSDUP-1", "SSDUP-0001") -> "SSDUP-0001". */
export function normalizeTicketId(raw: string): string {
  const cleaned = normalizeDigits(raw).trim().toUpperCase().replace(/\s+/g, "");
  const match = /^SSDUP-(\d{1,4})$/.exec(cleaned);
  if (!match) return cleaned;
  const num = Number.parseInt(match[1], 10);
  if (Number.isNaN(num) || num < 1 || num > 500) return cleaned;
  return `SSDUP-${String(num).padStart(4, "0")}`;
}

/** Validates canonical SSDUP-0001..SSDUP-0500 Ticket ID format. */
export function isValidSsdupTicketId(raw: string): boolean {
  const norm = normalizeTicketId(raw);
  const match = /^SSDUP-(\d{4})$/.exec(norm);
  if (!match) return false;
  const num = Number.parseInt(match[1], 10);
  return num >= 1 && num <= 500;
}

export function getRegistrationStatusLabelBn(status: RegistrationStatus): string {
  const map: Record<RegistrationStatus, string> = {
    DRAFT: "খসড়া",
    PENDING: "যাচাইয়ের অপেক্ষায়",
    CONFIRMED: "নিশ্চিত",
    REJECTED: "বাতিল (রিজেক্টেড)",
    VOID: "রদকৃত (ভয়েড)",
  };
  return map[status] ?? status;
}

export function getPaymentStatusLabelBn(status: PaymentStatus): string {
  const map: Record<PaymentStatus, string> = {
    UNPAID: "অপরিশোধিত",
    PARTIAL: "আংশিক পরিশোধিত",
    PAID: "পরিশোধিত",
    PENDING_VERIFICATION: "পেমেন্ট যাচাইয়ের অপেক্ষায়",
    REJECTED: "পেমেন্ট বাতিল",
    FREE: "ফ্রি",
    REFUND_PENDING: "রিফান্ড প্রক্রিয়াধীন",
    REFUNDED: "রিফান্ড সম্পন্ন",
    VOID: "রদকৃত",
  };
  return map[status] ?? status;
}

export function getPaymentMethodLabelBn(method: PaymentMethod): string {
  const map: Record<PaymentMethod, string> = {
    CASH: "নগদ (বুথে পরিশোধ)",
    BKASH_PRA: "বিকাশ (PRA)",
    NAGAD: "নগদ (মোবাইল ব্যাংকিং)",
    ROCKET: "রকেট",
    BANK: "ব্যাংক ট্রান্সফার",
    OTHER: "অন্যান্য",
    SPONSORED: "স্পন্সরড",
  };
  return map[method] ?? method;
}
