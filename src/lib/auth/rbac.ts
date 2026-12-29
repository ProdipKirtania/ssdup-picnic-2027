import { ALL_PERMISSIONS, ROLE_META } from "@/lib/auth/permission-catalog";
import type { AdminPermission, AdminSessionUser, UserRole } from "@/types/admin";

export const FINANCE_PERMISSIONS: AdminPermission[] = [
  "FINANCE_DASHBOARD",
  "PAYMENT_VERIFY",
  "PAYMENT_ENTRY",
  "CASH_HANDOVER",
  "FINANCE_EXPENSES",
  "FINANCE_DONATIONS",
  "FINANCE_SETTINGS",
];

export function getRoleLabelBn(role: UserRole): string {
  return ROLE_META[role]?.label_bn ?? role;
}

export function hasPermission(
  user: AdminSessionUser | null,
  permission: AdminPermission
): boolean {
  if (!user) return false;
  if (user.role === "SUPER_ADMIN") return true;
  return user.permissions.includes(permission);
}

export function hasAnyPermission(
  user: AdminSessionUser | null,
  permissions: AdminPermission[]
): boolean {
  if (!user) return false;
  if (user.role === "SUPER_ADMIN") return true;
  return permissions.some((p) => user.permissions.includes(p));
}

export function hasFinancialAccess(user: AdminSessionUser | null): boolean {
  if (!user) return false;
  if (user.role === "SUPER_ADMIN") return true;
  return hasAnyPermission(user, FINANCE_PERMISSIONS);
}

export function canViewDashboardOps(user: AdminSessionUser | null): boolean {
  if (!user) return false;
  if (user.role === "SUPER_ADMIN") return true;
  return hasAnyPermission(user, [
    "DASHBOARD_OPS",
    "REGISTRATION",
    "ASSISTED_REGISTRATION",
    "TICKET_SEARCH",
    "CHECKIN",
  ]);
}

export function canViewDashboardFinance(user: AdminSessionUser | null): boolean {
  if (!user) return false;
  if (user.role === "SUPER_ADMIN") return true;
  return hasAnyPermission(user, [
    "DASHBOARD_FINANCE",
    "FINANCE_DASHBOARD",
  ]);
}

export function isSuperAdmin(user: AdminSessionUser | null): boolean {
  return Boolean(user && user.role === "SUPER_ADMIN");
}

export function getAllPermissionsList(): AdminPermission[] {
  return ALL_PERMISSIONS;
}
