import { NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { getCashLedgerData } from "@/lib/services/admin-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const { errorResponse } = await requireAdminApiAccess({
    anyPermission: ["PAYMENT_ENTRY", "CASH_HANDOVER"],
  });
  if (errorResponse) return errorResponse;

  return NextResponse.json(await getCashLedgerData(), { status: 200 });
}
