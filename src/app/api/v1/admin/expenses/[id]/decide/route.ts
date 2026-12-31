import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  decideExpense,
  handleAdminApiError,
} from "@/lib/services/admin-service";
import { expenseDecisionSchema } from "@/lib/validation-admin";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["FINANCE_EXPENSE_APPROVE", "FINANCE_EXPENSES"],
  });
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = expenseDecisionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn: parsed.error.issues[0]?.message || "সঠিক সিদ্ধান্ত নির্বাচন করুন।",
        },
        { status: 400 }
      );
    }

    const expense = await decideExpense(
      user,
      id,
      parsed.data.decision,
      parsed.data.reason
    );
    return NextResponse.json({ expense }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
