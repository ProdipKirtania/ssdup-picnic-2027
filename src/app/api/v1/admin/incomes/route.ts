import { NextRequest, NextResponse } from "next/server";
import { isSuperAdmin } from "@/lib/auth/rbac";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  createOtherIncome,
  getConsolidatedIncomes,
  handleAdminApiError,
  listOtherIncomes,
  verifyOtherIncome,
  voidOtherIncome,
} from "@/lib/services/admin-service";
import {
  donationVerifySchema,
  otherIncomeCreateSchema,
} from "@/lib/validation-admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const { errorResponse } = await requireAdminApiAccess({
    anyPermission: ["FINANCE_DASHBOARD", "FINANCE_DONATIONS", "REPORTS"],
  });
  if (errorResponse) return errorResponse;

  try {
    const [consolidated, otherIncomes] = await Promise.all([
      getConsolidatedIncomes(),
      listOtherIncomes(),
    ]);
    return NextResponse.json(
      {
        consolidated: consolidated.items,
        summary: consolidated.summary,
        other_incomes: otherIncomes,
      },
      { status: 200 }
    );
  } catch (err) {
    return handleAdminApiError(err);
  }
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["FINANCE_DASHBOARD", "FINANCE_DONATIONS"],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const parsed = otherIncomeCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn: parsed.error.issues[0]?.message || "অন্যান্য আয়ের সঠিক তথ্য দিন।",
        },
        { status: 400 }
      );
    }

    const income = await createOtherIncome(user, parsed.data);
    return NextResponse.json({ income }, { status: 201 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["PAYMENT_VERIFY", "FINANCE_DONATIONS", "FINANCE_DASHBOARD"],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = (await req.json().catch(() => null)) as {
      id?: string;
      action?: string;
      reason?: string;
    } | null;
    if (!body?.id || !body?.action) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message_bn: "আয়ের আইডি ও অ্যাকশন দিন।" },
        { status: 400 }
      );
    }

    if (body.action === "VOID") {
      if (!isSuperAdmin(user)) {
        return NextResponse.json(
          { error: "FORBIDDEN", message_bn: "শুধুমাত্র সুপার এডমিন বাতিল করতে পারবেন।" },
          { status: 403 }
        );
      }
      if (!body.reason || body.reason.trim().length < 3) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message_bn: "বাতিলের কারণ লিখুন।" },
          { status: 400 }
        );
      }
      const income = await voidOtherIncome(user, body.id, body.reason.trim());
      return NextResponse.json({ income }, { status: 200 });
    }

    const parsed = donationVerifySchema.safeParse({
      decision: body.action,
      reason: body.reason || "",
    });
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn: parsed.error.issues[0]?.message || "সঠিক সিদ্ধান্ত দিন।",
        },
        { status: 400 }
      );
    }

    const income = await verifyOtherIncome(
      user,
      body.id,
      parsed.data.decision,
      parsed.data.reason
    );
    return NextResponse.json({ income }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
