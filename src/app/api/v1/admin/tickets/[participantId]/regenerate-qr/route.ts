import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { handleAdminApiError } from "@/lib/services/admin-service";
import { regenerateParticipantQrToken } from "@/lib/services/ticket-service";
import { voidReasonSchema } from "@/lib/validation-admin";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ participantId: string }> }
) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["TICKET_PRINT"],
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
            parsed.error.issues[0]?.message ||
            "QR কোড পুনরায় তৈরির কারণ লিখুন।",
        },
        { status: 400 }
      );
    }

    const result = await regenerateParticipantQrToken(
      user,
      participantId,
      parsed.data.reason
    );
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
