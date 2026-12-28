import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { handleAdminApiError } from "@/lib/services/admin-service";
import { createRbacUser } from "@/lib/services/rbac-service";
import { rbacCreateUserSchema } from "@/lib/validation-admin";

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    requireSuperAdmin: true,
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const parsed = rbacCreateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn:
            parsed.error.issues[0]?.message ||
            "ইউজারের তথ্য ও পাসওয়ার্ড সঠিকভাবে দিন।",
        },
        { status: 400 }
      );
    }

    const created = await createRbacUser(user, parsed.data);
    return NextResponse.json({ user: created }, { status: 201 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
