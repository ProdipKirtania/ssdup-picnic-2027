import { NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { listAuditLogs } from "@/lib/services/admin-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const { errorResponse } = await requireAdminApiAccess({
    anyPermission: ["REPORTS"],
    requireFinance: true,
  });
  if (errorResponse) return errorResponse;

  return NextResponse.json({ logs: await listAuditLogs(150) }, { status: 200 });
}
