import type {
  BookingStatus,
  CanonicalRegistrationChannel,
  PaymentMethod,
  PaymentStatus,
  RegistrationChannel,
  RegistrationStatus,
} from "@/types/picnic";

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

/** Formats ticket number as 3-digit zero-padded string (001..500), preserving leading zeros. */
export function normalizeTicketNumber(raw: string): string {
  return normalizeDigits(raw).trim().replace(/\s+/g, "");
}

/** Strict validation: accepts ONLY exact 3-digit strings '001' through '500' (rejects '000', '501', '1', '01', 'SSDUP-0001', alpha). */
export function isValidTicketNumber(raw: string): boolean {
  const cleaned = normalizeTicketNumber(raw);
  return /^(00[1-9]|0[1-9][0-9]|[1-4][0-9]{2}|500)$/.test(cleaned);
}

/** Formats canonical 3-digit ticket number from integer 1..500 ('001'..'500'). */
export function formatCanonicalTicketNumber(seq: number): string {
  return String(seq).padStart(3, "0");
}

/** @deprecated Use normalizeTicketNumber for strict 3-digit ('001'..'500') normalization. */
export function normalizeTicketId(raw: string): string {
  return normalizeTicketNumber(raw);
}

/** @deprecated Use isValidTicketNumber for strict 3-digit ('001'..'500') validation. */
export function isValidSsdupTicketId(raw: string): boolean {
  return isValidTicketNumber(raw);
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

export function getPaymentMethodLabelBn(method: PaymentMethod | string): string {
  const map: Record<string, string> = {
    CASH: "ক্যাশ (Cash)",
    BKASH: "বিকাশ (bKash)",
    BKASH_PRA: "বিকাশ (bKash)",
    NAGAD: "নগদ (Nagad)",
    ROCKET: "রকেট",
    BANK: "ব্যাংক ট্রান্সফার",
    OTHER: "অন্যান্য",
    SPONSORED: "স্পন্সরড",
  };
  return map[method] ?? method;
}

export function normalizeCanonicalChannel(
  channel: RegistrationChannel | string | null | undefined
): CanonicalRegistrationChannel {
  const c = (channel || "ONLINE").toUpperCase();
  if (c === "PAPERBOOK" || c === "OFFLINE_BOOK" || c === "OFFLINE_PREPRINTED") {
    return "PAPERBOOK";
  }
  if (c === "COMMITTEE_BOOTH" || c === "BOOTH_DIGITAL" || c === "WALK_IN") {
    return "COMMITTEE_BOOTH";
  }
  return "ONLINE";
}

export function getCanonicalChannelLabelBn(
  channel: RegistrationChannel | string | null | undefined
): string {
  const canonical = normalizeCanonicalChannel(channel);
  switch (canonical) {
    case "ONLINE":
      return "অনলাইন (Online)";
    case "COMMITTEE_BOOTH":
      return "কমিটি বুথ (Booth)";
    case "PAPERBOOK":
      return "পেপার বুক (Paperbook)";
  }
}

export function getBookingStatusLabelBn(
  status: BookingStatus | string | null | undefined
): string {
  switch ((status || "BOOKED").toUpperCase()) {
    case "BOOKED":
      return "বুকড (অপেক্ষমাণ পেমেন্ট)";
    case "PENDING_VERIFICATION":
      return "যাচাই অপেক্ষমাণ";
    case "CONFIRMED":
      return "নিশ্চিত (Confirmed)";
    case "EXPIRED":
      return "মেয়াদোত্তীর্ণ (Expired)";
    case "CANCELLED":
      return "বাতিল (Cancelled)";
    default:
      return String(status || "");
  }
}

/** Formats an ISO/Date timestamp cleanly in Asia/Dhaka Bengali date+time format. */
export function formatDhakaDateTimeBn(iso: string | null | undefined): string {
  if (!iso) return "—";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return new Intl.DateTimeFormat("bn-BD", {
    timeZone: "Asia/Dhaka",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(dt);
}
