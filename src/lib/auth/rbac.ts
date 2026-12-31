import {
  ALL_PERMISSIONS,
  HISHAB_FORBIDDEN_PERMISSIONS,
  ROLE_META,
} from "@/lib/auth/permission-catalog";
import type { AdminPermission, AdminSessionUser, UserRole } from "@/types/admin";

export const FINANCE_PERMISSIONS: AdminPermission[] = [
  "FINANCE_DASHBOARD",
  "PAYMENT_VERIFY",
  "PAYMENT_ENTRY",
  "CASH_HANDOVER",
  "FINANCE_EXPENSES",
  "FINANCE_EXPENSE_APPROVE",
  "FINANCE_DONATIONS",
  "FINANCE_SETTINGS",
];

const HISHAB_FORBIDDEN_SET = new Set<AdminPermission>(HISHAB_FORBIDDEN_PERMISSIONS);

export function getRoleLabelBn(role: UserRole): string {
  return ROLE_META[role]?.label_bn ?? role;
}

export function hasPermission(
  user: AdminSessionUser | null,
  permission: AdminPermission
): boolean {
  if (!user) return false;
  if (user.role === "SUPER_ADMIN") return true;
  if (user.role === "HISHAB" && HISHAB_FORBIDDEN_SET.has(permission)) {
    return false;
  }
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

export function canCancelTicket(user: AdminSessionUser | null): boolean {
  if (!user || user.role === "HISHAB") return false;
  return isSuperAdmin(user) || hasPermission(user, "TICKET_CANCEL");
}

export function canReactivateTicket(user: AdminSessionUser | null): boolean {
  if (!user || user.role === "HISHAB") return false;
  return isSuperAdmin(user) || hasPermission(user, "TICKET_REACTIVATE");
}

export function canManageTicketInventory(user: AdminSessionUser | null): boolean {
  if (!user || user.role === "HISHAB") return false;
  return isSuperAdmin(user) || hasPermission(user, "TICKET_INVENTORY_MANAGE");
}

export function canManageRbac(user: AdminSessionUser | null): boolean {
  if (!user || user.role === "HISHAB") return false;
  return (
    isSuperAdmin(user) ||
    hasAnyPermission(user, ["USER_MANAGE", "ROLE_PERMISSION_MANAGE"])
  );
}

export function getAllPermissionsList(): AdminPermission[] {
  return ALL_PERMISSIONS;
}
