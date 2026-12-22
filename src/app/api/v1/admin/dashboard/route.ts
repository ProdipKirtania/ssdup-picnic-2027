import { NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  getAdminDashboardSummary,
  handleAdminApiError,
} from "@/lib/services/admin-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const { user, errorResponse } = await requireAdminApiAccess();
  if (errorResponse) return errorResponse;

  try {
    const summary = await getAdminDashboardSummary(user);
    return NextResponse.json(summary, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
