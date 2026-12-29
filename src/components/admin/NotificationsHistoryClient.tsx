"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { useAdminRealtimeSync } from "@/hooks/useAdminRealtimeSync";
import { formatDhakaDateTimeBn, toBengaliDigits } from "@/lib/bengali";
import type { AdminNotificationRecord } from "@/types/inventory";

export function NotificationsHistoryClient({
  initial,
}: {
  initial: { notifications: AdminNotificationRecord[]; unread_count: number };
}) {
  const router = useRouter();
  const [items, setItems] = useState<AdminNotificationRecord[]>(
    initial.notifications
  );
  const [unreadCount, setUnreadCount] = useState<number>(initial.unread_count);

  const reload = useCallback(async () => {
    const res = await fetch("/api/v1/admin/notifications?limit=100", {
      cache: "no-store",
    });
    if (!res.ok) return;
    const json = (await res.json()) as {
      notifications: AdminNotificationRecord[];
      unread_count: number;
    };
    setItems(json.notifications || []);
    setUnreadCount(json.unread_count || 0);
  }, []);

  useAdminRealtimeSync({
    enabled: true,
    onNotificationChanged: reload,
  });

  async function markAll() {
    await fetch("/api/v1/admin/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    });
    await reload();
  }

  async function openNotification(n: AdminNotificationRecord) {
    if (!n.read_at) {
      await fetch("/api/v1/admin/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [n.id] }),
      });
    }
    router.push(n.target_url || "/admin/inventory");
  }

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#1E3A8A]">
          <Bell className="h-4 w-4" />
          <span>অপঠিত: {toBengaliDigits(unreadCount)} টি</span>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAll}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#286B50] px-3.5 text-xs font-bold text-white"
          >
            <CheckCheck className="h-4 w-4" />
            <span>সবগুলো পঠিত করুন</span>
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-500">
          এখনো কোনো নোটিফিকেশন তৈরি হয়নি।
        </p>
      ) : (
        <div className="divide-y divide-slate-100">
          {items.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => openNotification(n)}
              className={`block w-full rounded-xl px-3 py-3 text-left transition-colors hover:bg-slate-50 ${
                n.read_at ? "bg-white" : "bg-[#FFF8E9]/85"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-slate-900">{n.title_bn}</p>
                {!n.read_at && (
                  <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                    নতুন
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-600">{n.message_bn}</p>
              <p className="mt-1 text-[11px] text-slate-400">
                {formatDhakaDateTimeBn(n.created_at)}
                {n.related_ticket_code ? ` • ${n.related_ticket_code}` : ""}
              </p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
