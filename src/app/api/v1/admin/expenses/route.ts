import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  createExpense,
  handleAdminApiError,
  listExpenses,
} from "@/lib/services/admin-service";
import { expenseCreateSchema } from "@/lib/validation-admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const { errorResponse } = await requireAdminApiAccess({
    requireFinance: true,
  });
  if (errorResponse) return errorResponse;

  return NextResponse.json({ expenses: await listExpenses() }, { status: 200 });
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["PAYMENT_ENTRY"],
    requireFinance: true,
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const parsed = expenseCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn: parsed.error.issues[0]?.message || "সঠিক খরচের তথ্য দিন।",
        },
        { status: 400 }
      );
    }

    const expense = await createExpense(user, parsed.data);
    return NextResponse.json({ expense }, { status: 201 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
