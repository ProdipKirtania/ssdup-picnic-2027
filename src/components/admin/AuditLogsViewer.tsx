"use client";

import { useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import { toBengaliDigits } from "@/lib/bengali";
import { downloadCsvFile } from "@/lib/csv";
import type { AuditLogRecord } from "@/types/admin";

interface AuditLogsViewerProps {
  initialLogs: AuditLogRecord[];
}

function classifyAuditModule(log: AuditLogRecord): string {
  const mod = String((log.details?.module as string) || "").toUpperCase();
  if (mod) return mod;
  if (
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
  ) {
    return "FINANCE";
  }
  if (
    ["users", "role_permissions"].includes(log.entity_type) ||
    log.action.includes("ROLE") ||
    log.action.includes("PERMISSION")
  ) {
    return "RBAC";
  }
  if (
    ["tickets", "ticket_inventory", "ticket_books"].includes(log.entity_type) ||
    log.action.includes("TICKET") ||
    log.action.includes("QR")
  ) {
    return "TICKET";
  }
  if (["registrations", "families", "participants"].includes(log.entity_type)) {
    return "REGISTRATION";
  }
  return "SYSTEM";
}

export function AuditLogsViewer({ initialLogs }: AuditLogsViewerProps) {
  const [moduleFilter, setModuleFilter] = useState("ALL");
  const [query, setQuery] = useState("");

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return initialLogs.filter((log) => {
      const mod = classifyAuditModule(log);
      if (moduleFilter !== "ALL" && mod !== moduleFilter) return false;
      if (!q) return true;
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
  }, [initialLogs, moduleFilter, query]);

  function handleExportCsv() {
    downloadCsvFile(
      `ssdup-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      ["সময়", "মডিউল", "অ্যাকশন", "ব্যবহারকারী", "রোল", "টেবিল/এনটিটি", "এনটিটি আইডি", "বিস্তারিত"],
      filteredLogs.map((l) => [
        l.created_at,
        classifyAuditModule(l),
        l.action,
        l.actor_name || l.actor_type,
        l.actor_type,
        l.entity_type,
        l.entity_id || "—",
        JSON.stringify(l.details || {}),
      ])
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["ALL", "সব মডিউল"],
                ["FINANCE", "অর্থ ও হিসাব"],
                ["REGISTRATION", "নিবন্ধন"],
                ["TICKET", "টিকিট / QR"],
                ["RBAC", "রোল ও পারমিশন"],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setModuleFilter(k)}
                className={`min-h-[38px] rounded-xl border px-3 text-xs font-bold ${
                  moduleFilter === k
                    ? "border-[#1E3A8A] bg-[#1E3A8A] text-white"
                    : "border-slate-300 bg-white text-slate-700"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={filteredLogs.length === 0}
            onClick={handleExportCsv}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#286B50] px-3.5 text-xs font-bold text-white disabled:opacity-50"
          >
            <Download className="h-4 w-4 text-[#F5C65D]" />
            <span>CSV এক্সপোর্ট ({toBengaliDigits(filteredLogs.length)})</span>
          </button>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="অ্যাকশন, ব্যবহারকারী, TrxID বা টেবিলের নাম দিয়ে খুঁজুন..."
            className="min-h-[42px] w-full rounded-xl border border-slate-300 pl-9 pr-3 text-sm"
          />
        </div>
      </div>

      <div className="space-y-2">
        {filteredLogs.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
            কোনো অডিট লগ পাওয়া যায়নি।
          </div>
        ) : (
          filteredLogs.map((log) => (
            <div
              key={log.id}
              className="rounded-2xl border border-slate-200 bg-white p-3.5 text-xs shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                    {classifyAuditModule(log)}
                  </span>
                  <span className="font-mono font-bold text-[#1E3A8A]">
                    {log.action}
                  </span>
                </div>
                <span className="text-slate-500">
                  {new Date(log.created_at).toLocaleString("bn-BD")}
                </span>
              </div>
              <p className="mt-1 text-slate-700">
                <strong>কার্যকরী:</strong> {log.actor_name || log.actor_type} (
                {log.actor_type}) • <strong>মডিউল:</strong> {log.entity_type}
              </p>
              <pre className="mt-1.5 overflow-x-auto rounded-lg bg-slate-50 p-2 font-mono text-[11px] text-slate-700">
                {JSON.stringify(log.details)}
              </pre>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
