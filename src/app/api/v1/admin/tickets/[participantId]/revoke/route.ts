import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { revokeParticipantTicket } from "@/lib/services/ticket-service";
import { handleAdminApiError } from "@/lib/services/admin-service";
import { voidReasonSchema } from "@/lib/validation-admin";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ participantId: string }> }
) {
  const { user, errorResponse } = await requireAdminApiAccess({
    requireSuperAdmin: true,
  });
  if (errorResponse) return errorResponse;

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
