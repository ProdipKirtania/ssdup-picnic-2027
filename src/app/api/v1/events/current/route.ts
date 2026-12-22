import { NextResponse } from "next/server";
import { getPublicEventSummary } from "@/lib/services/picnic-service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const summary = await getPublicEventSummary();
    return NextResponse.json(summary, { status: 200 });
  } catch (error) {
    console.error("Error fetching current event:", error);
    return NextResponse.json(
      {
        error: "EVENT_FETCH_FAILED",
        message_bn: "ইভেন্টের তথ্য লোড করা সম্ভব হয়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।",
      },
      { status: 500 }
    );
  }
}
