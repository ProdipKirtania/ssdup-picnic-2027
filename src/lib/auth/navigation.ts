import {
  hasAnyPermission,
  hasFinancialAccess,
  hasPermission,
  isSuperAdmin,
} from "@/lib/auth/rbac";
import type { AdminSessionUser, UserRole } from "@/types/admin";

export type AdminNavTabKey =
  | "dashboard"
  | "inventory"
  | "registrations"
  | "assisted"
  | "paper-book"
  | "print"
  | "finance"
  | "notifications"
  | "transport"
  | "checkin"
  | "raffle"
  | "reports"
  | "committee"
  | "food-activities"
  | "content"
  | "audit"
  | "roles";

export type AdminNavGroupKey = "core" | "operations" | "finance" | "cms";

export interface AdminNavDefinition {
  key: AdminNavTabKey;
  href: string;
  label: string;
  group: AdminNavGroupKey;
  isVisible: (user: AdminSessionUser) => boolean;
}

export const ADMIN_NAV_GROUP_LABELS: Record<AdminNavGroupKey, string> = {
  core: "মূল কার্যক্রম",
  operations: "টিকিট ও ইভেন্ট-ডে",
  finance: "অর্থ ও রিপোর্ট",
  cms: "কমিটি ও সেটিংস",
};

export const ADMIN_NAV_DEFINITIONS: AdminNavDefinition[] = [
  {
    key: "dashboard",
    href: "/admin",
    label: "ড্যাশবোর্ড",
    group: "core",
    isVisible: (user) => isSuperAdmin(user) || hasPermission(user, "DASHBOARD"),
  },
  {
    key: "inventory",
    href: "/admin/inventory",
    label: "৫০০ টিকিট গ্রিড ও স্ক্যান",
    group: "core",
    isVisible: (user) =>
      isSuperAdmin(user) ||
      hasAnyPermission(user, [
        "TICKET_INVENTORY_VIEW",
        "PAPERBOOK_SCAN_SELL",
        "TICKET_SEARCH",
        "TICKET_PRINT",
        "PAPER_BOOK",
      ]),
  },
  {
    key: "registrations",
    href: "/admin/registrations",
    label: "নিবন্ধন তালিকা ও টিকিট সার্চ",
    group: "core",
    isVisible: (user) =>
      isSuperAdmin(user) ||
      hasAnyPermission(user, [
        "REGISTRATION",
        "ASSISTED_REGISTRATION",
        "TICKET_SEARCH",
        "REPORTS",
      ]),
  },
  {
    key: "assisted",
    href: "/admin/assisted-registration",
    label: "বুথ / ওয়াক-ইন নিবন্ধন",
    group: "core",
    isVisible: (user) =>
      hasAnyPermission(user, ["ASSISTED_REGISTRATION", "REGISTRATION"]),
  },
  {
    key: "paper-book",
    href: "/admin/paper-book",
    label: "পেপার বুক বিক্রয়",
    group: "core",
    isVisible: (user) => hasPermission(user, "PAPER_BOOK"),
  },
  {
    key: "print",
    href: "/admin/print",
    label: "টিকিট ও A4 প্রিন্ট",
    group: "operations",
    isVisible: (user) =>
      hasAnyPermission(user, ["TICKET_PRINT", "TICKET_SEARCH", "PAPER_BOOK"]),
  },
  {
    key: "checkin",
    href: "/admin/checkin",
    label: "QR চেক-ইন ও ফুড",
    group: "operations",
    isVisible: (user) => hasPermission(user, "CHECKIN"),
  },
  {
    key: "transport",
    href: "/admin/transport",
    label: "বাস ও পরিবহন",
    group: "operations",
    isVisible: (user) => hasPermission(user, "TRANSPORT"),
  },
  {
    key: "raffle",
    href: "/admin/raffle",
    label: "র‍্যাফল ড্র",
    group: "operations",
    isVisible: (user) => hasPermission(user, "RAFFLE"),
  },
  {
    key: "finance",
    href: "/admin/finance",
    label: "অর্থ, পেমেন্ট ও হিসাব",
    group: "finance",
    isVisible: (user) => hasFinancialAccess(user),
  },
  {
    key: "reports",
    href: "/admin/reports",
    label: "রিপোর্ট ও এক্সপোর্ট",
    group: "finance",
    isVisible: (user) => hasPermission(user, "REPORTS"),
  },
  {
    key: "audit",
    href: "/admin/audit-logs",
    label: "অডিট লগ",
    group: "finance",
    isVisible: (user) => hasPermission(user, "AUDIT_LOGS"),
  },
  {
    key: "notifications",
    href: "/admin/notifications",
    label: "নোটিফিকেশন ইতিহাস",
    group: "cms",
    isVisible: (user) =>
      isSuperAdmin(user) ||
      hasAnyPermission(user, ["NOTIFICATIONS_FINANCE", "NOTIFICATIONS_OPS"]),
  },
  {
    key: "committee",
    href: "/admin/committee",
    label: "কমিটি পরিচালনা",
    group: "cms",
    isVisible: (user) =>
      hasAnyPermission(user, [
        "COMMITTEE_MANAGE",
        "COMMUNICATION",
        "SYSTEM_SETTINGS",
      ]),
  },
  {
    key: "food-activities",
    href: "/admin/food-activities",
    label: "খাবার ও কার্যক্রম",
    group: "cms",
    isVisible: (user) =>
      hasAnyPermission(user, [
        "FOOD_ACTIVITIES_MANAGE",
        "COMMUNICATION",
        "SYSTEM_SETTINGS",
      ]),
  },
  {
    key: "content",
    href: "/admin/content",
    label: "ল্যান্ডিং ছবি",
    group: "cms",
    isVisible: (user) => hasPermission(user, "SYSTEM_SETTINGS"),
  },
  {
    key: "roles",
    href: "/admin/roles",
    label: "রোল ও পারমিশন",
    group: "cms",
    isVisible: (user) => isSuperAdmin(user),
  },
];

export function getPermittedNavItems(user: AdminSessionUser): AdminNavDefinition[] {
  return ADMIN_NAV_DEFINITIONS.filter((item) => item.isVisible(user));
}

export function getGroupedNavItems(user: AdminSessionUser) {
  const permitted = getPermittedNavItems(user);
  return (["core", "operations", "finance", "cms"] as const)
    .map((groupKey) => ({
      groupKey,
      label: ADMIN_NAV_GROUP_LABELS[groupKey],
      items: permitted.filter((item) => item.group === groupKey),
    }))
    .filter((g) => g.items.length > 0);
}

/**
 * Resolves the role-appropriate landing route after login.
 * If DASHBOARD is permitted (default for all 5 roles), lands on the tailored Role Dashboard (/admin);
 * otherwise automatically lands on the user's first permitted module screen.
 */
export function resolveRoleHomePath(user: AdminSessionUser): string {
  if (isSuperAdmin(user) || hasPermission(user, "DASHBOARD")) {
    return "/admin";
  }
  const permitted = getPermittedNavItems(user);
  if (permitted.length > 0) {
    return permitted[0].href;
  }
  return "/admin";
}

export function getRoleDashboardHeaderMeta(role: UserRole): {
  title_bn: string;
  subtitle_bn: string;
} {
  switch (role) {
    case "SUPER_ADMIN":
      return {
        title_bn: "সুপার অ্যাডমিন — পূর্ণ পরিচালনা ড্যাশবোর্ড",
        subtitle_bn:
          "সকল মডিউল, ৫০০-টিকিট ইনভেন্টরি, আর্থিক নিয়ন্ত্রণ ও রোল-পারমিশন পরিচালনা",
      };
    case "HISHAB":
      return {
        title_bn: "হিসাব (Finance) ড্যাশবোর্ড",
        subtitle_bn:
          "পেমেন্ট যাচাই, নগদ সংগ্রহ, হ্যান্ডওভার, অনুদান, স্পন্সরশিপ ও খরচ অনুমোদন",
      };
    case "TICKET_ASSISTANT":
      return {
        title_bn: "টিকিট অপারেশন ড্যাশবোর্ড",
        subtitle_bn:
          "পারিবারিক ও ব্যক্তিগত নিবন্ধন, বুথ সহায়তা, টিকিট অনুসন্ধান ও আসন প্রাপ্যতা",
      };
    case "COMMITTEE":
      return {
        title_bn: "কমিটি পরিচালনা ড্যাশবোর্ড",
        subtitle_bn:
          "সুপার অ্যাডমিন কর্তৃক অনুমোদিত ইভেন্ট পরিচালনা ও তদারকি তথ্য",
      };
    case "VOLUNTEER":
      return {
        title_bn: "ইভেন্ট অপারেশন (স্বেচ্ছাসেবক) ড্যাশবোর্ড",
        subtitle_bn:
          "গেট QR চেক-ইন, বাস উপস্থিতি এবং খাবার কুপন বিতরণ কার্যক্রম",
      };
  }
}
