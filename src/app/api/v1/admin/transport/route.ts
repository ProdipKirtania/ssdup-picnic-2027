import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { handleAdminApiError } from "@/lib/services/admin-service";
import {
  allocateFamilyToBus,
  createTransportBus,
  getTransportOverview,
  unassignFromBus,
  updateTransportBus,
} from "@/lib/services/phase4-service";
import {
  busAllocateSchema,
  busUnassignSchema,
  transportBusCreateSchema,
  transportBusUpdateSchema,
} from "@/lib/validation-phase4";

export const dynamic = "force-dynamic";

export async function GET() {
  const { errorResponse } = await requireAdminApiAccess({
    anyPermission: ["TRANSPORT", "REGISTRATION"],
  });
  if (errorResponse) return errorResponse;

  try {
    const overview = await getTransportOverview();
    return NextResponse.json(overview, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["TRANSPORT", "REGISTRATION"],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const action = body?.action;

    if (action === "create_bus") {
      const parsed = transportBusCreateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message_bn:
              parsed.error.issues[0]?.message || "বাসের সঠিক তথ্য দিন।",
          },
          { status: 400 }
        );
      }
      const bus = await createTransportBus(user, parsed.data);
      return NextResponse.json({ bus }, { status: 201 });
    }

    if (action === "allocate") {
      const parsed = busAllocateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message_bn:
              parsed.error.issues[0]?.message || "আসন বরাদ্দের তথ্য দিন।",
          },
          { status: 400 }
        );
      }
      const result = await allocateFamilyToBus(user, parsed.data);
      return NextResponse.json(result, { status: 200 });
    }

    if (action === "unassign") {
      const parsed = busUnassignSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message_bn: "সঠিক তথ্য দিন।" },
          { status: 400 }
        );
      }
      await unassignFromBus(user, parsed.data);
      return NextResponse.json({ ok: true }, { status: 200 });
    }

    return NextResponse.json(
      { error: "INVALID_ACTION", message_bn: "অবৈধ অনুরোধ।" },
      { status: 400 }
    );
  } catch (err) {
    return handleAdminApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["TRANSPORT", "REGISTRATION"],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const parsed = transportBusUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn: parsed.error.issues[0]?.message || "বাসের সঠিক তথ্য দিন।",
        },
        { status: 400 }
      );
    }
    const { id, ...patch } = parsed.data;
    const bus = await updateTransportBus(user, id, patch);
    return NextResponse.json({ bus }, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
