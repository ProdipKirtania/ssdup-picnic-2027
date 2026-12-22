import type {
  CheckinBootstrapData,
  CheckInType,
  OfflineSyncOperationInput,
} from "@/types/phase4";

const DB_NAME = "ssdup_checkin_pwa_v1";
const DB_VERSION = 1;
const STORE_META = "meta";
const STORE_QUEUE = "queue";

export interface QueuedCheckinOp extends OfflineSyncOperationInput {
  participant_name: string;
  ticket_serial: number;
  food_preference: string;
  status: "PENDING" | "SYNCED" | "CONFLICT" | "ERROR";
  outcome_message?: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: "client_op_id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveBootstrapToIdb(
  data: CheckinBootstrapData
): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_META, "readwrite");
      tx.objectStore(STORE_META).put({ key: "bootstrap", data });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful fallback if private browsing blocks IndexedDB
  }
}

export async function loadBootstrapFromIdb(): Promise<CheckinBootstrapData | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_META, "readonly");
      const req = tx.objectStore(STORE_META).get("bootstrap");
      req.onsuccess = () =>
        resolve((req.result?.data as CheckinBootstrapData) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function loadOpQueueFromIdb(): Promise<QueuedCheckinOp[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, "readonly");
      const req = tx.objectStore(STORE_QUEUE).getAll();
      req.onsuccess = () =>
        resolve(((req.result || []) as QueuedCheckinOp[]).sort((a, b) =>
          b.device_timestamp.localeCompare(a.device_timestamp)
        ));
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function upsertOpInIdb(op: QueuedCheckinOp): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, "readwrite");
      tx.objectStore(STORE_QUEUE).put(op);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-blocking
  }
}

export async function clearSyncedOpsFromIdb(): Promise<void> {
  try {
    const ops = await loadOpQueueFromIdb();
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, "readwrite");
      const store = tx.objectStore(STORE_QUEUE);
      for (const op of ops) {
        if (op.status === "SYNCED") {
          store.delete(op.client_op_id);
        }
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-blocking
  }
}

/**
 * Browser-native SHA-256 hex digest using WebCrypto for completely offline QR verification.
 */
export async function sha256HexClient(raw: string): Promise<string> {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    return "";
  }
  const bytes = new TextEncoder().encode(raw);
  const hashBuf = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function createClientOpId(
  participantId: string,
  checkType: CheckInType
): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `op-${Date.now()}-${participantId.slice(0, 8)}-${checkType}-${rand}`;
}
