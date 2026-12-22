import { NextRequest, NextResponse } from "next/server";
import { isValidBdPhone, normalizeBdPhone } from "@/lib/bengali";
import { checkRateLimit } from "@/lib/rate-limit";
import { checkDuplicatePhone } from "@/lib/services/picnic-service";

export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`dup-check:${ip}`, 30, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "RATE_LIMITED", message_bn: "অপেক্ষা করে আবার চেষ্টা করুন।" },
      { status: 429 }
    );
  }

  const rawPhone = req.nextUrl.searchParams.get("phone") || "";
  const phone = normalizeBdPhone(rawPhone);
  if (!isValidBdPhone(phone)) {
    return NextResponse.json({ hasDuplicate: false, count: 0 }, { status: 200 });
  }

  const result = await checkDuplicatePhone(phone);
  return NextResponse.json(result, { status: 200 });
}
