import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  handleAdminApiError,
  verifyPayment,
} from "@/lib/services/admin-service";
import { verifyPaymentSchema } from "@/lib/validation-admin";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["PAYMENT_VERIFY"],
    requireFinance: true,
  });
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = verifyPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn: parsed.error.issues[0]?.message || "সঠিক তথ্য দিন।",
        },
        { status: 400 }
      );
    }

    const payment = await verifyPayment(
      user,
      id,
      parsed.data.decision,
      parsed.data.reason,
      parsed.data.checklist
    );
    return NextResponse.json({ payment }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
