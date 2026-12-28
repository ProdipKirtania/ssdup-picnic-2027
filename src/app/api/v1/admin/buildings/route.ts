import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { handleAdminApiError } from "@/lib/services/admin-service";
import {
  createBuilding,
  getAdminBuildings,
  getBuildingSummaryReport,
  updateBuilding,
} from "@/lib/services/building-service";
import {
  buildingCreateSchema,
  buildingUpdateSchema,
} from "@/lib/validation-admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const { errorResponse } = await requireAdminApiAccess({
    anyPermission: [
      "REGISTRATION",
      "ASSISTED_REGISTRATION",
      "REPORTS",
      "TRANSPORT",
      "SYSTEM_SETTINGS",
    ],
  });
  if (errorResponse) return errorResponse;

  try {
    const [buildings, report] = await Promise.all([
      getAdminBuildings(),
      getBuildingSummaryReport(),
    ]);
    return NextResponse.json({ buildings, report }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["SYSTEM_SETTINGS", "REGISTRATION"],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const parsed = buildingCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn:
            parsed.error.issues[0]?.message || "বিল্ডিংয়ের সঠিক তথ্য দিন।",
        },
        { status: 400 }
      );
    }

    const building = await createBuilding(user, parsed.data);
    return NextResponse.json({ building }, { status: 201 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["SYSTEM_SETTINGS", "REGISTRATION"],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const parsed = buildingUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn:
            parsed.error.issues[0]?.message || "বিল্ডিংয়ের সঠিক তথ্য দিন।",
        },
        { status: 400 }
      );
    }

    const { id, ...patch } = parsed.data;
    const building = await updateBuilding(user, id, patch);
    return NextResponse.json({ building }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
