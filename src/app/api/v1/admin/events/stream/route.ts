import { NextRequest } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { subscribeAdminRealtimePulse } from "@/lib/realtime-bus";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess();
  if (errorResponse) return errorResponse;

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          // Stream closed
        }
      };

      send("connected", { ok: true, ts: new Date().toISOString() });

      const unsub = subscribeAdminRealtimePulse((pulse) => {
        if (
          pulse.type === "NOTIFICATION_CREATED" &&
          Array.isArray(pulse.recipient_user_ids) &&
          !pulse.recipient_user_ids.includes(user.id)
        ) {
          return;
        }
        send(pulse.type, pulse);
      });

      const heartbeat = setInterval(() => {
        send("ping", { ts: new Date().toISOString() });
      }, 25_000);

      cleanup = () => {
        clearInterval(heartbeat);
        unsub();
      };

      req.signal.addEventListener("abort", () => {
        cleanup?.();
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
