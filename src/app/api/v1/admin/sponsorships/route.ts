import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  createSponsorship,
  handleAdminApiError,
  listSponsorships,
} from "@/lib/services/admin-service";
import { sponsorshipCreateSchema } from "@/lib/validation-admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const { errorResponse } = await requireAdminApiAccess({
    anyPermission: ["FINANCE_DONATIONS", "FINANCE_DASHBOARD"],
  });
  if (errorResponse) return errorResponse;

  try {
    const sponsorships = await listSponsorships();
    return NextResponse.json({ sponsorships }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["FINANCE_DONATIONS"],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const parsed = sponsorshipCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn: parsed.error.issues[0]?.message || "স্পন্সরশিপের সঠিক তথ্য দিন।",
        },
        { status: 400 }
      );
    }

    const sponsorship = await createSponsorship(user, parsed.data);
    return NextResponse.json({ sponsorship }, { status: 201 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
