import type { AdminPermission, AdminSessionUser, UserRole } from "@/types/admin";

export function getRoleLabelBn(role: UserRole): string {
  const map: Record<UserRole, string> = {
    SUPER_ADMIN: "সুপার অ্যাডমিন",
    COMMITTEE: "কমিটি সদস্য",
    VOLUNTEER: "স্বেচ্ছাসেবক",
  };
  return map[role] ?? role;
}

export function hasPermission(
  user: AdminSessionUser | null,
  permission: AdminPermission
): boolean {
  if (!user) return false;
  if (user.role === "SUPER_ADMIN") return true;
  if (user.role === "VOLUNTEER") return false;
  return user.permissions.includes(permission);
}

export function hasAnyPermission(
  user: AdminSessionUser | null,
  permissions: AdminPermission[]
): boolean {
  if (!user) return false;
  if (user.role === "SUPER_ADMIN") return true;
  return permissions.some((p) => hasPermission(user, p));
}

export function hasFinancialAccess(user: AdminSessionUser | null): boolean {
  if (!user) return false;
  if (user.role === "VOLUNTEER") return false;
  if (user.role === "SUPER_ADMIN") return true;
  return (
    user.permissions.includes("PAYMENT_ENTRY") ||
    user.permissions.includes("PAYMENT_VERIFY") ||
    user.permissions.includes("REPORTS")
  );
}

export function isSuperAdmin(user: AdminSessionUser | null): boolean {
  return Boolean(user && user.role === "SUPER_ADMIN");
}
