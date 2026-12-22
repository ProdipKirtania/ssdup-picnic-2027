import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { recordPrintBatch } from "@/lib/services/ticket-service";
import { handleAdminApiError } from "@/lib/services/admin-service";

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["TICKET_PRINT"],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const batchType =
      body?.batch_type === "PAPER_BOOK_BLANK"
        ? "PAPER_BOOK_BLANK"
        : body?.batch_type === "QR_STICKER_SHEET"
          ? "QR_STICKER_SHEET"
          : "DIGITAL_BULK";
    const ticketCount = Number.parseInt(String(body?.ticket_count ?? "0"), 10);
    if (!ticketCount || ticketCount < 1) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn: "প্রিন্ট করার জন্য কমপক্ষে ১টি টিকিট থাকতে হবে।",
        },
        { status: 400 }
      );
    }

    const batch = await recordPrintBatch(user, {
      batch_type: batchType,
      serial_start:
        typeof body?.serial_start === "number" ? body.serial_start : null,
      serial_end: typeof body?.serial_end === "number" ? body.serial_end : null,
      filter_channel:
        typeof body?.filter_channel === "string" ? body.filter_channel : null,
      filter_payment_status:
        typeof body?.filter_payment_status === "string"
          ? body.filter_payment_status
          : null,
      ticket_count: ticketCount,
      notes: typeof body?.notes === "string" ? body.notes : "",
    });

    return NextResponse.json({ batch }, { status: 201 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
