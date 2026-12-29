import { NextRequest, NextResponse } from "next/server";
import {
  savePaymentScreenshotFile,
  ScreenshotUploadError,
} from "@/lib/payment-screenshot-storage";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rate = checkRateLimit(`pay-screenshot:${ip}`, 15, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: "RATE_LIMITED",
          message_bn: `অনেকগুলো ফাইল পাঠানো হয়েছে। ${rate.retryAfterSec} সেকেন্ড পর চেষ্টা করুন।`,
        },
        { status: 429 }
      );
    }

    const formData = await req.formData().catch(() => null);
    const file = formData?.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        {
          error: "FILE_REQUIRED",
          message_bn: "পেমেন্ট স্ক্রিনশট ফাইল নির্বাচন করুন।",
        },
        { status: 400 }
      );
    }

    const saved = await savePaymentScreenshotFile(file);
    return NextResponse.json(saved, { status: 201 });
  } catch (err) {
    if (err instanceof ScreenshotUploadError) {
      return NextResponse.json(
        { error: err.code, message_bn: err.message },
        { status: err.status }
      );
    }
    console.error("Payment screenshot upload failed:", err);
    return NextResponse.json(
      {
        error: "UPLOAD_FAILED",
        message_bn: "স্ক্রিনশট আপলোড করা যায়নি।",
      },
      { status: 500 }
    );
  }
}
