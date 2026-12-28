import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ALL_PERMISSIONS,
  DEFAULT_ROLE_PERMISSIONS,
  sanitizePermissionList,
} from "@/lib/auth/permission-catalog";
import { hasAnyPermission, hasFinancialAccess, isSuperAdmin } from "@/lib/auth/rbac";
import { isValidBdPhone, normalizeBdPhone } from "@/lib/bengali";
import {
  authenticateMockCredentials,
  changeMockOwnPassword,
  MockStoreError,
} from "@/lib/mock/store";
import { resolveLiveSessionUserFromDb } from "@/lib/services/rbac-service";
import {
  getSupabaseAuthClient,
  getSupabaseServerClient,
  isSupabaseConfigured,
} from "@/lib/supabase/server";
import type {
  AdminPermission,
  AdminSessionUser,
  PermissionMode,
  UserRole,
} from "@/types/admin";

export const SESSION_COOKIE_NAME = "ssdup_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

const globalSecretHolder = globalThis as unknown as {
  __ssdupEphemeralSecret?: string;
};

function getSessionSecret(): string {
  const configured = process.env.ADMIN_SESSION_SECRET?.trim();
  if (configured) {
    return configured;
  }
  if (!globalSecretHolder.__ssdupEphemeralSecret) {
    globalSecretHolder.__ssdupEphemeralSecret = crypto.randomBytes(32).toString("hex");
  }
  return globalSecretHolder.__ssdupEphemeralSecret;
}

interface SessionPayload extends AdminSessionUser {
  exp: number;
}

function signToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");

  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function authenticateAdminCredentials(
  identifier: string,
  password: string
): Promise<AdminSessionUser | null> {
  const trimmed = identifier.trim();
  const normalizedEmail = trimmed.toLowerCase();
  const normalizedPhone = normalizeBdPhone(trimmed);
  const phoneLookup = isValidBdPhone(normalizedPhone) ? normalizedPhone : null;

  if (isSupabaseConfigured()) {
    const authClient = getSupabaseAuthClient();
    const supabase = getSupabaseServerClient();
    if (!authClient || !supabase) return null;

    // 1. Pre-lookup by phone or email in public.users so mobile-number login works
    let preProfile: {
      id: string;
      auth_user_id: string | null;
      email: string | null;
      auth_email: string | null;
      phone: string | null;
      full_name_bn: string;
      role_code: string;
      permission_mode: string | null;
      permissions: string[] | null;
      is_active: boolean;
    } | null = null;

    if (phoneLookup) {
      const { data } = await supabase
        .from("users")
        .select(
          "id, auth_user_id, email, auth_email, phone, full_name_bn, role_code, permission_mode, permissions, is_active"
        )
        .eq("phone", phoneLookup)
        .maybeSingle();
      preProfile = data;
      if (!preProfile || !preProfile.is_active) {
        return null;
      }
    } else {
      const { data } = await supabase
        .from("users")
        .select(
          "id, auth_user_id, email, auth_email, phone, full_name_bn, role_code, permission_mode, permissions, is_active"
        )
        .ilike("email", normalizedEmail)
        .maybeSingle();
      preProfile = data;
      if (preProfile && !preProfile.is_active) {
        return null;
      }
    }

    const signInEmail =
      preProfile?.auth_email || preProfile?.email || normalizedEmail;

    const { data: authData, error: authErr } =
      await authClient.auth.signInWithPassword({
        email: signInEmail,
        password,
      });

    if (authErr || !authData.user) {
      console.error(
        `Supabase admin signIn failed for ${trimmed}:`,
        authErr?.message || "No user returned"
      );
      return null;
    }

    let profile = preProfile;
    if (!profile) {
      const { data: byAuthId } = await supabase
        .from("users")
        .select(
          "id, auth_user_id, email, auth_email, phone, full_name_bn, role_code, permission_mode, permissions, is_active"
        )
        .eq("auth_user_id", authData.user.id)
        .maybeSingle();
      profile = byAuthId;
    }

    if (!profile || !profile.is_active) {
      console.error(
        `Admin profile lookup failed for ${trimmed}:`,
        !profile ? "User row missing in public.users" : "User inactive"
      );
      return null;
    }

    await supabase
      .from("users")
      .update({ last_login_at: new Date().toISOString() })
      .eq("id", profile.id)
      .then(() => null, () => null);

    const roleCode = profile.role_code as UserRole;
    const permissionMode = (profile.permission_mode ||
      "ROLE_DEFAULT") as PermissionMode;

    let effectivePermissions: AdminPermission[];
    if (roleCode === "SUPER_ADMIN") {
      effectivePermissions = [...ALL_PERMISSIONS];
    } else if (permissionMode === "CUSTOM") {
      effectivePermissions = sanitizePermissionList(profile.permissions || []);
    } else {
      const { data: rpRow } = await supabase
        .from("role_permissions")
        .select("permissions")
        .eq("role_code", roleCode)
        .maybeSingle();
      effectivePermissions = rpRow?.permissions
        ? sanitizePermissionList(rpRow.permissions)
        : [...DEFAULT_ROLE_PERMISSIONS[roleCode]];
    }

    return {
      id: profile.id,
      email: profile.email || profile.phone || signInEmail,
      phone: profile.phone ?? null,
      name_bn: profile.full_name_bn,
      role: roleCode,
      permission_mode: permissionMode,
      permissions: effectivePermissions,
    };
  }

  return authenticateMockCredentials(trimmed, password);
}

export async function changeAdminOwnPassword(
  actor: AdminSessionUser,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  if (!isSupabaseConfigured()) {
    changeMockOwnPassword(actor, currentPassword, newPassword);
    return;
  }

  const authClient = getSupabaseAuthClient();
  const supabase = getSupabaseServerClient();
  if (!authClient || !supabase) {
    throw new Error("Supabase is not configured");
  }

  const { data: userRow, error: userErr } = await supabase
    .from("users")
    .select("id, auth_user_id, email, auth_email, phone, is_active")
    .eq("id", actor.id)
    .maybeSingle();

  if (userErr || !userRow || !userRow.is_active || !userRow.auth_user_id) {
    throw new MockStoreError("USER_NOT_FOUND", "অ্যাকাউন্ট পাওয়া যায়নি।", 404);
  }

  const signInEmail = userRow.auth_email || userRow.email;
  if (!signInEmail) {
    throw new MockStoreError("AUTH_EMAIL_MISSING", "অ্যাকাউন্ট ইমেইল পাওয়া যায়নি।", 400);
  }

  const { error: verifyErr } = await authClient.auth.signInWithPassword({
    email: signInEmail,
    password: currentPassword,
  });
  if (verifyErr) {
    throw new MockStoreError(
      "INVALID_CURRENT_PASSWORD",
      "বর্তমান পাসওয়ার্ড সঠিক নয়।",
      400
    );
  }

  const { error: updErr } = await supabase.auth.admin.updateUserById(
    userRow.auth_user_id,
    { password: newPassword }
  );
  if (updErr) {
    throw new MockStoreError("PASSWORD_UPDATE_FAILED", updErr.message, 400);
  }

  await supabase
    .from("users")
    .update({ must_change_password: false, updated_at: new Date().toISOString() })
    .eq("id", actor.id);

  const { data: ev } = await supabase
    .from("events")
    .select("id")
    .eq("slug", "ananda-bhromon-2027")
    .maybeSingle();
  if (ev?.id) {
    await supabase.from("audit_logs").insert({
      event_id: ev.id,
      actor_type: actor.role,
      actor_id: actor.id,
      actor_name: actor.name_bn,
      action: "USER_OWN_PASSWORD_CHANGED",
      entity_type: "users",
      entity_id: actor.id,
      details: { email: userRow.email, phone: userRow.phone },
    });
  }
}

export function createSignedSessionCookieValue(user: AdminSessionUser): string {
  return signToken({
    ...user,
    exp: Date.now() + SESSION_TTL_SECONDS * 1000,
  });
}

function shouldUseSecureCookie(req?: Request): boolean {
  if (!req) {
    return process.env.NODE_ENV === "production";
  }
  const forwardedProto = req.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  if (forwardedProto) {
    return forwardedProto === "https";
  }
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return process.env.NODE_ENV === "production";
  }
}

export function attachSessionCookie(
  response: NextResponse,
  user: AdminSessionUser,
  req?: Request
): void {
  const token = createSignedSessionCookieValue(user);
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(req),
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(
  response: NextResponse,
  req?: Request
): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(req),
    path: "/",
    maxAge: 0,
  });
}

export async function getAdminSession(): Promise<AdminSessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const payload = verifyToken(token);
  if (!payload) return null;
  // Always resolve live role, active flag & permissions so Super Admin updates take effect immediately
  return resolveLiveSessionUserFromDb(payload.id);
}

export async function requireAdminApiAccess(options?: {
  anyPermission?: AdminPermission[];
  requireFinance?: boolean;
  requireSuperAdmin?: boolean;
}): Promise<
  | { user: AdminSessionUser; errorResponse: null }
  | { user: null; errorResponse: NextResponse }
> {
  const user = await getAdminSession();
  if (!user) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        {
          error: "UNAUTHORIZED",
          message_bn: "এই কাজটি করার জন্য অনুগ্রহ করে অ্যাডমিন প্যানেলে লগইন করুন।",
        },
        { status: 401 }
      ),
    };
  }

  if (options?.requireSuperAdmin && !isSuperAdmin(user)) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        {
          error: "FORBIDDEN",
          message_bn: "এই সংবেদনশীল কাজটির জন্য শুধুমাত্র সুপার অ্যাডমিনের অনুমতি প্রয়োজন।",
        },
        { status: 403 }
      ),
    };
  }

  if (options?.requireFinance && !hasFinancialAccess(user)) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        {
          error: "FORBIDDEN",
          message_bn: "আর্থিক তথ্য দেখার বা পরিবর্তনের অনুমতি আপনার নেই।",
        },
        { status: 403 }
      ),
    };
  }

  if (
    options?.anyPermission &&
    options.anyPermission.length > 0 &&
    !hasAnyPermission(user, options.anyPermission)
  ) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        {
          error: "FORBIDDEN",
          message_bn: "এই মডিউল ব্যবহারের অনুমতি আপনার অ্যাকাউন্টে নেই।",
        },
        { status: 403 }
      ),
    };
  }

  return { user, errorResponse: null };
}
