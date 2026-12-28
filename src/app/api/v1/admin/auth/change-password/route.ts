import { NextRequest, NextResponse } from "next/server";
import {
  changeAdminOwnPassword,
  requireAdminApiAccess,
} from "@/lib/auth/session";
import { handleAdminApiError } from "@/lib/services/admin-service";
import { changeOwnPasswordSchema } from "@/lib/validation-admin";

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess();
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const parsed = changeOwnPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn:
            parsed.error.issues[0]?.message ||
            "বর্তমান ও নতুন পাসওয়ার্ড সঠিকভাবে দিন।",
        },
        { status: 400 }
      );
    }

    await changeAdminOwnPassword(
      user,
      parsed.data.current_password,
      parsed.data.new_password
    );
    return NextResponse.json(
      { ok: true, message_bn: "পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে।" },
      { status: 200 }
    );
  } catch (err) {
    return handleAdminApiError(err);
  }
}
