import { NextRequest, NextResponse } from "next/server";
import { resolveRoleHomePath } from "@/lib/auth/navigation";
import {
  attachSessionCookie,
  authenticateAdminCredentials,
} from "@/lib/auth/session";
import { checkRateLimit } from "@/lib/rate-limit";
import { recordSystemAuditEvent } from "@/lib/services/admin-service";
import { adminLoginSchema } from "@/lib/validation-admin";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`admin-login:${ip}`, 10, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "RATE_LIMITED",
        message_bn: `অনেকবার চেষ্টা করা হয়েছে। ${rate.retryAfterSec} সেকেন্ড পর আবার চেষ্টা করুন।`,
      },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = adminLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message_bn:
          parsed.error.issues[0]?.message ||
          "সঠিক ইমেইল অথবা মোবাইল নম্বর ও পাসওয়ার্ড দিন।",
      },
      { status: 400 }
    );
  }

  const user = await authenticateAdminCredentials(
    parsed.data.identifier,
    parsed.data.password
  );

  if (!user) {
    await recordSystemAuditEvent(
      { type: "PUBLIC_AUTH", id: null, name: parsed.data.identifier.trim() },
      "USER_LOGIN_FAILED",
      "users",
      null,
      { module: "RBAC", identifier: parsed.data.identifier.trim(), ip }
    ).catch(() => null);

    return NextResponse.json(
      {
        error: "INVALID_CREDENTIALS",
        message_bn: "ইমেইল/মোবাইল নম্বর অথবা পাসওয়ার্ড সঠিক নয়।",
      },
      { status: 401 }
    );
  }

  const redirectTo = resolveRoleHomePath(user);
  await recordSystemAuditEvent(
    { type: user.role, id: user.id, name: user.name_bn },
    "USER_LOGIN",
    "users",
    user.id,
    { module: "RBAC", role: user.role, redirect_to: redirectTo, ip }
  ).catch(() => null);

  const response = NextResponse.json(
    { user, redirect_to: redirectTo },
    { status: 200 }
  );
  attachSessionCookie(response, user, req);
  return response;
}
