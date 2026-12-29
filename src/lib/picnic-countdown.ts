import { toBengaliDigits } from "@/lib/bengali";

export const PICNIC_EVENT_DATE_DHAKA = "2027-02-05";
export const PICNIC_EVENT_DATE_BN = "৫ ফেব্রুয়ারি ২০২৭, শুক্রবার";
export const PICNIC_EVENT_VENUE_BN = "আপন ভুবন, খিলগাঁও, পুবাইল, গাজীপুর";
export const PICNIC_SIGNATURE_HEADING = "শুভেচ্ছান্তে-";
export const PICNIC_SIGNATURE_NAME = "প্রদীপ কির্ত্তনীয়া";
export const PICNIC_SIGNATURE_ROLE = "আহবায়ক, আনন্দ ভ্রমন-২০২৭";
export const PICNIC_CO_SIGNATURE_NAME = "অরবিন্দু দেবনাথ";
export const PICNIC_CO_SIGNATURE_ROLE = "সদস্য সচিব, আনন্দ ভ্রমন-২০২৭";

export type PicnicCountdownPhase = "BEFORE" | "EVENT_DAY" | "AFTER";

export interface PicnicCountdownInfo {
  phase: PicnicCountdownPhase;
  daysRemaining: number;
  daysRemainingBn: string;
  headlineBn: string;
  shortCountdownBn: string;
  dhakaToday: string;
}

function getDhakaCalendarDateString(now: Date): string {
  // 'en-CA' produces strict YYYY-MM-DD in the target timezone
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function calendarDateToUtcMs(yyyyMmDd: string): number {
  const [y, m, d] = yyyyMmDd.split("-").map((n) => Number.parseInt(n, 10));
  return Date.UTC(y, m - 1, d);
}

/**
 * Computes exact remaining calendar days to 5 February 2027 in Asia/Dhaka timezone,
 * preventing UTC midnight off-by-one discrepancies and negative day counts.
 */
export function getPicnicCountdown(now: Date = new Date()): PicnicCountdownInfo {
  const dhakaToday = getDhakaCalendarDateString(now);
  const diffDays = Math.round(
    (calendarDateToUtcMs(PICNIC_EVENT_DATE_DHAKA) - calendarDateToUtcMs(dhakaToday)) /
      86_400_000
  );

  if (diffDays > 0) {
    const daysBn = toBengaliDigits(diffDays);
    return {
      phase: "BEFORE",
      daysRemaining: diffDays,
      daysRemainingBn: daysBn,
      headlineBn: `আনন্দের আর মাত্র ${daysBn} দিন বাকি!`,
      shortCountdownBn: `আর মাত্র ${daysBn} দিন বাকি!`,
      dhakaToday,
    };
  }

  if (diffDays === 0) {
    return {
      phase: "EVENT_DAY",
      daysRemaining: 0,
      daysRemainingBn: "০",
      headlineBn: "আজই আমাদের আনন্দ ভ্রমণ!",
      shortCountdownBn: "আজই আমাদের আনন্দ ভ্রমণ!",
      dhakaToday,
    };
  }

  return {
    phase: "AFTER",
    daysRemaining: 0,
    daysRemainingBn: "০",
    headlineBn: "আনন্দ ভ্রমণ ২০২৭-এর স্মৃতিময় আয়োজন সম্পন্ন হয়েছে।",
    shortCountdownBn: "আনন্দ ভ্রমণ ২০২৭-এর স্মৃতিময় আয়োজন সম্পন্ন হয়েছে।",
    dhakaToday,
  };
}
