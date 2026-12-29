import { NextRequest, NextResponse } from "next/server";
import { hasFinancialAccess } from "@/lib/auth/rbac";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { handleAdminApiError } from "@/lib/services/admin-service";
import { scanAdminTicketQrOrCode } from "@/lib/services/ticket-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: [
      "PAPERBOOK_SCAN_SELL",
      "PAPER_BOOK",
      "TICKET_INVENTORY_VIEW",
      "TICKET_SEARCH",
      "CHECKIN",
    ],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = (await req.json().catch(() => null)) as {
      token?: unknown;
      input?: unknown;
    } | null;
    const raw =
      typeof body?.input === "string"
        ? body.input
        : typeof body?.token === "string"
          ? body.token
          : "";

    const result = await scanAdminTicketQrOrCode(
      user,
      raw,
      hasFinancialAccess(user)
    );
    const status =
      result.scan_state === "INVALID"
        ? 404
        : result.scan_state === "REVOKED"
          ? 410
          : 200;

    return NextResponse.json(result, { status });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
