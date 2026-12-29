import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { listAuditLogs } from "@/lib/services/admin-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { errorResponse } = await requireAdminApiAccess({
    anyPermission: ["AUDIT_LOGS"],
  });
  if (errorResponse) return errorResponse;

  const sp = req.nextUrl.searchParams;
  const rawLimit = Number.parseInt(sp.get("limit") || "150", 10);
  const limit = Number.isFinite(rawLimit)
    ? Math.max(20, Math.min(500, rawLimit))
    : 150;
  const moduleFilter = (sp.get("module") || "ALL").trim().toUpperCase();
  const q = (sp.get("q") || "").trim().toLowerCase();

  let logs = await listAuditLogs(limit);

  if (moduleFilter && moduleFilter !== "ALL") {
    logs = logs.filter((log) => {
      const mod = String((log.details?.module as string) || "").toUpperCase();
      if (moduleFilter === "FINANCE") {
        return (
          mod === "FINANCE" ||
          [
            "payments",
            "cash_ledger",
            "cash_handovers",
            "donations",
            "sponsorships",
            "sponsorship_payments",
            "expense_categories",
            "expenses",
            "other_incomes",
            "financial_settings",
          ].includes(log.entity_type)
        );
      }
      if (moduleFilter === "RBAC") {
        return (
          mod === "RBAC" ||
          ["users", "role_permissions"].includes(log.entity_type) ||
          log.action.includes("ROLE") ||
          log.action.includes("PERMISSION")
        );
      }
      if (moduleFilter === "TICKET") {
        return (
          mod === "TICKET" ||
          ["tickets", "ticket_inventory", "ticket_books"].includes(log.entity_type) ||
          log.action.includes("TICKET") ||
          log.action.includes("QR")
        );
      }
      if (moduleFilter === "REGISTRATION") {
        return (
          mod === "REGISTRATION" ||
          ["registrations", "families", "participants"].includes(log.entity_type)
        );
      }
      return mod === moduleFilter;
    });
  }

  if (q) {
    logs = logs.filter((log) => {
      const hay = [
        log.action,
        log.actor_name || "",
        log.actor_type,
        log.entity_type,
        log.entity_id || "",
        JSON.stringify(log.details || {}),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }

  return NextResponse.json({ logs }, { status: 200 });
}
