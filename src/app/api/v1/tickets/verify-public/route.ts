import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyPublicTicketByQr } from "@/lib/services/ticket-service";

const INVALID_QR_ERROR_BN =
  "দুঃখিত! QR Code টি সঠিক নয় অথবা টিকিটটি খুঁজে পাওয়া যায়নি।";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`public-qr-verify:${ip}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "RATE_LIMITED",
        message_bn: `অনেকবার QR স্ক্যান করা হয়েছে। অনুগ্রহ করে ${rate.retryAfterSec} সেকেন্ড পর আবার চেষ্টা করুন।`,
      },
      { status: 429 }
    );
  }

  const body = (await req.json().catch(() => null)) as { token?: unknown } | null;
  const rawToken = typeof body?.token === "string" ? body.token.trim() : "";
  if (!rawToken) {
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message_bn: INVALID_QR_ERROR_BN,
      },
      { status: 400 }
    );
  }

  const result = await verifyPublicTicketByQr(rawToken);
  if (!result.ticket) {
    return NextResponse.json(
      {
        error: "INVALID_QR",
        message_bn: result.message_bn || INVALID_QR_ERROR_BN,
      },
      { status: 404 }
    );
  }

  return NextResponse.json({ ticket: result.ticket }, { status: 200 });
}
