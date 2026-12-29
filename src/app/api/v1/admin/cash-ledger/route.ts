import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  createCashAdjustment,
  getCashLedgerData,
  handleAdminApiError,
} from "@/lib/services/admin-service";
import { cashAdjustmentCreateSchema } from "@/lib/validation-admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["PAYMENT_ENTRY", "CASH_HANDOVER"],
  });
  if (errorResponse) return errorResponse;

  return NextResponse.json(await getCashLedgerData(user), { status: 200 });
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["CASH_HANDOVER"],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const parsed = cashAdjustmentCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn:
            parsed.error.issues[0]?.message || "সমন্বয়ের তথ্য সঠিকভাবে দিন।",
        },
        { status: 400 }
      );
    }

    const entry = await createCashAdjustment(user, parsed.data);
    return NextResponse.json({ entry }, { status: 201 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
