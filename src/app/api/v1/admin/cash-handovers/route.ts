import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  createCashHandover,
  handleAdminApiError,
} from "@/lib/services/admin-service";
import { cashHandoverCreateSchema } from "@/lib/validation-admin";

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["PAYMENT_ENTRY"],
    requireFinance: true,
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const parsed = cashHandoverCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn: parsed.error.issues[0]?.message || "সঠিক তথ্য দিন।",
        },
        { status: 400 }
      );
    }

    const handover = await createCashHandover(user, parsed.data);
    return NextResponse.json({ handover }, { status: 201 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
