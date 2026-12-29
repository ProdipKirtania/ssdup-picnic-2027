import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  handleAdminApiError,
  listExpenseCategories,
  upsertExpenseCategory,
} from "@/lib/services/admin-service";
import { expenseCategoryUpsertSchema } from "@/lib/validation-admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const { errorResponse } = await requireAdminApiAccess({
    anyPermission: ["FINANCE_EXPENSES", "FINANCE_DASHBOARD"],
  });
  if (errorResponse) return errorResponse;

  try {
    const categories = await listExpenseCategories();
    return NextResponse.json({ categories }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["FINANCE_SETTINGS"],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const parsed = expenseCategoryUpsertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn: parsed.error.issues[0]?.message || "ক্যাটাগরির সঠিক তথ্য দিন।",
        },
        { status: 400 }
      );
    }

    const category = await upsertExpenseCategory(user, parsed.data);
    return NextResponse.json({ category }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
