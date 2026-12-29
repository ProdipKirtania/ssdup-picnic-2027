import { NextRequest, NextResponse } from "next/server";
import { MockStoreError } from "@/lib/mock/store";
import { checkRateLimit } from "@/lib/rate-limit";
import { submitPayLaterPayment } from "@/lib/services/picnic-service";
import { extractErrorMessage } from "@/lib/services/supabase-helpers";
import { payLaterSubmitSchema } from "@/lib/validation";

export async function POST(req: NextRequest) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rate = checkRateLimit(`pay-later:${ip}`, 15, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: "RATE_LIMITED",
          message_bn: `অনেকগুলো অনুরোধ পাঠানো হয়েছে। ${rate.retryAfterSec} সেকেন্ড পর আবার চেষ্টা করুন।`,
        },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = payLaterSubmitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn:
            parsed.error.issues[0]?.message ||
            "পেমেন্টের তথ্য সঠিকভাবে পূরণ করুন।",
        },
        { status: 400 }
      );
    }

    const result = await submitPayLaterPayment(parsed.data);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof MockStoreError) {
      return NextResponse.json(
        { error: err.code, message_bn: err.message },
        { status: err.status }
      );
    }
    const msg = extractErrorMessage(err);
    if (msg.includes("DUPLICATE_TRX_ID") || msg.includes("idx_payments_unique_trx")) {
      return NextResponse.json(
        {
          error: "DUPLICATE_TRX_ID",
          message_bn:
            "এই ট্রানজেকশন আইডি (TrxID) দিয়ে ইতিপূর্বে একটি পেমেন্ট জমা দেওয়া হয়েছে।",
        },
        { status: 409 }
      );
    }
    if (msg.includes("BOOKING_EXPIRED")) {
      return NextResponse.json(
        {
          error: "BOOKING_EXPIRED",
          message_bn:
            "দুঃখিত! নির্ধারিত সময়ের মধ্যে পেমেন্ট সম্পন্ন না হওয়ায় আপনার বুকিংয়ের মেয়াদ শেষ হয়েছে।",
        },
        { status: 409 }
      );
    }
    if (msg.includes("BOOKING_NOT_FOUND")) {
      return NextResponse.json(
        {
          error: "BOOKING_NOT_FOUND",
          message_bn:
            "দুঃখিত! প্রদত্ত Booking/Ticket ID ও মোবাইল নম্বর দিয়ে কোনো সক্রিয় বুকিং পাওয়া যায়নি।",
        },
        { status: 404 }
      );
    }

    console.error("Pay-later submission error:", err);
    return NextResponse.json(
      {
        error: "PAY_LATER_FAILED",
        message_bn: "পেমেন্ট তথ্য জমা দিতে সমস্যা হয়েছে। আবার চেষ্টা করুন।",
      },
      { status: 500 }
    );
  }
}
