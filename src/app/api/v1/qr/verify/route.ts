import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { verifyTicketQrToken } from "@/lib/services/ticket-service";

export async function POST(req: NextRequest) {
  const { errorResponse } = await requireAdminApiAccess();
  if (errorResponse) return errorResponse;

  const body = await req.json().catch(() => null);
  const token = typeof body?.token === "string" ? body.token : "";

  const result = await verifyTicketQrToken(token);
  if (result.status === "INVALID") {
    return NextResponse.json(result, { status: 404 });
  }
  if (result.status === "REVOKED") {
    return NextResponse.json(result, { status: 410 });
  }

  return NextResponse.json(result, { status: 200 });
}
