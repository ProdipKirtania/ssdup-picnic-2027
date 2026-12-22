import crypto from "crypto";
import type { RaffleEligibleParticipant, RaffleWinnerRecord } from "@/types/raffle";

/**
 * Computes a deterministic SHA-256 hash over the sorted eligible ticket pool
 * so organizers can prove the participant list did not change during the draw.
 */
export function computeRafflePoolHash(
  pool: RaffleEligibleParticipant[]
): string {
  const canonical = pool
    .slice()
    .sort((a, b) => a.ticket_serial - b.ticket_serial)
    .map((p) => `${p.ticket_code}|${p.participant_id}|${p.tracking_code}`)
    .join("\n");
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

/**
 * Cryptographically uniform Fisher-Yates shuffle using Node crypto.randomInt
 * (rejection-sampled CSPRNG, never Math.random).
 */
export function cryptographicShuffle<T>(items: T[]): T[] {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function buildRaffleWhatsappAnnouncement(
  eventTitle: string,
  winners: RaffleWinnerRecord[]
): string {
  if (winners.length === 0) {
    return `${eventTitle} — র‍্যাফল ড্রয়ের ফলাফল এখনো প্রকাশিত হয়নি।`;
  }
  const lines = [
    `🎉 *${eventTitle} — র‍্যাফল ড্র বিজয়ী তালিকা* 🎉`,
    "",
    ...winners.map(
      (w, idx) =>
        `${idx + 1}. 🏆 *${w.prize_title_bn}*\n   👤 ${w.winner_name_bn}\n   🎫 টিকিট: ${w.ticket_code} (ট্র্যাকিং: ${w.tracking_code})`
    ),
    "",
    "সবাইকে আন্তরিক অভিনন্দন! — সবুজবাগ সার্বজনীন দুর্গাপূজা উদযাপন পরিষদ",
  ];
  return lines.join("\n");
}
