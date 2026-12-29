import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  getFinanceAnalytics,
  handleAdminApiError,
} from "@/lib/services/admin-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["FINANCE_DASHBOARD", "REPORTS"],
  });
  if (errorResponse) return errorResponse;

  try {
    const sp = req.nextUrl.searchParams;
    const analytics = await getFinanceAnalytics(user, {
      from: sp.get("from") || "",
      to: sp.get("to") || "",
      method: sp.get("method") || "ALL",
      category: sp.get("category") || "ALL",
    });
    return NextResponse.json({ analytics }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
