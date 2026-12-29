import { NextRequest, NextResponse } from "next/server";
import { hasAnyPermission, hasPermission } from "@/lib/auth/rbac";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  handleAdminApiError,
  listAdminRegistrations,
  registerCommitteeFamily,
} from "@/lib/services/admin-service";
import { assistedRegistrationSchema } from "@/lib/validation-admin";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: [
      "REGISTRATION",
      "ASSISTED_REGISTRATION",
      "TICKET_SEARCH",
      "REPORTS",
    ],
  });
  if (errorResponse) return errorResponse;

  try {
    const query = req.nextUrl.searchParams.get("q") || "";
    const channel = req.nextUrl.searchParams.get("channel") || "ALL";
    const status = req.nextUrl.searchParams.get("status") || "ALL";
    const paymentStatus = req.nextUrl.searchParams.get("payment_status") || "ALL";
    const buildingId = req.nextUrl.searchParams.get("building_id") || "ALL";
    const photoStatus = req.nextUrl.searchParams.get("photo_status") || "ALL";

    const items = await listAdminRegistrations(user, {
      query,
      channel,
      status,
      paymentStatus,
      buildingId,
      photoStatus,
    });
    return NextResponse.json({ registrations: items }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["ASSISTED_REGISTRATION", "REGISTRATION", "PAPER_BOOK"],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const parsed = assistedRegistrationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn:
            parsed.error.issues[0]?.message || "ফর্মের তথ্য সঠিকভাবে পূরণ করুন।",
        },
        { status: 400 }
      );
    }

    if (
      (parsed.data.channel === "OFFLINE_BOOK" ||
        parsed.data.channel === "PAPERBOOK") &&
      !hasAnyPermission(user, ["PAPER_BOOK", "PAPERBOOK_SCAN_SELL"])
    ) {
      return NextResponse.json(
        {
          error: "FORBIDDEN",
          message_bn: "পেপার বুক ডিজিটাইজেশন করার অনুমতি আপনার নেই।",
        },
        { status: 403 }
      );
    }

    if (
      parsed.data.payment.amount > 0 &&
      !hasPermission(user, "PAYMENT_ENTRY")
    ) {
      return NextResponse.json(
        {
          error: "FORBIDDEN",
          message_bn: "পেমেন্ট এন্ট্রি করার অনুমতি আপনার নেই।",
        },
        { status: 403 }
      );
    }

    const created = await registerCommitteeFamily(user, parsed.data);
    return NextResponse.json({ registration: created }, { status: 201 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
