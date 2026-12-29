import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { searchPublicTicketByIdAndPhone } from "@/lib/services/ticket-service";
import { ticketSearchSchema } from "@/lib/validation";

const GENERIC_SEARCH_ERROR_BN =
  "দুঃখিত! প্রদত্ত তথ্য দিয়ে কোনো টিকিট খুঁজে পাওয়া যায়নি। Ticket ID এবং নিবন্ধিত মোবাইল নম্বর পুনরায় যাচাই করুন।";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`public-ticket-search:${ip}`, 15, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "RATE_LIMITED",
        message_bn: `অনেকবার খোঁজা হয়েছে। অনুগ্রহ করে ${rate.retryAfterSec} সেকেন্ড পর আবার চেষ্টা করুন।`,
      },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = ticketSearchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message_bn:
          parsed.error.issues[0]?.message ||
          "সঠিক Ticket ID এবং নিবন্ধিত মোবাইল নম্বর দিন।",
      },
      { status: 400 }
    );
  }

  const ticket = await searchPublicTicketByIdAndPhone(
    parsed.data.ticket_id,
    parsed.data.mobile
  );

  if (!ticket) {
    return NextResponse.json(
      {
        error: "NOT_FOUND",
        message_bn: GENERIC_SEARCH_ERROR_BN,
      },
      { status: 404 }
    );
  }

  return NextResponse.json({ ticket }, { status: 200 });
}
