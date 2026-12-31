import { NextRequest, NextResponse } from "next/server";
import { canReactivateTicket } from "@/lib/auth/rbac";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { handleAdminApiError } from "@/lib/services/admin-service";
import { reactivateTicketSlot } from "@/lib/services/ticket-service";
import { ticketReactivateSchema } from "@/lib/validation-admin";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ ticketCode: string }> }
) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["TICKET_REACTIVATE"],
  });
  if (errorResponse) return errorResponse;

  if (user.role === "HISHAB" || !canReactivateTicket(user)) {
    return NextResponse.json(
      {
        error: "FORBIDDEN",
        message_bn:
          user.role === "HISHAB"
            ? "হিসাব (Hishab) রোল থেকে বাতিল টিকিট পুনরায় সক্রিয় করা কঠোরভাবে নিষিদ্ধ।"
            : "বাতিল টিকিট পুনরায় সক্রিয় করার অনুমতি আপনার নেই।",
      },
      { status: 403 }
    );
  }

  try {
    const { ticketCode } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = ticketReactivateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn:
            parsed.error.issues[0]?.message ||
            "পুনরায় সক্রিয় করার সুনির্দিষ্ট কারণ (কমপক্ষে ৩ অক্ষর) লিখুন।",
        },
        { status: 400 }
      );
    }

    const headerKey = req.headers.get("x-idempotency-key")?.trim() || undefined;
    const idempotencyKey = parsed.data.idempotency_key || headerKey;

    const result = await reactivateTicketSlot(
      user,
      ticketCode,
      parsed.data.reason,
      idempotencyKey
    );
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
