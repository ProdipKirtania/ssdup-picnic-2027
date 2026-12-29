import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  addSponsorshipPayment,
  handleAdminApiError,
} from "@/lib/services/admin-service";
import { sponsorshipPaymentCreateSchema } from "@/lib/validation-admin";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["FINANCE_DONATIONS", "PAYMENT_ENTRY", "CASH_HANDOVER"],
  });
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = sponsorshipPaymentCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn: parsed.error.issues[0]?.message || "সঠিক পেমেন্ট তথ্য দিন।",
        },
        { status: 400 }
      );
    }

    const payment = await addSponsorshipPayment(user, id, parsed.data);
    return NextResponse.json({ payment }, { status: 201 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
