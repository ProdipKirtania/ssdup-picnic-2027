import { NextRequest, NextResponse } from "next/server";
import { canCancelTicket } from "@/lib/auth/rbac";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { handleAdminApiError } from "@/lib/services/admin-service";
import { cancelTicketSlot } from "@/lib/services/ticket-service";
import { ticketCancelSchema } from "@/lib/validation-admin";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ ticketCode: string }> }
) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["TICKET_CANCEL"],
  });
  if (errorResponse) return errorResponse;

  if (user.role === "HISHAB" || !canCancelTicket(user)) {
    return NextResponse.json(
      {
        error: "FORBIDDEN",
        message_bn:
          user.role === "HISHAB"
            ? "হিসাব (Hishab) রোল থেকে কোনো টিকিট বাতিল করা কঠোরভাবে নিষিদ্ধ।"
            : "টিকিট বাতিল করার অনুমতি আপনার নেই।",
      },
      { status: 403 }
    );
  }

  try {
    const { ticketCode } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = ticketCancelSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn:
            parsed.error.issues[0]?.message ||
            "টিকিট বাতিলের সুনির্দিষ্ট কারণ (কমপক্ষে ৩ অক্ষর) লিখুন।",
        },
        { status: 400 }
      );
    }

    const result = await cancelTicketSlot(
      user,
      ticketCode,
      parsed.data.reason
    );
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
