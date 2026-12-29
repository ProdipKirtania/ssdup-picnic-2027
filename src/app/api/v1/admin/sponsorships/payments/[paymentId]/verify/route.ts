import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  handleAdminApiError,
  verifySponsorshipPayment,
} from "@/lib/services/admin-service";
import { donationVerifySchema } from "@/lib/validation-admin";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ paymentId: string }> }
) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["PAYMENT_VERIFY", "FINANCE_DONATIONS"],
  });
  if (errorResponse) return errorResponse;

  try {
    const { paymentId } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = donationVerifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn: parsed.error.issues[0]?.message || "সঠিক তথ্য দিন।",
        },
        { status: 400 }
      );
    }

    const payment = await verifySponsorshipPayment(
      user,
      paymentId,
      parsed.data.decision,
      parsed.data.reason
    );
    return NextResponse.json({ payment }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
