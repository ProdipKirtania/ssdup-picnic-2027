import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { handleAdminApiError } from "@/lib/services/admin-service";
import {
  createCommitteeDepartment,
  createCommitteeGroup,
  createCommitteeMember,
  getAdminCommitteeData,
  updateCommitteeDepartment,
  updateCommitteeGroup,
  updateCommitteeMember,
} from "@/lib/services/committee-service";
import {
  committeeDepartmentCreateSchema,
  committeeDepartmentUpdateSchema,
  committeeGroupCreateSchema,
  committeeGroupUpdateSchema,
  committeeMemberCreateSchema,
  committeeMemberUpdateSchema,
} from "@/lib/validation-committee";

export const dynamic = "force-dynamic";

export async function GET() {
  const { errorResponse } = await requireAdminApiAccess({
    anyPermission: ["COMMITTEE_MANAGE", "COMMUNICATION", "SYSTEM_SETTINGS"],
  });
  if (errorResponse) return errorResponse;

  try {
    const data = await getAdminCommitteeData();
    return NextResponse.json(data, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["COMMITTEE_MANAGE", "COMMUNICATION", "SYSTEM_SETTINGS"],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const entity = body?.entity;

    if (entity === "group") {
      const parsed = committeeGroupCreateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message_bn: parsed.error.issues[0]?.message || "স্তরের সঠিক তথ্য দিন।",
          },
          { status: 400 }
        );
      }
      const group = await createCommitteeGroup(user, parsed.data);
      return NextResponse.json({ group }, { status: 201 });
    }

    if (entity === "member") {
      const parsed = committeeMemberCreateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message_bn: parsed.error.issues[0]?.message || "সদস্যের সঠিক তথ্য দিন।",
          },
          { status: 400 }
        );
      }
      const member = await createCommitteeMember(user, parsed.data);
      return NextResponse.json({ member }, { status: 201 });
    }

    if (entity === "department") {
      const parsed = committeeDepartmentCreateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message_bn: parsed.error.issues[0]?.message || "বিভাগের সঠিক তথ্য দিন।",
          },
          { status: 400 }
        );
      }
      const department = await createCommitteeDepartment(user, parsed.data);
      return NextResponse.json({ department }, { status: 201 });
    }

    return NextResponse.json(
      { error: "INVALID_ENTITY", message_bn: "অবৈধ অনুরোধ।" },
      { status: 400 }
    );
  } catch (err) {
    return handleAdminApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["COMMITTEE_MANAGE", "COMMUNICATION", "SYSTEM_SETTINGS"],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const entity = body?.entity;

    if (entity === "group") {
      const parsed = committeeGroupUpdateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message_bn: parsed.error.issues[0]?.message || "স্তরের সঠিক তথ্য দিন।",
          },
          { status: 400 }
        );
      }
      const { id, ...patch } = parsed.data;
      const group = await updateCommitteeGroup(user, id, patch);
      return NextResponse.json({ group }, { status: 200 });
    }

    if (entity === "member") {
      const parsed = committeeMemberUpdateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message_bn: parsed.error.issues[0]?.message || "সদস্যের সঠিক তথ্য দিন।",
          },
          { status: 400 }
        );
      }
      const { id, departments, ...patch } = parsed.data;
      const member = await updateCommitteeMember(user, id, patch, departments);
      return NextResponse.json({ member }, { status: 200 });
    }

    if (entity === "department") {
      const parsed = committeeDepartmentUpdateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message_bn: parsed.error.issues[0]?.message || "বিভাগের সঠিক তথ্য দিন।",
          },
          { status: 400 }
        );
      }
      const { id, assignments, ...patch } = parsed.data;
      const department = await updateCommitteeDepartment(
        user,
        id,
        patch,
        assignments
      );
      return NextResponse.json({ department }, { status: 200 });
    }

    return NextResponse.json(
      { error: "INVALID_ENTITY", message_bn: "অবৈধ অনুরোধ।" },
      { status: 400 }
    );
  } catch (err) {
    return handleAdminApiError(err);
  }
}
