import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { handleAdminApiError } from "@/lib/services/admin-service";
import { releaseTicketSlot } from "@/lib/services/ticket-service";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ ticketCode: string }> }
) {
  const { user, errorResponse } = await requireAdminApiAccess({
    requireSuperAdmin: true,
  });
  if (errorResponse) return errorResponse;

  try {
    const { ticketCode } = await context.params;
    const body = (await req.json().catch(() => null)) as { reason?: unknown } | null;
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";

    if (reason.length < 3) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn: "টিকিট রিলিজ করার সুনির্দিষ্ট কারণ (কমপক্ষে ৩ অক্ষর) লিখুন।",
        },
        { status: 400 }
      );
    }

    const result = await releaseTicketSlot(user, ticketCode, reason);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
