import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  createPaymentMethod,
  handleAdminApiError,
  listPaymentMethods,
  updatePaymentMethod,
} from "@/lib/services/admin-service";
import {
  paymentMethodMasterCreateSchema,
  paymentMethodMasterUpdateSchema,
} from "@/lib/validation-admin";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { errorResponse } = await requireAdminApiAccess({
    anyPermission: [
      "FINANCE_SETTINGS",
      "FINANCE_DASHBOARD",
      "PAYMENT_VERIFY",
      "PAYMENT_ENTRY",
      "ASSISTED_REGISTRATION",
    ],
  });
  if (errorResponse) return errorResponse;

  try {
    const includeInactive =
      req.nextUrl.searchParams.get("all") !== "0";
    const methods = await listPaymentMethods(includeInactive);
    return NextResponse.json({ payment_methods: methods }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    requireSuperAdmin: true,
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const parsed = paymentMethodMasterCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn:
            parsed.error.issues[0]?.message ||
            "পেমেন্ট মাধ্যমের তথ্য সঠিকভাবে দিন।",
        },
        { status: 400 }
      );
    }

    const method = await createPaymentMethod(user, parsed.data);
    return NextResponse.json({ payment_method: method }, { status: 201 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    requireSuperAdmin: true,
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const parsed = paymentMethodMasterUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn:
            parsed.error.issues[0]?.message ||
            "আপডেট তথ্য সঠিকভাবে দিন।",
        },
        { status: 400 }
      );
    }

    const method = await updatePaymentMethod(user, parsed.data);
    return NextResponse.json({ payment_method: method }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
