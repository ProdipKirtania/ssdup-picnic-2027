import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { normalizeDigits } from "@/lib/bengali";
import {
  generateBlankPaperBookTickets,
  listPrintableTickets,
  listPrintHistory,
  listQrStickers,
} from "@/lib/services/ticket-service";
import { handleAdminApiError } from "@/lib/services/admin-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { errorResponse } = await requireAdminApiAccess({
    anyPermission: ["TICKET_PRINT", "TICKET_SEARCH", "PAPER_BOOK"],
  });
  if (errorResponse) return errorResponse;

  try {
    const mode = req.nextUrl.searchParams.get("mode") || "allocated";
    const fromRaw = req.nextUrl.searchParams.get("serial_from") || "";
    const toRaw = req.nextUrl.searchParams.get("serial_to") || "";
    const channel = req.nextUrl.searchParams.get("channel") || "ALL";
    const paymentStatus = req.nextUrl.searchParams.get("payment_status") || "ALL";

    const serialFrom = fromRaw
      ? Number.parseInt(normalizeDigits(fromRaw), 10)
      : undefined;
    const serialTo = toRaw
      ? Number.parseInt(normalizeDigits(toRaw), 10)
      : undefined;

    const history = await listPrintHistory();

    if (mode === "qr-stickers") {
      const status = req.nextUrl.searchParams.get("status") || "ALL";
      const stickers = await listQrStickers({
        seqFrom: Number.isNaN(serialFrom) ? undefined : serialFrom,
        seqTo: Number.isNaN(serialTo) ? undefined : serialTo,
        status,
      });
      return NextResponse.json({ stickers, history }, { status: 200 });
    }

    if (mode === "blank") {
      const from = serialFrom ?? 501;
      const to = serialTo ?? 515;
      const tickets = generateBlankPaperBookTickets(from, to);
      return NextResponse.json(
        { tickets, history },
        { status: 200 }
      );
    }

    const tickets = await listPrintableTickets({
      serialFrom: Number.isNaN(serialFrom) ? undefined : serialFrom,
      serialTo: Number.isNaN(serialTo) ? undefined : serialTo,
      channel,
      paymentStatus,
    });

    return NextResponse.json({ tickets, history }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
