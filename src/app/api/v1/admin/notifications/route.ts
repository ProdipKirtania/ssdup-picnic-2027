import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { handleAdminApiError } from "@/lib/services/admin-service";
import {
  listAdminNotifications,
  markAdminNotificationsRead,
} from "@/lib/services/notification-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess();
  if (errorResponse) return errorResponse;

  try {
    const rawLimit = Number(req.nextUrl.searchParams.get("limit") || "40");
    const limit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(rawLimit, 5), 100)
      : 40;
    const data = await listAdminNotifications(user, limit);
    return NextResponse.json(data, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess();
  if (errorResponse) return errorResponse;

  try {
    const body = (await req.json().catch(() => null)) as {
      ids?: unknown;
      all?: unknown;
    } | null;

    let target: string[] | "ALL" = "ALL";
    if (body?.all !== true && Array.isArray(body?.ids)) {
      target = body.ids.filter((id): id is string => typeof id === "string");
    }

    const res = await markAdminNotificationsRead(user, target);
    return NextResponse.json(res, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
