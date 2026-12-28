import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  decideCashHandover,
  handleAdminApiError,
} from "@/lib/services/admin-service";
import { cashHandoverDecisionSchema } from "@/lib/validation-admin";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["CASH_HANDOVER"],
  });
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = cashHandoverDecisionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn: parsed.error.issues[0]?.message || "সঠিক সিদ্ধান্ত দিন।",
        },
        { status: 400 }
      );
    }

    const handover = await decideCashHandover(
      user,
      id,
      parsed.data.decision,
      parsed.data.notes
    );
    return NextResponse.json({ handover }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
