import { NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const { user, errorResponse } = await requireAdminApiAccess();
  if (errorResponse) return errorResponse;
  return NextResponse.json({ user }, { status: 200 });
}
