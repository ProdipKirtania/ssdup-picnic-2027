import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { readPaymentScreenshotFile } from "@/lib/payment-screenshot-storage";

const SAFE_FILENAME_RE = /^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/;

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const { errorResponse } = await requireAdminApiAccess({
    anyPermission: [
      "PAYMENT_VERIFY",
      "PAYMENT_ENTRY",
      "CASH_HANDOVER",
      "FINANCE_DASHBOARD",
      "REGISTRATION",
      "ASSISTED_REGISTRATION",
      "REPORTS",
    ],
  });
  if (errorResponse) return errorResponse;

  const { filename } = await context.params;
  if (!filename || !SAFE_FILENAME_RE.test(filename)) {
    return NextResponse.json({ error: "INVALID_FILENAME" }, { status: 400 });
  }

  const file = await readPaymentScreenshotFile(filename);
  if (!file) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(file.buffer), {
    status: 200,
    headers: {
      "Content-Type": file.contentType,
      "Cache-Control": "private, max-age=3600",
    },
  });
}
