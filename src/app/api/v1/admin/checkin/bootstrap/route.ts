import { NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { handleAdminApiError } from "@/lib/services/admin-service";
import { getCheckinBootstrap } from "@/lib/services/phase4-service";

export const dynamic = "force-dynamic";

/**
 * Operational check-in bootstrap endpoint for Volunteer / Admin Offline PWA.
 * Strictly excludes financial amounts, payment TrxIDs, and sensitive personal details.
 */
export async function GET() {
  const { errorResponse } = await requireAdminApiAccess({
    anyPermission: ["CHECKIN"],
  });
  if (errorResponse) return errorResponse;

  try {
    const data = await getCheckinBootstrap();
    return NextResponse.json(data, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
