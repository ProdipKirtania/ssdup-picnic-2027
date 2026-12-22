import { NextRequest, NextResponse } from "next/server";
import { isSuperAdmin } from "@/lib/auth/rbac";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  createTicketBook,
  getPaperBookOverview,
  handleAdminApiError,
  voidPaperSerial,
} from "@/lib/services/admin-service";
import {
  ticketBookCreateSchema,
  voidPaperSerialSchema,
} from "@/lib/validation-admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const { errorResponse } = await requireAdminApiAccess({
    anyPermission: ["PAPER_BOOK", "REGISTRATION"],
  });
  if (errorResponse) return errorResponse;

  return NextResponse.json(await getPaperBookOverview(), { status: 200 });
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["PAPER_BOOK"],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const action = body?.action;

    if (action === "VOID_SERIAL") {
      if (!isSuperAdmin(user)) {
        return NextResponse.json(
          {
            error: "FORBIDDEN",
            message_bn: "পেপার বুক সিরিয়াল ভয়েড করতে সুপার অ্যাডমিনের অনুমতি প্রয়োজন।",
          },
          { status: 403 }
        );
      }
      const parsedVoid = voidPaperSerialSchema.safeParse(body);
      if (!parsedVoid.success) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message_bn: parsedVoid.error.issues[0]?.message || "সঠিক তথ্য দিন।",
          },
          { status: 400 }
        );
      }
      const result = await voidPaperSerial(
        user,
        parsedVoid.data.serial_number,
        parsedVoid.data.reason
      );
      return NextResponse.json({ serial: result }, { status: 200 });
    }

    const parsedBook = ticketBookCreateSchema.safeParse(body);
    if (!parsedBook.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn: parsedBook.error.issues[0]?.message || "বইয়ের সঠিক তথ্য দিন।",
        },
        { status: 400 }
      );
    }

    const book = await createTicketBook(user, parsedBook.data);
    return NextResponse.json({ book }, { status: 201 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
