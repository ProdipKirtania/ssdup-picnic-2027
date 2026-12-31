import {
  ALL_PERMISSIONS,
  DEFAULT_ROLE_PERMISSIONS,
  findForbiddenHishabPermissions,
  ROLE_META,
  sanitizePermissionList,
} from "@/lib/auth/permission-catalog";
import { isValidBdPhone, normalizeBdPhone } from "@/lib/bengali";
import {
  createMockRbacUser,
  getMockRbacOverview,
  MockStoreError,
  resolveMockSessionUserById,
  updateMockRbacUser,
  updateMockRolePermissions,
} from "@/lib/mock/store";
import { getActiveEventIdFromSupabase } from "@/lib/services/supabase-helpers";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type {
  AdminPermission,
  AdminSessionUser,
  AdminUserAccountRecord,
  PermissionMode,
  RolePermissionTemplateRecord,
  UserRole,
} from "@/types/admin";

function computeEffectiveSupabasePermissions(
  roleCode: UserRole,
  permissionMode: PermissionMode | null | undefined,
  userPermissions: string[] | null | undefined,
  rolePermissionsMap: Map<UserRole, AdminPermission[]>
): AdminPermission[] {
  if (roleCode === "SUPER_ADMIN") {
    return [...ALL_PERMISSIONS];
  }
  if (permissionMode === "CUSTOM") {
    return sanitizePermissionList(userPermissions || [], roleCode);
  }
  return sanitizePermissionList(
    rolePermissionsMap.get(roleCode) || [...DEFAULT_ROLE_PERMISSIONS[roleCode]],
    roleCode
  );
}

export async function resolveLiveSessionUserFromDb(
  userId: string
): Promise<AdminSessionUser | null> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return resolveMockSessionUserById(userId);
  }

  const { data: userRow, error } = await supabase
    .from("users")
    .select(
      "id, email, phone, auth_email, full_name_bn, role_code, permission_mode, permissions, is_active"
    )
    .eq("id", userId)
    .maybeSingle();

  if (error || !userRow || !userRow.is_active) {
    return null;
  }

  const roleCode = userRow.role_code as UserRole;
  const permissionMode = (userRow.permission_mode ||
    "ROLE_DEFAULT") as PermissionMode;

  let effectivePermissions: AdminPermission[];
  if (roleCode === "SUPER_ADMIN") {
    effectivePermissions = [...ALL_PERMISSIONS];
  } else if (permissionMode === "CUSTOM") {
    effectivePermissions = sanitizePermissionList(userRow.permissions || [], roleCode);
  } else {
    const { data: rpRow } = await supabase
      .from("role_permissions")
      .select("permissions")
      .eq("role_code", roleCode)
      .maybeSingle();
    effectivePermissions = rpRow?.permissions
      ? sanitizePermissionList(rpRow.permissions, roleCode)
      : sanitizePermissionList([...DEFAULT_ROLE_PERMISSIONS[roleCode]], roleCode);
  }

  return {
    id: userRow.id,
    email: userRow.email || userRow.phone || userRow.auth_email || "",
    phone: userRow.phone ?? null,
    name_bn: userRow.full_name_bn,
    role: roleCode,
    permission_mode: permissionMode,
    permissions: effectivePermissions,
  };
}

export async function getRbacOverview(): Promise<{
  roles: RolePermissionTemplateRecord[];
  users: AdminUserAccountRecord[];
}> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return getMockRbacOverview();
  }

  const [rpRes, usersRes] = await Promise.all([
    supabase.from("role_permissions").select("*"),
    supabase
      .from("users")
      .select("*")
      .order("created_at", { ascending: true }),
  ]);

  const rpMap = new Map<
    UserRole,
    { permissions: AdminPermission[]; updated_by_name: string; updated_at: string }
  >();
  for (const row of rpRes.data || []) {
    const code = row.role_code as UserRole;
    rpMap.set(code, {
      permissions:
        code === "SUPER_ADMIN"
          ? [...ALL_PERMISSIONS]
          : sanitizePermissionList(row.permissions || []),
      updated_by_name: row.updated_by_name || "System",
      updated_at: row.updated_at || new Date().toISOString(),
    });
  }

  const order: UserRole[] = [
    "SUPER_ADMIN",
    "HISHAB",
    "TICKET_ASSISTANT",
    "COMMITTEE",
    "VOLUNTEER",
  ];
  const rolePermOnlyMap = new Map<UserRole, AdminPermission[]>();
  const roles: RolePermissionTemplateRecord[] = order.map((code) => {
    const row = rpMap.get(code);
    const perms =
      row?.permissions ?? [...DEFAULT_ROLE_PERMISSIONS[code]];
    rolePermOnlyMap.set(code, perms);
    return {
      role_code: code,
      label_bn: ROLE_META[code].label_bn,
      description_bn: ROLE_META[code].description_bn,
      permissions: perms,
      updated_by_name: row?.updated_by_name || "System Default",
      updated_at: row?.updated_at || new Date().toISOString(),
    };
  });

  const users: AdminUserAccountRecord[] = (usersRes.data || []).map((u) => {
    const roleCode = u.role_code as UserRole;
    const mode = (u.permission_mode || "ROLE_DEFAULT") as PermissionMode;
    return {
      id: u.id,
      auth_user_id: u.auth_user_id ?? null,
      email: u.email ?? null,
      phone: u.phone ?? null,
      full_name_bn: u.full_name_bn,
      role_code: roleCode,
      permission_mode: mode,
      permissions: sanitizePermissionList(u.permissions || []),
      effective_permissions: computeEffectiveSupabasePermissions(
        roleCode,
        mode,
        u.permissions,
        rolePermOnlyMap
      ),
      is_active: Boolean(u.is_active),
      must_change_password: Boolean(u.must_change_password),
      last_login_at: u.last_login_at ?? null,
      created_at: u.created_at,
      updated_at: u.updated_at,
    };
  });

  return { roles, users };
}

export async function updateRolePermissions(
  actor: AdminSessionUser,
  roleCode: Exclude<UserRole, "SUPER_ADMIN">,
  permissions: string[]
): Promise<RolePermissionTemplateRecord> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return updateMockRolePermissions(actor, roleCode, permissions);
  }

  const sanitized = sanitizePermissionList(permissions);
  if (roleCode === "HISHAB") {
    const forbidden = findForbiddenHishabPermissions(permissions);
    if (forbidden.length > 0) {
      throw new MockStoreError(
        "HISHAB_FORBIDDEN_PERMISSIONS",
        "হিসাব (Hishab) রোলে টিকিট বাতিল, পুনঃসক্রিয়করণ, ইনভেন্টরি পরিবর্তন বা ইউজার-রোল ব্যবস্থাপনার অনুমতি দেওয়া যাবে না।",
        403
      );
    }
  }
  const { data: existing } = await supabase
    .from("role_permissions")
    .select("permissions")
    .eq("role_code", roleCode)
    .maybeSingle();

  const now = new Date().toISOString();
  const { error } = await supabase.from("role_permissions").upsert(
    {
      role_code: roleCode,
      permissions: sanitized,
      updated_by_name: actor.name_bn,
      updated_at: now,
    },
    { onConflict: "role_code" }
  );
  if (error) throw error;

  const eventId = await getActiveEventIdFromSupabase(supabase);
  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "ROLE_PERMISSIONS_UPDATED",
    entity_type: "role_permissions",
    entity_id: null,
    details: {
      actor_name: actor.name_bn,
      role_code: roleCode,
      previous_permissions: existing?.permissions ?? [],
      new_permissions: sanitized,
    },
  });

  return {
    role_code: roleCode,
    label_bn: ROLE_META[roleCode].label_bn,
    description_bn: ROLE_META[roleCode].description_bn,
    permissions: sanitized,
    updated_by_name: actor.name_bn,
    updated_at: now,
  };
}

export async function createRbacUser(
  actor: AdminSessionUser,
  input: {
    full_name_bn: string;
    email?: string;
    phone?: string;
    password: string;
    role_code: UserRole;
    permission_mode: PermissionMode;
    permissions: string[];
    is_active: boolean;
  }
): Promise<AdminUserAccountRecord> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return createMockRbacUser(actor, input);
  }

  const cleanEmail = input.email ? input.email.trim().toLowerCase() : null;
  const cleanPhone =
    input.phone && isValidBdPhone(normalizeBdPhone(input.phone))
      ? normalizeBdPhone(input.phone)
      : null;

  if (!cleanEmail && !cleanPhone) {
    throw new MockStoreError(
      "LOGIN_ID_REQUIRED",
      "মোবাইল নম্বর অথবা ইমেইল — অন্তত একটি অবশ্যই দিন।",
      400
    );
  }

  if (cleanEmail) {
    const { data: dupEmail } = await supabase
      .from("users")
      .select("id")
      .ilike("email", cleanEmail)
      .maybeSingle();
    if (dupEmail) {
      throw new MockStoreError(
        "DUPLICATE_EMAIL",
        `"${cleanEmail}" ইমেইল দিয়ে ইতিমধ্যেই অ্যাকাউন্ট রয়েছে।`,
        409
      );
    }
  }
  if (cleanPhone) {
    const { data: dupPhone } = await supabase
      .from("users")
      .select("id")
      .eq("phone", cleanPhone)
      .maybeSingle();
    if (dupPhone) {
      throw new MockStoreError(
        "DUPLICATE_PHONE",
        `"${cleanPhone}" মোবাইল নম্বর দিয়ে ইতিমধ্যেই অ্যাকাউন্ট রয়েছে।`,
        409
      );
    }
  }

  const authEmail = cleanEmail || `u.${cleanPhone}@phone.ssdup.local`;
  const { data: createdAuth, error: authCreateErr } =
    await supabase.auth.admin.createUser({
      email: authEmail,
      password: input.password,
      email_confirm: true,
      user_metadata: {
        full_name_bn: input.full_name_bn.trim(),
        role_code: input.role_code,
        phone: cleanPhone,
      },
    });

  if (authCreateErr || !createdAuth.user) {
    throw new MockStoreError(
      "AUTH_CREATE_FAILED",
      authCreateErr?.message || "Supabase Auth অ্যাকাউন্ট তৈরি করা যায়নি।",
      400
    );
  }

  const mode: PermissionMode =
    input.role_code === "SUPER_ADMIN" ? "ROLE_DEFAULT" : input.permission_mode;
  if (input.role_code === "HISHAB" && mode === "CUSTOM") {
    const forbidden = findForbiddenHishabPermissions(input.permissions);
    if (forbidden.length > 0) {
      throw new MockStoreError(
        "HISHAB_FORBIDDEN_PERMISSIONS",
        "হিসাব (Hishab) অ্যাকাউন্টে টিকিট বাতিল, পুনঃসক্রিয়করণ, ইনভেন্টরি পরিবর্তন বা ইউজার-রোল ব্যবস্থাপনার অনুমতি দেওয়া যাবে না।",
        403
      );
    }
  }
  const sanitizedPerms =
    mode === "CUSTOM"
      ? sanitizePermissionList(input.permissions, input.role_code)
      : [...DEFAULT_ROLE_PERMISSIONS[input.role_code]];

  const { data: inserted, error: insertErr } = await supabase
    .from("users")
    .insert({
      auth_user_id: createdAuth.user.id,
      email: cleanEmail,
      auth_email: authEmail,
      phone: cleanPhone,
      full_name_bn: input.full_name_bn.trim(),
      role_code: input.role_code,
      permission_mode: mode,
      permissions: sanitizedPerms,
      is_active: input.is_active,
      must_change_password: false,
    })
    .select("*")
    .single();

  if (insertErr || !inserted) {
    await supabase.auth.admin.deleteUser(createdAuth.user.id).catch(() => null);
    throw insertErr || new Error("Failed to insert user record");
  }

  const eventId = await getActiveEventIdFromSupabase(supabase);
  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "RBAC_USER_CREATED",
    entity_type: "users",
    entity_id: inserted.id,
    details: {
      actor_name: actor.name_bn,
      full_name_bn: inserted.full_name_bn,
      email: inserted.email,
      phone: inserted.phone,
      role_code: inserted.role_code,
      permission_mode: inserted.permission_mode,
      permissions: inserted.permissions,
    },
  });

  const { users } = await getRbacOverview();
  return users.find((u) => u.id === inserted.id)!;
}

export async function updateRbacUser(
  actor: AdminSessionUser,
  userId: string,
  input: {
    full_name_bn?: string;
    email?: string;
    phone?: string;
    role_code?: UserRole;
    permission_mode?: PermissionMode;
    permissions?: string[];
    is_active?: boolean;
    new_password?: string;
  }
): Promise<AdminUserAccountRecord> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return updateMockRbacUser(actor, userId, input);
  }

  const { data: existing, error: fetchErr } = await supabase
    .from("users")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (fetchErr || !existing) {
    throw new MockStoreError("USER_NOT_FOUND", "ইউজার পাওয়া যায়নি।", 404);
  }

  if (existing.id === actor.id) {
    if (input.is_active === false) {
      throw new MockStoreError(
        "SELF_DEACTIVATION_FORBIDDEN",
        "নিজের সুপার অ্যাডমিন অ্যাকাউন্ট নিষ্ক্রিয় করা যাবে না।",
        400
      );
    }
    if (input.role_code && input.role_code !== "SUPER_ADMIN") {
      throw new MockStoreError(
        "SELF_DEMOTION_FORBIDDEN",
        "নিজের সুপার অ্যাডমিন রোল পরিবর্তন করা যাবে না।",
        400
      );
    }
    if (
      (input.permission_mode && input.permission_mode !== existing.permission_mode) ||
      input.permissions !== undefined
    ) {
      throw new MockStoreError(
        "SELF_PERMISSION_MODIFICATION_FORBIDDEN",
        "নিজের অ্যাকাউন্টের পারমিশন নিজে পরিবর্তন করা অনুমোদিত নয়।",
        403
      );
    }
  }

  const nextEmail =
    input.email !== undefined
      ? input.email
        ? input.email.trim().toLowerCase()
        : null
      : (existing.email as string | null);

  const nextPhone =
    input.phone !== undefined
      ? input.phone
        ? normalizeBdPhone(input.phone)
        : null
      : (existing.phone as string | null);

  if (!nextEmail && !nextPhone) {
    throw new MockStoreError(
      "LOGIN_ID_REQUIRED",
      "ইমেইল বা মোবাইল নম্বর — অন্তত একটি থাকতে হবে।",
      400
    );
  }

  if (nextEmail) {
    const { data: dupEmail } = await supabase
      .from("users")
      .select("id")
      .ilike("email", nextEmail)
      .neq("id", userId)
      .maybeSingle();
    if (dupEmail) {
      throw new MockStoreError(
        "DUPLICATE_EMAIL",
        `"${nextEmail}" ইমেইল ইতিমধ্যেই ব্যবহৃত হচ্ছে।`,
        409
      );
    }
  }

  if (nextPhone) {
    const { data: dupPhone } = await supabase
      .from("users")
      .select("id")
      .eq("phone", nextPhone)
      .neq("id", userId)
      .maybeSingle();
    if (dupPhone) {
      throw new MockStoreError(
        "DUPLICATE_PHONE",
        `"${nextPhone}" মোবাইল নম্বর ইতিমধ্যেই ব্যবহৃত হচ্ছে।`,
        409
      );
    }
  }

  const nextRole = (input.role_code || existing.role_code) as UserRole;
  const nextMode: PermissionMode =
    nextRole === "SUPER_ADMIN"
      ? "ROLE_DEFAULT"
      : ((input.permission_mode || existing.permission_mode || "ROLE_DEFAULT") as PermissionMode);
  if (
    nextRole === "HISHAB" &&
    nextMode === "CUSTOM" &&
    input.permissions !== undefined &&
    findForbiddenHishabPermissions(input.permissions).length > 0
  ) {
    throw new MockStoreError(
      "HISHAB_FORBIDDEN_PERMISSIONS",
      "হিসাব (Hishab) অ্যাকাউন্টে টিকিট বাতিল, পুনঃসক্রিয়করণ, ইনভেন্টরি পরিবর্তন বা ইউজার-রোল ব্যবস্থাপনার অনুমতি দেওয়া যাবে না।",
      403
    );
  }
  const nextPerms =
    input.permissions !== undefined
      ? sanitizePermissionList(input.permissions, nextRole)
      : sanitizePermissionList(existing.permissions || [], nextRole);

  const nextAuthEmail =
    nextEmail || existing.auth_email || `u.${nextPhone}@phone.ssdup.local`;

  if (existing.auth_user_id) {
    const authPatch: {
      email?: string;
      password?: string;
      email_confirm?: boolean;
    } = {};
    if (nextAuthEmail !== existing.auth_email) {
      authPatch.email = nextAuthEmail;
      authPatch.email_confirm = true;
    }
    if (input.new_password && input.new_password.trim().length >= 6) {
      authPatch.password = input.new_password;
    }
    if (Object.keys(authPatch).length > 0) {
      const { error: authUpdErr } = await supabase.auth.admin.updateUserById(
        existing.auth_user_id,
        authPatch
      );
      if (authUpdErr) {
        throw new MockStoreError("AUTH_UPDATE_FAILED", authUpdErr.message, 400);
      }
    }
  }

  const { error: updErr } = await supabase
    .from("users")
    .update({
      full_name_bn:
        input.full_name_bn !== undefined
          ? input.full_name_bn.trim()
          : existing.full_name_bn,
      email: nextEmail,
      auth_email: nextAuthEmail,
      phone: nextPhone,
      role_code: nextRole,
      permission_mode: nextMode,
      permissions: nextPerms,
      is_active:
        input.is_active !== undefined ? input.is_active : existing.is_active,
      updated_at: new Date().toISOString(),
    })
    .eq("id", userId);

  if (updErr) throw updErr;

  const eventId = await getActiveEventIdFromSupabase(supabase);
  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "RBAC_USER_UPDATED",
    entity_type: "users",
    entity_id: userId,
    details: {
      actor_name: actor.name_bn,
      previous: {
        role_code: existing.role_code,
        permission_mode: existing.permission_mode,
        permissions: existing.permissions,
        is_active: existing.is_active,
      },
      next: {
        role_code: nextRole,
        permission_mode: nextMode,
        permissions: nextPerms,
        is_active:
          input.is_active !== undefined ? input.is_active : existing.is_active,
        password_reset: Boolean(input.new_password),
      },
    },
  });

  const { users } = await getRbacOverview();
  return users.find((u) => u.id === userId)!;
}
