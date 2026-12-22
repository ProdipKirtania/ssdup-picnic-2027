import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { getPublicDigitalTicketByToken } from "@/lib/services/ticket-service";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`ticket:${ip}`, 40, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        status: "INVALID",
        message_bn: `অনেকবার চেষ্টা করা হয়েছে। ${rate.retryAfterSec} সেকেন্ড পর আবার চেষ্টা করুন।`,
      },
      { status: 429 }
    );
  }

  const { token } = await context.params;
  const result = await getPublicDigitalTicketByToken(token);

  if (result.status === "INVALID") {
    return NextResponse.json(result, { status: 404 });
  }
  if (result.status === "REVOKED") {
    return NextResponse.json(result, { status: 410 });
  }
  return NextResponse.json(result, { status: 200 });
}
