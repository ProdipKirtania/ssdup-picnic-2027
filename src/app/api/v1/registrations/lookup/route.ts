import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { lookupRegistrations } from "@/lib/services/picnic-service";
import { lookupQuerySchema } from "@/lib/validation";

export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`lookup:${ip}`, 15, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "RATE_LIMITED",
        message_bn: `অনেকবার খোঁজা হয়েছে। অনুগ্রহ করে ${rate.retryAfterSec} সেকেন্ড পর আবার চেষ্টা করুন।`,
      },
      { status: 429 }
    );
  }

  const tracking_code = req.nextUrl.searchParams.get("tracking_code") || "";
  const phone = req.nextUrl.searchParams.get("phone") || "";

  const parsed = lookupQuerySchema.safeParse({ tracking_code, phone });
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message_bn: parsed.error.issues[0]?.message || "সঠিক তথ্য দিন।",
      },
      { status: 400 }
    );
  }

  const families = await lookupRegistrations({
    trackingCode: parsed.data.tracking_code,
    phone: parsed.data.phone,
  });

  if (!families || families.length === 0) {
    return NextResponse.json(
      {
        error: "NOT_FOUND",
        message_bn: "প্রদত্ত তথ্যের সাথে কোনো নিবন্ধন পাওয়া যায়নি।",
      },
      { status: 404 }
    );
  }

  return NextResponse.json(
    {
      ...families[0],
      families,
    },
    { status: 200 }
  );
}
