import type { SupabaseClient } from "@supabase/supabase-js";
import {
  listMockAdminNotifications,
  markMockAdminNotificationsRead,
} from "@/lib/mock/store";
import { getActiveEventIdFromSupabase } from "@/lib/services/supabase-helpers";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { AdminSessionUser } from "@/types/admin";
import type {
  AdminNotificationEventType,
  AdminNotificationRecord,
} from "@/types/inventory";

export async function listAdminNotifications(
  user: AdminSessionUser,
  limit = 40
): Promise<{ notifications: AdminNotificationRecord[]; unread_count: number }> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return listMockAdminNotifications(user, limit);
  }

  const eventId = await getActiveEventIdFromSupabase(supabase);
  if (user.id.startsWith("env-")) {
    return { notifications: [], unread_count: 0 };
  }

  const [{ data, error }, { count }] = await Promise.all([
    supabase
      .from("admin_notifications")
      .select("*")
      .eq("event_id", eventId)
      .eq("recipient_user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(limit),
    supabase
      .from("admin_notifications")
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId)
      .eq("recipient_user_id", user.id)
      .is("read_at", null),
  ]);

  if (error) {
    return { notifications: [], unread_count: 0 };
  }

  return {
    notifications: (data || []) as AdminNotificationRecord[],
    unread_count: Number(count ?? 0),
  };
}

export async function markAdminNotificationsRead(
  user: AdminSessionUser,
  ids: string[] | "ALL"
): Promise<{ updated_count: number; unread_count: number }> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return markMockAdminNotificationsRead(user, ids);
  }

  if (user.id.startsWith("env-")) {
    return { updated_count: 0, unread_count: 0 };
  }

  const eventId = await getActiveEventIdFromSupabase(supabase);
  const now = new Date().toISOString();

  let q = supabase
    .from("admin_notifications")
    .update({ read_at: now })
    .eq("event_id", eventId)
    .eq("recipient_user_id", user.id)
    .is("read_at", null);

  if (ids !== "ALL") {
    q = q.in("id", ids);
  }

  const { data } = await q.select("id");
  const { count } = await supabase
    .from("admin_notifications")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId)
    .eq("recipient_user_id", user.id)
    .is("read_at", null);

  return {
    updated_count: (data || []).length,
    unread_count: Number(count ?? 0),
  };
}

export async function dispatchSupabaseNotification(
  supabase: SupabaseClient,
  eventId: string,
  input: {
    event_type: AdminNotificationEventType;
    title_bn: string;
    message_bn: string;
    related_ticket_code?: string | null;
    related_registration_id?: string | null;
    related_payment_id?: string | null;
    target_url: string;
    event_key: string;
    audience: "FINANCE" | "OPS" | "BOTH";
  }
): Promise<void> {
  try {
    await supabase.rpc("dispatch_admin_notification", {
      p_event_id: eventId,
      p_event_type: input.event_type,
      p_title_bn: input.title_bn,
      p_message_bn: input.message_bn,
      p_related_ticket_code: input.related_ticket_code ?? null,
      p_related_registration_id: input.related_registration_id ?? null,
      p_related_payment_id: input.related_payment_id ?? null,
      p_target_url: input.target_url,
      p_event_key: input.event_key,
      p_audience: input.audience,
    });
  } catch {
    // Graceful no-op if migration 027 is not yet applied
  }
}
