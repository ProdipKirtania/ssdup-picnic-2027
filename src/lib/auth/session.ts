import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { hasAnyPermission, hasFinancialAccess, isSuperAdmin } from "@/lib/auth/rbac";
import {
  getSupabaseAuthClient,
  getSupabaseServerClient,
  isSupabaseConfigured,
} from "@/lib/supabase/server";
import type { AdminPermission, AdminSessionUser, UserRole } from "@/types/admin";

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

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

interface EnvAccountConfig {
  id: string;
  email: string;
  password: string;
  name_bn: string;
  role: UserRole;
  permissions: AdminPermission[];
}

function getMockAccountsFromEnv(): EnvAccountConfig[] {
  const accounts: EnvAccountConfig[] = [];

  if (process.env.ADMIN_LOGIN_EMAIL && process.env.ADMIN_LOGIN_PASSWORD) {
    accounts.push({
      id: "env-super-admin",
      email: process.env.ADMIN_LOGIN_EMAIL.trim().toLowerCase(),
      password: process.env.ADMIN_LOGIN_PASSWORD,
      name_bn: process.env.ADMIN_LOGIN_NAME_BN || "সুপার অ্যাডমিন",
      role: "SUPER_ADMIN",
      permissions: [
        "REGISTRATION",
        "PAYMENT_ENTRY",
        "PAYMENT_VERIFY",
        "PAPER_BOOK",
        "TICKET_PRINT",
        "TRANSPORT",
        "REPORTS",
        "COMMUNICATION",
      ],
    });
  }

  if (process.env.COMMITTEE_LOGIN_EMAIL && process.env.COMMITTEE_LOGIN_PASSWORD) {
    accounts.push({
      id: "env-committee-1",
      email: process.env.COMMITTEE_LOGIN_EMAIL.trim().toLowerCase(),
      password: process.env.COMMITTEE_LOGIN_PASSWORD,
      name_bn: process.env.COMMITTEE_LOGIN_NAME_BN || "কমিটি সদস্য",
      role: "COMMITTEE",
      permissions: [
        "REGISTRATION",
        "PAYMENT_ENTRY",
        "PAYMENT_VERIFY",
        "PAPER_BOOK",
        "TICKET_PRINT",
        "REPORTS",
      ],
    });
  }

  if (process.env.VOLUNTEER_LOGIN_EMAIL && process.env.VOLUNTEER_LOGIN_PASSWORD) {
    accounts.push({
      id: "env-volunteer-1",
      email: process.env.VOLUNTEER_LOGIN_EMAIL.trim().toLowerCase(),
      password: process.env.VOLUNTEER_LOGIN_PASSWORD,
      name_bn: process.env.VOLUNTEER_LOGIN_NAME_BN || "স্বেচ্ছাসেবক",
      role: "VOLUNTEER",
      permissions: [],
    });
  }

  return accounts;
}

export async function authenticateAdminCredentials(
  email: string,
  password: string
): Promise<AdminSessionUser | null> {
  const normalizedEmail = email.trim().toLowerCase();

  if (isSupabaseConfigured()) {
    const authClient = getSupabaseAuthClient();
    const supabase = getSupabaseServerClient();
    if (!authClient || !supabase) return null;

    const { data: authData, error: authErr } =
      await authClient.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

    if (authErr || !authData.user) {
      console.error(
        `Supabase admin signIn failed for ${normalizedEmail}:`,
        authErr?.message || "No user returned"
      );
      return null;
    }

    const { data: byAuthId, error: byAuthErr } = await supabase
      .from("users")
      .select("id, email, full_name_bn, role_code, permissions, is_active")
      .eq("auth_user_id", authData.user.id)
      .maybeSingle();

    const profileRes =
      byAuthId
        ? { data: byAuthId, error: null }
        : await supabase
            .from("users")
            .select("id, email, full_name_bn, role_code, permissions, is_active")
            .ilike("email", normalizedEmail)
            .maybeSingle();

    if (profileRes.error || !profileRes.data || !profileRes.data.is_active) {
      console.error(
        `Admin profile lookup failed for ${normalizedEmail}:`,
        byAuthErr?.message ||
          profileRes.error?.message ||
          (!profileRes.data ? "User row missing in public.users" : "User inactive")
      );
      return null;
    }

    const profile = profileRes.data;
    return {
      id: profile.id,
      email: profile.email,
      name_bn: profile.full_name_bn,
      role: profile.role_code as UserRole,
      permissions: (profile.permissions || []) as AdminPermission[],
    };
  }

  const accounts = getMockAccountsFromEnv();
  const matched = accounts.find(
    (acc) => acc.email === normalizedEmail && safeEqual(acc.password, password)
  );
  if (!matched) {
    return null;
  }

  return {
    id: matched.id,
    email: matched.email,
    name_bn: matched.name_bn,
    role: matched.role,
    permissions: matched.permissions,
  };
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
  return {
    id: payload.id,
    email: payload.email,
    name_bn: payload.name_bn,
    role: payload.role,
    permissions: payload.permissions,
  };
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
