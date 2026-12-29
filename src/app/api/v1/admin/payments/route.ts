import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  handleAdminApiError,
  listPayments,
  recordPaymentOnRegistration,
} from "@/lib/services/admin-service";
import { recordPaymentSchema } from "@/lib/validation-admin";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { errorResponse } = await requireAdminApiAccess({
    anyPermission: ["PAYMENT_VERIFY", "PAYMENT_ENTRY"],
  });
  if (errorResponse) return errorResponse;

  const status = req.nextUrl.searchParams.get("status") || "ALL";
  const method = req.nextUrl.searchParams.get("method") || "ALL";
  const q = req.nextUrl.searchParams.get("q") || "";
  const from = req.nextUrl.searchParams.get("from") || "";
  const to = req.nextUrl.searchParams.get("to") || "";
  return NextResponse.json(
    { payments: await listPayments({ status, method, q, from, to }) },
    { status: 200 }
  );
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["PAYMENT_ENTRY"],
    requireFinance: true,
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const parsed = recordPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn:
            parsed.error.issues[0]?.message || "পেমেন্টের তথ্য সঠিকভাবে দিন।",
        },
        { status: 400 }
      );
    }

    const updated = await recordPaymentOnRegistration(user, parsed.data);
    return NextResponse.json({ registration: updated }, { status: 201 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
