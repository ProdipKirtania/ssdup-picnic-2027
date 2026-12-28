import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { handleAdminApiError } from "@/lib/services/admin-service";
import {
  getCheckinBootstrap,
  syncCheckinOperations,
} from "@/lib/services/phase4-service";
import { checkinSyncBatchSchema } from "@/lib/validation-phase4";

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["CHECKIN"],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const parsed = checkinSyncBatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn:
            parsed.error.issues[0]?.message || "সিঙ্ক অপারেশনের তথ্য সঠিক নয়।",
        },
        { status: 400 }
      );
    }

    const results = await syncCheckinOperations(user, parsed.data.operations);
    const bootstrap = await getCheckinBootstrap();

    return NextResponse.json(
      { results, bootstrap },
      { status: 200 }
    );
  } catch (err) {
    return handleAdminApiError(err);
  }
}
