import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  createDonation,
  handleAdminApiError,
  listDonations,
} from "@/lib/services/admin-service";
import { donationCreateSchema } from "@/lib/validation-admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const { errorResponse } = await requireAdminApiAccess({
    requireFinance: true,
  });
  if (errorResponse) return errorResponse;

  return NextResponse.json({ donations: await listDonations() }, { status: 200 });
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["PAYMENT_ENTRY"],
    requireFinance: true,
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const parsed = donationCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn: parsed.error.issues[0]?.message || "সঠিক তথ্য দিন।",
        },
        { status: 400 }
      );
    }

    const donation = await createDonation(user, parsed.data);
    return NextResponse.json({ donation }, { status: 201 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
