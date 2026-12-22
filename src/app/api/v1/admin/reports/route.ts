import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { handleAdminApiError } from "@/lib/services/admin-service";
import { generateAdminReport } from "@/lib/services/phase4-service";
import { reportKeySchema } from "@/lib/validation-phase4";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: [
      "REPORTS",
      "REGISTRATION",
      "TRANSPORT",
      "PAYMENT_ENTRY",
      "PAYMENT_VERIFY",
    ],
  });
  if (errorResponse) return errorResponse;

  try {
    const rawKey = req.nextUrl.searchParams.get("key") || "families";
    const parsed = reportKeySchema.safeParse(rawKey);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "INVALID_REPORT_KEY", message_bn: "অবৈধ রিপোর্ট নির্বাচন।" },
        { status: 400 }
      );
    }

    const report = await generateAdminReport(user, parsed.data);
    return NextResponse.json({ report }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
