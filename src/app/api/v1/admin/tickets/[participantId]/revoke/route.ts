import { NextRequest, NextResponse } from "next/server";
import { canCancelTicket } from "@/lib/auth/rbac";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { revokeParticipantTicket } from "@/lib/services/ticket-service";
import { handleAdminApiError } from "@/lib/services/admin-service";
import { voidReasonSchema } from "@/lib/validation-admin";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ participantId: string }> }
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
            ? "হিসাব (Hishab) রোল থেকে কোনো টিকিট বাতিল করা অনুমোদিত নয়।"
            : "টিকিট বাতিল করার অনুমতি আপনার নেই।",
      },
      { status: 403 }
    );
  }

  try {
    const { participantId } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = voidReasonSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn:
            parsed.error.issues[0]?.message || "বাতিলের কারণ লিখুন।",
        },
        { status: 400 }
      );
    }

    await revokeParticipantTicket(user, participantId, parsed.data.reason);
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
