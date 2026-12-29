import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  getFinancialSettings,
  handleAdminApiError,
  updateFinancialSettings,
} from "@/lib/services/admin-service";
import { financialSettingsUpdateSchema } from "@/lib/validation-admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const { errorResponse } = await requireAdminApiAccess({
    anyPermission: [
      "FINANCE_DASHBOARD",
      "FINANCE_EXPENSES",
      "PAYMENT_VERIFY",
      "SYSTEM_SETTINGS",
    ],
  });
  if (errorResponse) return errorResponse;

  try {
    const settings = await getFinancialSettings();
    return NextResponse.json({ settings }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["FINANCE_SETTINGS"],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const parsed = financialSettingsUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn: parsed.error.issues[0]?.message || "সঠিক সেটিংস তথ্য দিন।",
        },
        { status: 400 }
      );
    }

    const settings = await updateFinancialSettings(user, parsed.data);
    return NextResponse.json({ settings }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
