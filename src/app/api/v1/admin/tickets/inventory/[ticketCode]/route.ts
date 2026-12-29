import { NextRequest, NextResponse } from "next/server";
import { hasFinancialAccess } from "@/lib/auth/rbac";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { handleAdminApiError } from "@/lib/services/admin-service";
import { getTicketSlotDetail } from "@/lib/services/ticket-service";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ ticketCode: string }> }
) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: [
      "TICKET_INVENTORY_VIEW",
      "PAPERBOOK_SCAN_SELL",
      "TICKET_SEARCH",
      "TICKET_PRINT",
      "PAPER_BOOK",
    ],
  });
  if (errorResponse) return errorResponse;

  try {
    const { ticketCode } = await context.params;
    const detail = await getTicketSlotDetail(ticketCode, hasFinancialAccess(user));
    if (!detail) {
      return NextResponse.json(
        { error: "NOT_FOUND", message_bn: "টিকিটটি খুঁজে পাওয়া যায়নি।" },
        { status: 404 }
      );
    }
    return NextResponse.json(detail, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
