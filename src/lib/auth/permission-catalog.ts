import type { AdminPermission, UserRole } from "@/types/admin";

export interface PermissionLeafNode {
  code: AdminPermission;
  label_bn: string;
  description_bn: string;
}

export interface PermissionCategoryGroup {
  key: string;
  label_bn: string;
  description_bn: string;
  items: PermissionLeafNode[];
}

/**
 * Hierarchical permission tree presented with parent/child checkboxes in
 * Super Admin's Role & Permission Management UI and enforced on backend APIs.
 */
export const PERMISSION_TREE: PermissionCategoryGroup[] = [
  {
    key: "dashboard",
    label_bn: "ড্যাশবোর্ড (Dashboard)",
    description_bn: "ড্যাশবোর্ড প্রবেশাধিকার ও অনুমোদিত তথ্য প্রদর্শন",
    items: [
      {
        code: "DASHBOARD",
        label_bn: "ড্যাশবোর্ড পাতা দেখা (Dashboard Access)",
        description_bn: "মূল পরিচালনা ড্যাশবোর্ড স্ক্রিনে প্রবেশ",
      },
      {
        code: "DASHBOARD_OPS",
        label_bn: "নিবন্ধন ও কার্যক্রম পরিসংখ্যান",
        description_bn: "পরিবার, অংশগ্রহণকারী, বয়স, খাবার ও টি-শার্ট সংখ্যা",
      },
      {
        code: "DASHBOARD_FINANCE",
        label_bn: "ড্যাশবোর্ড আর্থিক সারসংক্ষেপ",
        description_bn: "মোট আদায়, বকেয়া, হাতে নগদ ও উদ্বৃত্ত কার্ড",
      },
    ],
  },
  {
    key: "finance",
    label_bn: "অর্থ ও হিসাব (Accounts / Finance)",
    description_bn: "ফিন্যান্স ড্যাশবোর্ড, পেমেন্ট যাচাই, ক্যাশ সংগ্রহ, খরচ ও অনুদান",
    items: [
      {
        code: "FINANCE_DASHBOARD",
        label_bn: "ফিন্যান্স ড্যাশবোর্ড ও হিসাব বিবরণী",
        description_bn: "অর্থ ও হিসাব পাতায় প্রবেশ ও আর্থিক সামারি দেখা",
      },
      {
        code: "PAYMENT_VERIFY",
        label_bn: "পেমেন্ট যাচাই (Payment Verification)",
        description_bn: "বিকাশ/নগদ/রকেট পেমেন্ট অ্যাপ্রুভ ও রিজেক্ট করা",
      },
      {
        code: "PAYMENT_ENTRY",
        label_bn: "নগদ সংগ্রহ ও পেমেন্ট এন্ট্রি (Cash Collection)",
        description_bn: "নগদ/বুথ পেমেন্ট সংগ্রহ রেকর্ড করা ও ক্যাশ লেজার দেখা",
      },
      {
        code: "CASH_HANDOVER",
        label_bn: "ক্যাশ হ্যান্ডওভার (Cash Handover)",
        description_bn: "কোষাধ্যক্ষের কাছে নগদ জমা দেওয়া ও অনুমোদন করা",
      },
      {
        code: "FINANCE_EXPENSES",
        label_bn: "খরচ ব্যবস্থাপনা (Expenses)",
        description_bn: "ভেন্যু, খাবার, পরিবহন ও অন্যান্য খরচ যুক্ত/বাতিল",
      },
      {
        code: "FINANCE_EXPENSE_APPROVE",
        label_bn: "খরচ অনুমোদন ও রিভিউ (Expense Approve)",
        description_bn: "আর্থিক খরচের আবেদন অনুমোদন বা বাতিল সিদ্ধান্ত প্রদান",
      },
      {
        code: "FINANCE_DONATIONS",
        label_bn: "অনুদান ও স্পন্সরশিপ (Donations & Sponsorship)",
        description_bn: "অনুদান ও স্পন্সরশিপ রেকর্ড ও পরিচালনা",
      },
      {
        code: "FINANCE_SETTINGS",
        label_bn: "আর্থিক সেটিংস ও খরচের খাত (Financial Settings)",
        description_bn: "বিকাশ/নগদ অ্যাকাউন্ট, অনুমোদন নীতি ও খরচের ক্যাটাগরি নিয়ন্ত্রণ",
      },
      {
        code: "REPORTS",
        label_bn: "রিপোর্ট ও ফিন্যান্স রিপোর্ট (Finance Reports & Exports)",
        description_bn: "রিপোর্ট কেন্দ্র, আর্থিক এক্সপোর্ট ও CSV ডাউনলোড",
      },
    ],
  },
  {
    key: "registration",
    label_bn: "টিকিট ও নিবন্ধন (Ticket Registration)",
    description_bn: "পারিবারিক নিবন্ধন, সহায়তাকারী নিবন্ধন ও টিকিট অনুসন্ধান",
    items: [
      {
        code: "REGISTRATION",
        label_bn: "পারিবারিক ও অংশগ্রহণকারী নিবন্ধন ব্যবস্থাপনা",
        description_bn: "নিবন্ধন তালিকা দেখা, স্ট্যাটাস ও অংশগ্রহণকারীর তথ্য পরিচালনা",
      },
      {
        code: "ASSISTED_REGISTRATION",
        label_bn: "বুথ / ওয়াক-ইন সহায়তাকারী নিবন্ধন (Assisted Registration)",
        description_bn: "অংশগ্রহণকারীদের পক্ষে পরিবার ও ব্যক্তিগত টিকিট নিবন্ধন করা",
      },
      {
        code: "TICKET_SEARCH",
        label_bn: "টিকিট অনুসন্ধান ও QR যাচাই (Ticket Search)",
        description_bn: "টিকিট/ট্র্যাকিং নম্বর খোঁজা ও QR বৈধতা যাচাই",
      },
      {
        code: "TICKET_INVENTORY_VIEW",
        label_bn: "৫০০ টিকিট ভিজ্যুয়াল ইনভেন্টরি গ্রিড",
        description_bn: "৫০০টি টিকিটের লাইভ খালি/বুকড/বিক্রিত স্ট্যাটাস গ্রিড দেখা",
      },
      {
        code: "TICKET_INVENTORY_MANAGE",
        label_bn: "টিকিট ইনভেন্টরি ও স্লট ব্যবস্থাপনা",
        description_bn: "৫০০ টিকিটের ইনভেন্টরি রিজার্ভেশন, রিলিজ ও স্লট নিয়ন্ত্রণ",
      },
      {
        code: "TICKET_CANCEL",
        label_bn: "টিকিট ও নিবন্ধন বাতিল (Cancel / Revoke)",
        description_bn: "টিকিট বা নিবন্ধন বাতিল করা (হিসাব রোলের জন্য সর্বদা নিষিদ্ধ)",
      },
      {
        code: "TICKET_REACTIVATE",
        label_bn: "বাতিল টিকিট পুনরায় সক্রিয় করা (Reactivate)",
        description_bn: "শুধুমাত্র CANCELLED টিকিট পুনরায় AVAILABLE করা (হিসাব রোলের জন্য নিষিদ্ধ)",
      },
      {
        code: "PAPERBOOK_SCAN_SELL",
        label_bn: "QR স্ক্যান করে পেপার বুক বিক্রয় (Scan & Sell)",
        description_bn: "ফিজিক্যাল QR স্টিকার স্ক্যান করে পেপার বুক টিকিট বিক্রি",
      },
      {
        code: "TICKET_PRINT",
        label_bn: "টিকিট ও A4 QR প্রিন্ট ইঞ্জিন",
        description_bn: "A4 QR স্টিকার শিট, বাল্ক প্রিন্ট ও রিপ্রিন্ট",
      },
      {
        code: "PAPER_BOOK",
        label_bn: "পেপার বুক ডিজিটাইজেশন",
        description_bn: "অফলাইন বই বিতরণ ও সিরিয়াল ডিজিটাইজেশন",
      },
    ],
  },
  {
    key: "operations",
    label_bn: "মাঠ ও ইভেন্ট পরিচালনা (Event Operations)",
    description_bn: "গেট চেক-ইন, বাস পরিবহন ও র‍্যাফল ড্র",
    items: [
      {
        code: "CHECKIN",
        label_bn: "চেক-ইন ও ফুড কুপন (Check-in)",
        description_bn: "অফলাইন/অনলাইন গেট উপস্থিতি, QR স্ক্যান ও খাবার কুপন বিতরণ",
      },
      {
        code: "TRANSPORT",
        label_bn: "বাস ও পরিবহন ব্যবস্থাপনা (Transport Management)",
        description_bn: "বাস তৈরি, আসন বণ্টন ও যাত্রী ম্যানিফেস্ট",
      },
      {
        code: "RAFFLE",
        label_bn: "র‍্যাফল ড্র ও পুরস্কার (Raffle Draw)",
        description_bn: "পুল লকিং ও লটারি বিজয়ী নির্বাচন",
      },
    ],
  },
  {
    key: "system",
    label_bn: "কমিটি, কন্টেন্ট ও সিস্টেম সেটিংস (System Settings)",
    description_bn: "কমিটি, খাবার/খেলাধুলা, ল্যান্ডিং ছবি ও অডিট লগ",
    items: [
      {
        code: "COMMITTEE_MANAGE",
        label_bn: "কমিটি পরিচালনা",
        description_bn: "কমিটি স্তর, সদস্য, ছবি ও বিভাগীয় দায়িত্ব পরিচালনা",
      },
      {
        code: "FOOD_ACTIVITIES_MANAGE",
        label_bn: "খাবার ও কার্যক্রম পরিচালনা",
        description_bn: "খাবারের মেনু, খেলাধুলা, বিশেষ আয়োজন ও সময়সূচি সম্পাদনা",
      },
      {
        code: "COMMUNICATION",
        label_bn: "যোগাযোগ ও নোটিশ",
        description_bn: "ইভেন্ট নোটিশ ও ঘোষণা প্রকাশ",
      },
      {
        code: "NOTIFICATIONS_FINANCE",
        label_bn: "পেমেন্ট ও আর্থিক রিয়েল-টাইম নোটিফিকেশন",
        description_bn: "পেমেন্ট সাবমিশন, অনুমোদন ও হিসাব সংক্রান্ত সতর্কতা পাওয়া",
      },
      {
        code: "NOTIFICATIONS_OPS",
        label_bn: "বুকিং ও অপারেশনস রিয়েল-টাইম নোটিফিকেশন",
        description_bn: "নতুন অনলাইন/পেপারবুক বুকিং ও মেয়াদোত্তীর্ণ টিকিট সতর্কতা পাওয়া",
      },
      {
        code: "AUDIT_LOGS",
        label_bn: "অডিট লগ (Audit Logs)",
        description_bn: "সিস্টেমের সব পরিবর্তন ও অনুমোদনের ইতিহাস দেখা",
      },
      {
        code: "USER_MANAGE",
        label_bn: "ইউজার অ্যাকাউন্ট পরিচালনা (User Manage)",
        description_bn: "নতুন স্টাফ/কমিটি ইউজার তৈরি ও অ্যাকাউন্ট সক্রিয়/নিষ্ক্রিয় করা",
      },
      {
        code: "ROLE_PERMISSION_MANAGE",
        label_bn: "রোল ও পারমিশন নিয়ন্ত্রণ (Role & Permission)",
        description_bn: "প্রতিটি রোলের মডিউল ও অ্যাকশন পারমিশন নির্ধারণ করা",
      },
      {
        code: "SYSTEM_SETTINGS",
        label_bn: "সিস্টেম সেটিংস ও ল্যান্ডিং ছবি",
        description_bn: "বিল্ডিং সেটআপ, হিরো কভার/গ্যালারি ও রিজার্ভেশন সময়",
      },
    ],
  },
];

export const ALL_PERMISSIONS: AdminPermission[] = PERMISSION_TREE.flatMap((g) =>
  g.items.map((item) => item.code)
);

export const ROLE_META: Record<
  UserRole,
  { label_bn: string; description_bn: string }
> = {
  SUPER_ADMIN: {
    label_bn: "সুপার অ্যাডমিন",
    description_bn: "সকল মডিউল, রোল-পারমিশন ও সিস্টেমের পূর্ণ ও অপরিবর্তনীয় নিয়ন্ত্রণ",
  },
  COMMITTEE: {
    label_bn: "কমিটি সদস্য",
    description_bn: "আয়োজক কমিটির নির্ধারিত সার্বিক ব্যবস্থাপনা রোল",
  },
  HISHAB: {
    label_bn: "হিসাব (Hishab)",
    description_bn: "অর্থ, পেমেন্ট যাচাই, ক্যাশ সংগ্রহ, হ্যান্ডওভার, খরচ ও অনুদান পরিচালনা",
  },
  TICKET_ASSISTANT: {
    label_bn: "টিকিট অ্যাসিস্ট্যান্ট",
    description_bn: "পারিবারিক/ব্যক্তিগত নিবন্ধন, সহায়তাকারী নিবন্ধন ও টিকিট অনুসন্ধান",
  },
  VOLUNTEER: {
    label_bn: "স্বেচ্ছাসেবক",
    description_bn: "ইভেন্ট-ডে গেট চেক-ইন ও খাবার কুপন বিতরণ (আর্থিক তথ্য ব্যতীত)",
  },
};

export const CONFIGURABLE_ROLES: Exclude<UserRole, "SUPER_ADMIN">[] = [
  "HISHAB",
  "TICKET_ASSISTANT",
  "COMMITTEE",
  "VOLUNTEER",
];

export const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, AdminPermission[]> = {
  SUPER_ADMIN: [...ALL_PERMISSIONS],
  COMMITTEE: [
    "DASHBOARD",
    "DASHBOARD_OPS",
    "DASHBOARD_FINANCE",
    "FINANCE_DASHBOARD",
    "PAYMENT_VERIFY",
    "PAYMENT_ENTRY",
    "CASH_HANDOVER",
    "FINANCE_EXPENSES",
    "FINANCE_DONATIONS",
    "REPORTS",
    "REGISTRATION",
    "ASSISTED_REGISTRATION",
    "TICKET_SEARCH",
    "TICKET_INVENTORY_VIEW",
    "TICKET_CANCEL",
    "PAPERBOOK_SCAN_SELL",
    "TICKET_PRINT",
    "PAPER_BOOK",
    "CHECKIN",
    "TRANSPORT",
    "RAFFLE",
    "COMMITTEE_MANAGE",
    "FOOD_ACTIVITIES_MANAGE",
    "COMMUNICATION",
    "AUDIT_LOGS",
  ],
  HISHAB: [
    "DASHBOARD",
    "DASHBOARD_FINANCE",
    "FINANCE_DASHBOARD",
    "PAYMENT_VERIFY",
    "PAYMENT_ENTRY",
    "CASH_HANDOVER",
    "FINANCE_EXPENSES",
    "FINANCE_EXPENSE_APPROVE",
    "FINANCE_DONATIONS",
    "REPORTS",
    "TICKET_INVENTORY_VIEW",
    "NOTIFICATIONS_FINANCE",
  ],
  TICKET_ASSISTANT: [
    "DASHBOARD",
    "DASHBOARD_OPS",
    "REGISTRATION",
    "ASSISTED_REGISTRATION",
    "TICKET_SEARCH",
    "TICKET_INVENTORY_VIEW",
    "PAPERBOOK_SCAN_SELL",
  ],
  VOLUNTEER: ["DASHBOARD", "DASHBOARD_OPS", "CHECKIN"],
};

/**
 * Hard RBAC invariant: HISHAB (Accountant) must NEVER hold ticket cancellation,
 * reactivation, inventory modification, or user/role management permissions.
 */
export const HISHAB_FORBIDDEN_PERMISSIONS: AdminPermission[] = [
  "TICKET_CANCEL",
  "TICKET_REACTIVATE",
  "TICKET_INVENTORY_MANAGE",
  "PAPERBOOK_SCAN_SELL",
  "PAPER_BOOK",
  "USER_MANAGE",
  "ROLE_PERMISSION_MANAGE",
];

export const PERMISSION_CANONICAL_ALIASES: Record<string, AdminPermission> = {
  "ticket.view": "TICKET_INVENTORY_VIEW",
  "ticket.book": "ASSISTED_REGISTRATION",
  "ticket.cancel": "TICKET_CANCEL",
  "ticket.reactivate": "TICKET_REACTIVATE",
  "ticket.inventory.manage": "TICKET_INVENTORY_MANAGE",
  "participant.view": "TICKET_SEARCH",
  "participant.register": "ASSISTED_REGISTRATION",
  "participant.update": "REGISTRATION",
  "payment.view": "FINANCE_DASHBOARD",
  "payment.submit": "PAYMENT_ENTRY",
  "payment.verify": "PAYMENT_VERIFY",
  "finance.cash_collection": "PAYMENT_ENTRY",
  "finance.cash_handover": "CASH_HANDOVER",
  "finance.expense.manage": "FINANCE_EXPENSES",
  "finance.expense.approve": "FINANCE_EXPENSE_APPROVE",
  "finance.report.view": "REPORTS",
  "user.manage": "USER_MANAGE",
  "role.manage": "ROLE_PERMISSION_MANAGE",
  "permission.manage": "ROLE_PERMISSION_MANAGE",
  "audit.view": "AUDIT_LOGS",
};

export function normalizePermissionCode(raw: string): AdminPermission | null {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  if ((ALL_PERMISSIONS as string[]).includes(trimmed)) {
    return trimmed as AdminPermission;
  }
  const lower = trimmed.toLowerCase();
  return PERMISSION_CANONICAL_ALIASES[lower] ?? null;
}

export function sanitizePermissionList(
  list: string[],
  roleCode?: UserRole
): AdminPermission[] {
  const normalized = list
    .map((item) => normalizePermissionCode(item))
    .filter((item): item is AdminPermission => Boolean(item));
  const unique = Array.from(new Set(normalized));
  if (roleCode === "HISHAB") {
    const blocked = new Set<AdminPermission>(HISHAB_FORBIDDEN_PERMISSIONS);
    return unique.filter((p) => !blocked.has(p));
  }
  return unique;
}

export function findForbiddenHishabPermissions(list: string[]): AdminPermission[] {
  const blocked = new Set<AdminPermission>(HISHAB_FORBIDDEN_PERMISSIONS);
  return sanitizePermissionList(list).filter((p) => blocked.has(p));
}
