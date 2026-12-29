"use client";

import { useEffect, useId, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

interface UseAdminRealtimeSyncOptions {
  enabled?: boolean;
  onInventoryChanged?: () => void;
  onNotificationChanged?: () => void;
}

/**
 * Dual-mode Realtime pulse subscriber:
 * - Connects to authenticated SSE stream (/api/v1/admin/events/stream) for instant Mock/Node updates
 * - Optionally subscribes to Supabase Realtime postgres_changes with a per-mount unique channel ID
 * - Automatically triggers authoritative HTTP re-fetch on network reconnect or tab focus
 */
export function useAdminRealtimeSync({
  enabled = true,
  onInventoryChanged,
  onNotificationChanged,
}: UseAdminRealtimeSyncOptions) {
  const [liveConnected, setLiveConnected] = useState(false);
  const instanceId = useId();
  const invCbRef = useRef(onInventoryChanged);
  const notifCbRef = useRef(onNotificationChanged);

  useEffect(() => {
    invCbRef.current = onInventoryChanged;
  }, [onInventoryChanged]);

  useEffect(() => {
    notifCbRef.current = onNotificationChanged;
  }, [onNotificationChanged]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    let closed = false;
    let debounceTimer: number | null = null;
    let sawError = false;

    const triggerRefresh = (kind: "inv" | "notif" | "both") => {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        if (closed) return;
        if (kind === "inv" || kind === "both") {
          invCbRef.current?.();
        }
        if (kind === "notif" || kind === "both") {
          notifCbRef.current?.();
        }
      }, 220);
    };

    // 1. SSE stream for local mock / same-origin Node pulse
    let es: EventSource | null = null;
    try {
      if (typeof EventSource !== "undefined") {
        es = new EventSource("/api/v1/admin/events/stream");
        es.addEventListener("connected", () => {
          setLiveConnected(true);
          if (sawError) {
            sawError = false;
            triggerRefresh("both");
          }
        });
        es.addEventListener("INVENTORY_CHANGED", () => {
          triggerRefresh("inv");
        });
        es.addEventListener("NOTIFICATION_CREATED", () => {
          triggerRefresh("notif");
        });
        es.onerror = () => {
          sawError = true;
          setLiveConnected(false);
        };
      }
    } catch {
      // Non-fatal fallback if SSE unsupported
    }

    // 2. Supabase Realtime pulse (per-mount unique channel name prevents duplicate subscribe() errors)
    const sb = getSupabaseBrowserClient();
    let channel: ReturnType<NonNullable<typeof sb>["channel"]> | null = null;
    if (sb) {
      try {
        const cleanSuffix = `${instanceId.replace(/[^a-zA-Z0-9_-]/g, "")}-${Math.random()
          .toString(36)
          .slice(2, 8)}`;
        channel = sb
          .channel(`ssdup-admin-live-${cleanSuffix}`)
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "ticket_inventory" },
            () => triggerRefresh("inv")
          )
          .on(
            "postgres_changes",
            { event: "INSERT", schema: "public", table: "admin_notifications" },
            () => triggerRefresh("notif")
          )
          .subscribe((status) => {
            if (status === "SUBSCRIBED") {
              setLiveConnected(true);
            }
          });
      } catch {
        // Non-fatal fallback if browser blocks WebSocket / Realtime
      }
    }

    // 3. Reconnect recovery on browser online or visibility restore
    const handleReconnect = () => {
      if (document.visibilityState === "hidden") return;
      triggerRefresh("both");
    };
    window.addEventListener("online", handleReconnect);
    document.addEventListener("visibilitychange", handleReconnect);

    return () => {
      closed = true;
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      try {
        es?.close();
      } catch {
        // ignore
      }
      if (channel && sb) {
        try {
          sb.removeChannel(channel);
        } catch {
          // ignore
        }
      }
      window.removeEventListener("online", handleReconnect);
      document.removeEventListener("visibilitychange", handleReconnect);
    };
  }, [enabled, instanceId]);

  return { liveConnected };
}
