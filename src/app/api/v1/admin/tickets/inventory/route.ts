import { NextRequest, NextResponse } from "next/server";
import { hasFinancialAccess, isSuperAdmin } from "@/lib/auth/rbac";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  getTicketInventoryOverview,
  sweepExpiredReservations,
  updateReservationTtl,
} from "@/lib/services/ticket-service";
import { handleAdminApiError } from "@/lib/services/admin-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: [
      "TICKET_INVENTORY_VIEW",
      "PAPERBOOK_SCAN_SELL",
      "TICKET_PRINT",
      "TICKET_SEARCH",
      "PAPER_BOOK",
    ],
  });
  if (errorResponse) return errorResponse;

  try {
    const overview = await getTicketInventoryOverview(hasFinancialAccess(user));
    return NextResponse.json(overview, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["TICKET_PRINT"],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const action = body?.action;

    if (action === "sweep") {
      const result = await sweepExpiredReservations(user);
      return NextResponse.json(result, { status: 200 });
    }

    if (action === "set_ttl") {
      if (!isSuperAdmin(user)) {
        return NextResponse.json(
          { error: "FORBIDDEN", message_bn: "শুধুমাত্র সুপার অ্যাডমিন রিজার্ভেশন সময় পরিবর্তন করতে পারবেন।" },
          { status: 403 }
        );
      }
      const ttl = Number(body?.reservation_ttl_minutes);
      const updated = await updateReservationTtl(user, ttl);
      return NextResponse.json({ reservation_ttl_minutes: updated }, { status: 200 });
    }

    return NextResponse.json(
      { error: "INVALID_ACTION", message_bn: "অবৈধ অনুরোধ।" },
      { status: 400 }
    );
  } catch (err) {
    return handleAdminApiError(err);
  }
}
