import { NextResponse } from "next/server";
import { PERMISSION_TREE } from "@/lib/auth/permission-catalog";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { handleAdminApiError } from "@/lib/services/admin-service";
import { getRbacOverview } from "@/lib/services/rbac-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const { errorResponse } = await requireAdminApiAccess({
    requireSuperAdmin: true,
  });
  if (errorResponse) return errorResponse;

  try {
    const data = await getRbacOverview();
    return NextResponse.json(
      {
        ...data,
        permission_tree: PERMISSION_TREE,
      },
      { status: 200 }
    );
  } catch (err) {
    return handleAdminApiError(err);
  }
}
