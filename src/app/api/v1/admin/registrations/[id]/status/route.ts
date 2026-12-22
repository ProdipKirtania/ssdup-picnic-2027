import { NextRequest, NextResponse } from "next/server";
import { isSuperAdmin } from "@/lib/auth/rbac";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  handleAdminApiError,
  updateRegistrationStatus,
} from "@/lib/services/admin-service";
import { registrationStatusUpdateSchema } from "@/lib/validation-admin";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["REGISTRATION"],
  });
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = registrationStatusUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn:
            parsed.error.issues[0]?.message || "সঠিক স্ট্যাটাস ও কারণ দিন।",
        },
        { status: 400 }
      );
    }

    if (parsed.data.status === "VOID" && !isSuperAdmin(user)) {
      return NextResponse.json(
        {
          error: "FORBIDDEN",
          message_bn: "নিবন্ধন ভয়েড (VOID) করতে সুপার অ্যাডমিনের অনুমতি প্রয়োজন।",
        },
        { status: 403 }
      );
    }

    const updated = await updateRegistrationStatus(
      user,
      id,
      parsed.data.status,
      parsed.data.reason
    );
    return NextResponse.json({ registration: updated }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
