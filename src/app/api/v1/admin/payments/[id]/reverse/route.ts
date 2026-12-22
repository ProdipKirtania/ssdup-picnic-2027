import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  handleAdminApiError,
  reverseOrVoidPayment,
} from "@/lib/services/admin-service";
import { voidReasonSchema } from "@/lib/validation-admin";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireAdminApiAccess({
    requireSuperAdmin: true,
  });
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const actionType = body?.action_type === "REFUNDED" ? "REFUNDED" : "VOID";
    const parsed = voidReasonSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn: parsed.error.issues[0]?.message || "কারণ উল্লেখ করুন।",
        },
        { status: 400 }
      );
    }

    const payment = await reverseOrVoidPayment(
      user,
      id,
      actionType,
      parsed.data.reason
    );
    return NextResponse.json({ payment }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
