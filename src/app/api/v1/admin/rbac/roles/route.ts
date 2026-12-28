import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { handleAdminApiError } from "@/lib/services/admin-service";
import { updateRolePermissions } from "@/lib/services/rbac-service";
import { rolePermissionsUpdateSchema } from "@/lib/validation-admin";

export async function PATCH(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    requireSuperAdmin: true,
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const parsed = rolePermissionsUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn:
            parsed.error.issues[0]?.message ||
            "রোল ও পারমিশন তথ্য সঠিকভাবে দিন।",
        },
        { status: 400 }
      );
    }

    const updated = await updateRolePermissions(
      user,
      parsed.data.role_code,
      parsed.data.permissions
    );
    return NextResponse.json({ role: updated }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
