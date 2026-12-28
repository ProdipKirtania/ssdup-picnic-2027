import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { handleAdminApiError } from "@/lib/services/admin-service";
import { updateRbacUser } from "@/lib/services/rbac-service";
import { rbacUpdateUserSchema } from "@/lib/validation-admin";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireAdminApiAccess({
    requireSuperAdmin: true,
  });
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = rbacUpdateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn:
            parsed.error.issues[0]?.message || "আপডেট তথ্য সঠিকভাবে দিন।",
        },
        { status: 400 }
      );
    }

    const updated = await updateRbacUser(user, id, parsed.data);
    return NextResponse.json({ user: updated }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
