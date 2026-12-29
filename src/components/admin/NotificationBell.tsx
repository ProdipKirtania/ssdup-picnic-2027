"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { useAdminRealtimeSync } from "@/hooks/useAdminRealtimeSync";
import { formatDhakaDateTimeBn, toBengaliDigits } from "@/lib/bengali";
import type { AdminNotificationRecord } from "@/types/inventory";

export function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<AdminNotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/admin/notifications?limit=12", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        notifications: AdminNotificationRecord[];
        unread_count: number;
      };
      setNotifications(json.notifications || []);
      setUnreadCount(json.unread_count || 0);
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useAdminRealtimeSync({
    enabled: true,
    onNotificationChanged: loadNotifications,
    onInventoryChanged: loadNotifications,
  });

  useEffect(() => {
    function onOutsideClick(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    if (open) {
      window.addEventListener("mousedown", onOutsideClick);
      return () => window.removeEventListener("mousedown", onOutsideClick);
    }
  }, [open]);

  async function markReadAndOpen(n: AdminNotificationRecord) {
    setOpen(false);
    if (!n.read_at) {
      await fetch("/api/v1/admin/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [n.id] }),
      }).catch(() => null);
      await loadNotifications();
    }
    router.push(n.target_url || "/admin/inventory");
  }

  async function handleMarkAllRead() {
    await fetch("/api/v1/admin/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    }).catch(() => null);
    await loadNotifications();
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          loadNotifications();
        }}
        aria-label="নোটিফিকেশন"
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span
            data-testid="notification-unread-badge"
            className="absolute -top-1.5 -right-1.5 inline-flex min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white shadow-xs"
          >
            {unreadCount > 99 ? "৯৯+" : toBengaliDigits(unreadCount)}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-16 z-50 rounded-2xl border border-slate-200 bg-white shadow-2xl sm:absolute sm:inset-x-auto sm:top-12 sm:right-0 sm:w-96">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-bold text-[#1E3A8A]">
              রিয়েল-টাইম নোটিফিকেশন
            </p>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#286B50] hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>সব পঠিত</span>
              </button>
            )}
          </div>

          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-slate-500">
                এখনো কোনো নোটিফিকেশন নেই।
              </p>
            ) : (
              notifications.slice(0, 8).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => markReadAndOpen(n)}
                  className={`block w-full px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                    n.read_at ? "bg-white" : "bg-[#FFF8E9]/80"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900">
                      {n.title_bn}
                    </p>
                    {!n.read_at && (
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-red-600" />
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{n.message_bn}</p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {formatDhakaDateTimeBn(n.created_at)}
                  </p>
                </button>
              ))
            )}
          </div>

          <div className="border-t border-slate-100 px-4 py-2.5 text-center">
            <Link
              href="/admin/notifications"
              onClick={() => setOpen(false)}
              className="text-xs font-bold text-[#1E3A8A] hover:underline"
            >
              সব নোটিফিকেশন দেখুন
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
