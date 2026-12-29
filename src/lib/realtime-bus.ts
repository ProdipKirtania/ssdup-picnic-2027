import { EventEmitter } from "events";

export interface AdminRealtimePulseEvent {
  type: "INVENTORY_CHANGED" | "NOTIFICATION_CREATED";
  ts: string;
  ticket_code?: string | null;
  event_type?: string;
  recipient_user_ids?: string[];
}

const globalForRealtime = globalThis as unknown as {
  __ssdupRealtimeEmitter?: EventEmitter;
};

function getEmitter(): EventEmitter {
  if (!globalForRealtime.__ssdupRealtimeEmitter) {
    const ee = new EventEmitter();
    ee.setMaxListeners(100);
    globalForRealtime.__ssdupRealtimeEmitter = ee;
  }
  return globalForRealtime.__ssdupRealtimeEmitter;
}

const PULSE_EVENT = "ssdup:admin:pulse";

export function emitAdminRealtimePulse(pulse: Omit<AdminRealtimePulseEvent, "ts">): void {
  const payload: AdminRealtimePulseEvent = {
    ...pulse,
    ts: new Date().toISOString(),
  };
  getEmitter().emit(PULSE_EVENT, payload);
}

export function subscribeAdminRealtimePulse(
  listener: (pulse: AdminRealtimePulseEvent) => void
): () => void {
  const ee = getEmitter();
  ee.on(PULSE_EVENT, listener);
  return () => {
    ee.off(PULSE_EVENT, listener);
  };
}
