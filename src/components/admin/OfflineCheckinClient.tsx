"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bus,
  Camera,
  CheckCircle2,
  CloudOff,
  Coffee,
  Loader2,
  QrCode,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  UserCheck,
  Users,
  Utensils,
  Wifi,
  X,
} from "lucide-react";
import { formatSerialBn, normalizeDigits, toBengaliDigits } from "@/lib/bengali";
import {
  clearSyncedOpsFromIdb,
  createClientOpId,
  loadBootstrapFromIdb,
  loadOpQueueFromIdb,
  type QueuedCheckinOp,
  saveBootstrapToIdb,
  sha256HexClient,
  upsertOpInIdb,
} from "@/lib/checkin-idb";
import { extractQrTokenFromInput } from "@/lib/ticket-url";
import type {
  CheckinBootstrapData,
  CheckInType,
  OfflineSyncOperationResult,
  OperationalCheckinParticipant,
} from "@/types/phase4";

const CHECK_ACTIONS: Array<{
  type: CheckInType;
  label_bn: string;
  group: "attendance" | "food";
}> = [
  { type: "GATE_ARRIVAL", label_bn: "গেট আগমন", group: "attendance" },
  { type: "BUS_GOING", label_bn: "বাস যাওয়া", group: "attendance" },
  { type: "BUS_RETURN", label_bn: "বাস ফেরা", group: "attendance" },
  { type: "FOOD_BREAKFAST", label_bn: "সকালের নাশতা", group: "food" },
  { type: "FOOD_LUNCH", label_bn: "দুপুরের খাবার", group: "food" },
  { type: "FOOD_SNACKS", label_bn: "বিকেলের নাশতা", group: "food" },
];

export function OfflineCheckinClient({
  operatorName,
}: {
  operatorName: string;
}) {
  const [bootstrap, setBootstrap] = useState<CheckinBootstrapData | null>(null);
  const [queue, setQueue] = useState<QueuedCheckinOp[]>([]);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const [qrInput, setQrInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedParticipantId, setSelectedParticipantId] = useState<string>("");
  const [selectedBusId, setSelectedBusId] = useState<string>("");
  const [feedback, setFeedback] = useState<{
    kind: "success" | "warn" | "error";
    text: string;
  } | null>(null);

  // Live Camera QR Scanner
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  const syncPendingOps = useCallback(
    async (explicitQueue?: QueuedCheckinOp[]) => {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      const currentQueue = explicitQueue ?? (await loadOpQueueFromIdb());
      const pending = currentQueue.filter((op) => op.status === "PENDING");
      if (pending.length === 0) return;

      setSyncing(true);
      try {
        const res = await fetch("/api/v1/admin/checkin/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            operations: pending.map((op) => ({
              client_op_id: op.client_op_id,
              participant_id: op.participant_id,
              check_type: op.check_type,
              bus_id: op.bus_id,
              device_timestamp: op.device_timestamp,
            })),
          }),
        });
        if (!res.ok) return;
        const json = (await res.json()) as {
          results: OfflineSyncOperationResult[];
          bootstrap: CheckinBootstrapData;
        };

        const resultMap = new Map(
          json.results.map((r) => [r.client_op_id, r])
        );
        let conflictCount = 0;
        for (const op of pending) {
          const r = resultMap.get(op.client_op_id);
          if (!r) continue;
          const nextStatus =
            r.outcome === "DUPLICATE_CONFLICT"
              ? "CONFLICT"
              : r.outcome === "INVALID_PARTICIPANT"
                ? "ERROR"
                : "SYNCED";
          if (nextStatus === "CONFLICT") conflictCount++;
          await upsertOpInIdb({
            ...op,
            status: nextStatus,
            outcome_message: r.message_bn,
          });
        }

        await saveBootstrapToIdb(json.bootstrap);
        setBootstrap(json.bootstrap);
        const refreshedQueue = await loadOpQueueFromIdb();
        setQueue(refreshedQueue);

        if (conflictCount > 0) {
          setFeedback({
            kind: "warn",
            text: `সিঙ্ক সম্পন্ন: ${toBengaliDigits(conflictCount)}টি ডুপ্লিকেট কনফ্লিক্ট শনাক্ত ও সমাধান করা হয়েছে।`,
          });
        } else {
          setFeedback({
            kind: "success",
            text: `${toBengaliDigits(pending.length)}টি অফলাইন রেকর্ড সফলভাবে সিঙ্ক হয়েছে।`,
          });
        }
      } catch {
        // Stay gracefully in offline queue until network recovers
      } finally {
        setSyncing(false);
      }
    },
    []
  );

  const fetchOnlineBootstrap = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    try {
      const res = await fetch("/api/v1/admin/checkin/bootstrap");
      if (!res.ok) return;
      const fresh = (await res.json()) as CheckinBootstrapData;
      await saveBootstrapToIdb(fresh);
      setBootstrap(fresh);
    } catch {
      // Rely on IndexedDB cache when offline
    }
  }, []);

  // Init SW, IndexedDB, network listeners
  useEffect(() => {
    let active = true;
    setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);

    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => null);
    }

    (async () => {
      const [cachedBoot, cachedQueue] = await Promise.all([
        loadBootstrapFromIdb(),
        loadOpQueueFromIdb(),
      ]);
      if (!active) return;
      if (cachedBoot) setBootstrap(cachedBoot);
      setQueue(cachedQueue);
      setLoading(false);

      if (typeof navigator === "undefined" || navigator.onLine) {
        await syncPendingOps(cachedQueue);
        await fetchOnlineBootstrap();
      }
    })();

    function onOnline() {
      setIsOnline(true);
      syncPendingOps().then(() => fetchOnlineBootstrap());
    }
    function onOffline() {
      setIsOnline(false);
    }

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      active = false;
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [fetchOnlineBootstrap, syncPendingOps]);

  // Camera cleanup
  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  // Lookup QR token (full URL or raw secret) completely offline via SHA-256
  const handleQrLookup = useCallback(
    async (rawValue: string) => {
      const token = extractQrTokenFromInput(rawValue);
      if (!token) {
        setFeedback({ kind: "error", text: "QR কোড বা লিংক খালি।" });
        return;
      }
      const list = bootstrap?.participants ?? [];
      const tokenHash = await sha256HexClient(token);
      const match = list.find((p) => p.qr_token_hash === tokenHash);
      if (!match) {
        setFeedback({
          kind: "error",
          text: "এই QR কোডের সাথে কোনো সক্রিয় টিকিট মেলেনি (বাতিল বা অচেনা QR)।",
        });
        return;
      }
      setSelectedParticipantId(match.participant_id);
      if (match.bus_id) setSelectedBusId(match.bus_id);
      setQrInput("");
      setFeedback({
        kind: "success",
        text: `টিকিট যাচাই সফল: #${formatSerialBn(match.ticket_serial)} — ${match.name}`,
      });
    },
    [bootstrap?.participants]
  );

  async function startCameraScanner() {
    setFeedback(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setFeedback({
        kind: "error",
        text: "এই ব্রাউজারে ক্যামেরা ব্যবহারের সুবিধা পাওয়া যায়নি। নিচে টোকেন/সিরিয়াল লিখে খুঁজুন।",
      });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => null);
        }
      }, 60);

      type BarcodeDetectorCtor = new (opts: { formats: string[] }) => {
        detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
      };
      const BD = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor })
        .BarcodeDetector;
      if (!BD) {
        setFeedback({
          kind: "warn",
          text: "এই ব্রাউজারে অটোমেটিক BarcodeDetector সাপোর্ট নেই; ক্যামেরা প্রিভিউ চালু হয়েছে অথবা ম্যানুয়ালি QR/সিরিয়াল দিন।",
        });
        return;
      }

      const detector = new BD({ formats: ["qr_code"] });
      scanTimerRef.current = window.setInterval(async () => {
        if (!videoRef.current || videoRef.current.readyState < 2) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes.length > 0 && codes[0]?.rawValue) {
            stopCamera();
            await handleQrLookup(codes[0].rawValue);
          }
        } catch {
          // Ignore single frame errors
        }
      }, 450);
    } catch {
      setFeedback({
        kind: "error",
        text: "ক্যামেরা অনুমতি পাওয়া যায়নি (HTTPS আবশ্যক)। ম্যানুয়াল সার্চ ব্যবহার করুন।",
      });
    }
  }

  // Merge server checks + pending/synced local ops so UI stays consistent offline
  const mergedParticipants: OperationalCheckinParticipant[] = useMemo(() => {
    const base = bootstrap?.participants ?? [];
    const pendingMap = new Map<
      string,
      Partial<Record<CheckInType, { operator_name: string; device_timestamp: string; synced_at: string; isPending?: boolean }>>
    >();
    for (const op of queue) {
      if (op.status !== "PENDING" && op.status !== "SYNCED") continue;
      const cur = pendingMap.get(op.participant_id) ?? {};
      cur[op.check_type] = {
        operator_name: `${operatorName}${op.status === "PENDING" ? " (সিঙ্ক বাকি)" : ""}`,
        device_timestamp: op.device_timestamp,
        synced_at: op.device_timestamp,
        isPending: op.status === "PENDING",
      };
      pendingMap.set(op.participant_id, cur);
    }

    return base.map((p) => {
      const localChecks = pendingMap.get(p.participant_id);
      if (!localChecks) return p;
      return {
        ...p,
        checks: {
          ...localChecks,
          ...p.checks,
        },
      };
    });
  }, [bootstrap?.participants, queue, operatorName]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const normDigits = normalizeDigits(q);
    if (!q) return mergedParticipants.slice(0, 12);
    return mergedParticipants
      .filter((p) => {
        const serialEn = String(p.ticket_serial).padStart(3, "0");
        const serialRaw = String(p.ticket_serial);
        return (
          p.name.toLowerCase().includes(q) ||
          p.tracking_code.toLowerCase().includes(q) ||
          p.phone_last4.includes(normDigits) ||
          serialEn === normDigits ||
          serialRaw === normDigits ||
          serialEn.includes(normDigits)
        );
      })
      .slice(0, 25);
  }, [mergedParticipants, searchQuery]);

  const selectedParticipant = useMemo(
    () =>
      mergedParticipants.find(
        (p) => p.participant_id === selectedParticipantId
      ) ?? null,
    [mergedParticipants, selectedParticipantId]
  );

  const familyMembers = useMemo(() => {
    if (!selectedParticipant) return [];
    return mergedParticipants.filter(
      (p) => p.family_id === selectedParticipant.family_id
    );
  }, [mergedParticipants, selectedParticipant]);

  // Live Food Remaining Counters combining server + pending local queue
  const liveFoodCounters = useMemo(() => {
    const total = mergedParticipants.length;
    const amishTotal = mergedParticipants.filter(
      (p) => p.food_preference === "আমিষ"
    ).length;
    const vegTotal = mergedParticipants.filter(
      (p) => p.food_preference === "নিরামিষ"
    ).length;
    const bRed = mergedParticipants.filter((p) => Boolean(p.checks.FOOD_BREAKFAST)).length;
    const laRed = mergedParticipants.filter(
      (p) => p.food_preference === "আমিষ" && Boolean(p.checks.FOOD_LUNCH)
    ).length;
    const lvRed = mergedParticipants.filter(
      (p) => p.food_preference === "নিরামিষ" && Boolean(p.checks.FOOD_LUNCH)
    ).length;
    const sRed = mergedParticipants.filter((p) => Boolean(p.checks.FOOD_SNACKS)).length;

    return {
      breakfast: { total, redeemed: bRed, remaining: Math.max(0, total - bRed) },
      lunch_amish: { total: amishTotal, redeemed: laRed, remaining: Math.max(0, amishTotal - laRed) },
      lunch_veg: { total: vegTotal, redeemed: lvRed, remaining: Math.max(0, vegTotal - lvRed) },
      snacks: { total, redeemed: sRed, remaining: Math.max(0, total - sRed) },
    };
  }, [mergedParticipants]);

  async function recordParticipantCheckin(
    participant: OperationalCheckinParticipant,
    checkType: CheckInType
  ) {
    // Prevent duplicate redemption/attendance immediately (synced OR queued locally)
    if (participant.checks[checkType]) {
      setFeedback({
        kind: "warn",
        text: `ডুপ্লিকেট রোধ: ${participant.name}-এর জন্য "${
          CHECK_ACTIONS.find((a) => a.type === checkType)?.label_bn
        }" ইতিপূর্বে সম্পন্ন হয়েছে (${participant.checks[checkType]?.operator_name})।`,
      });
      return;
    }

    const op: QueuedCheckinOp = {
      client_op_id: createClientOpId(participant.participant_id, checkType),
      participant_id: participant.participant_id,
      check_type: checkType,
      bus_id:
        checkType === "BUS_GOING" || checkType === "BUS_RETURN"
          ? selectedBusId || participant.bus_id || null
          : null,
      device_timestamp: new Date().toISOString(),
      participant_name: participant.name,
      ticket_serial: participant.ticket_serial,
      food_preference: participant.food_preference,
      status: "PENDING",
    };

    await upsertOpInIdb(op);
    const updatedQueue = await loadOpQueueFromIdb();
    setQueue(updatedQueue);

    const actionLabel =
      CHECK_ACTIONS.find((a) => a.type === checkType)?.label_bn ?? checkType;

    if (typeof navigator === "undefined" || navigator.onLine) {
      setFeedback({
        kind: "success",
        text: `${participant.name}: ${actionLabel} সম্পন্ন ও সিঙ্ক হচ্ছে...`,
      });
      await syncPendingOps(updatedQueue);
    } else {
      setFeedback({
        kind: "warn",
        text: `অফলাইন কিউতে যুক্ত: ${participant.name} — ${actionLabel} (ইন্টারনেট পেলে স্বয়ংক্রিয় সিঙ্ক হবে)`,
      });
    }
  }

  async function recordFamilyCheckin(checkType: "GATE_ARRIVAL" | "BUS_GOING" | "BUS_RETURN") {
    if (familyMembers.length === 0) return;
    let added = 0;
    for (const member of familyMembers) {
      if (member.checks[checkType]) continue;
      const op: QueuedCheckinOp = {
        client_op_id: createClientOpId(member.participant_id, checkType),
        participant_id: member.participant_id,
        check_type: checkType,
        bus_id:
          checkType === "BUS_GOING" || checkType === "BUS_RETURN"
            ? selectedBusId || member.bus_id || null
            : null,
        device_timestamp: new Date().toISOString(),
        participant_name: member.name,
        ticket_serial: member.ticket_serial,
        food_preference: member.food_preference,
        status: "PENDING",
      };
      await upsertOpInIdb(op);
      added++;
    }

    if (added === 0) {
      setFeedback({
        kind: "warn",
        text: "এই পরিবারের সকল সদস্যের এই চেক-ইন ইতিপূর্বেই সম্পন্ন হয়েছে।",
      });
      return;
    }

    const updatedQueue = await loadOpQueueFromIdb();
    setQueue(updatedQueue);
    setFeedback({
      kind: isOnline ? "success" : "warn",
      text: `পরিবারের ${toBengaliDigits(added)} জন সদস্যের চেক-ইন রেকর্ড হয়েছে।`,
    });
    if (isOnline) {
      await syncPendingOps(updatedQueue);
    }
  }

  const pendingCount = queue.filter((q) => q.status === "PENDING").length;
  const conflictCount = queue.filter((q) => q.status === "CONFLICT").length;

  return (
    <div className="space-y-4">
      {/* Online / Offline & Sync Status Banner */}
      <div
        data-testid="pwa-sync-banner"
        className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 p-3.5 shadow-sm ${
          isOnline
            ? "border-[#78A98B] bg-[#DFF0E3]/65 text-[#26352D]"
            : "border-amber-400 bg-amber-50 text-amber-950"
        }`}
      >
        <div className="flex items-center gap-2.5">
          {isOnline ? (
            <Wifi className="h-5 w-5 shrink-0 text-[#286B50]" />
          ) : (
            <CloudOff className="h-5 w-5 shrink-0 text-amber-700" />
          )}
          <div>
            <p className="text-sm font-extrabold">
              {isOnline
                ? "অনলাইন মোড (সক্রিয়)"
                : "অফলাইন মোড — IndexedDB-তে সংরক্ষিত হচ্ছে"}
            </p>
            <p className="text-xs opacity-85">
              অপেক্ষমাণ সিঙ্ক:{" "}
              <strong>{toBengaliDigits(pendingCount)}টি</strong>
              {conflictCount > 0
                ? ` • কনফ্লিক্ট: ${toBengaliDigits(conflictCount)}টি`
                : ""}
              {bootstrap?.synced_at
                ? ` • সর্বশেষ রোস্টার: ${new Date(
                    bootstrap.synced_at
                  ).toLocaleTimeString("bn-BD")}`
                : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!isOnline || syncing}
            onClick={() => syncPendingOps().then(() => fetchOnlineBootstrap())}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#286B50] px-4 text-xs font-bold text-white hover:bg-[#1E533E] disabled:opacity-50"
          >
            {syncing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            <span>{pendingCount > 0 ? "এখনই সিঙ্ক করুন" : "রিফ্রেশ"}</span>
          </button>
          {queue.some((q) => q.status === "SYNCED") && (
            <button
              type="button"
              onClick={async () => {
                await clearSyncedOpsFromIdb();
                setQueue(await loadOpQueueFromIdb());
              }}
              className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
            >
              হিস্ট্রি পরিষ্কার
            </button>
          )}
        </div>
      </div>

      {/* Live Food Token Remaining Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#F5C65D] bg-[#FFF8E9] p-3">
          <p className="flex items-center gap-1 text-xs font-bold text-[#286B50]">
            <Sun className="h-3.5 w-3.5 text-[#D99B16]" />
            সকালের নাশতা
          </p>
          <p className="mt-1 text-lg font-extrabold text-[#26352D]">
            বাকি: {toBengaliDigits(liveFoodCounters.breakfast.remaining)}
          </p>
          <p className="text-[11px] text-slate-600">
            বিতরণ: {toBengaliDigits(liveFoodCounters.breakfast.redeemed)} /{" "}
            {toBengaliDigits(liveFoodCounters.breakfast.total)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#78A98B]/50 bg-white p-3">
          <p className="flex items-center gap-1 text-xs font-bold text-[#286B50]">
            <Utensils className="h-3.5 w-3.5" />
            দুপুরের খাবার (আমিষ)
          </p>
          <p className="mt-1 text-lg font-extrabold text-[#26352D]">
            বাকি: {toBengaliDigits(liveFoodCounters.lunch_amish.remaining)}
          </p>
          <p className="text-[11px] text-slate-600">
            বিতরণ: {toBengaliDigits(liveFoodCounters.lunch_amish.redeemed)} /{" "}
            {toBengaliDigits(liveFoodCounters.lunch_amish.total)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#78A98B]/50 bg-white p-3">
          <p className="flex items-center gap-1 text-xs font-bold text-[#286B50]">
            <Sparkles className="h-3.5 w-3.5" />
            দুপুরের খাবার (নিরামিষ)
          </p>
          <p className="mt-1 text-lg font-extrabold text-[#26352D]">
            বাকি: {toBengaliDigits(liveFoodCounters.lunch_veg.remaining)}
          </p>
          <p className="text-[11px] text-slate-600">
            বিতরণ: {toBengaliDigits(liveFoodCounters.lunch_veg.redeemed)} /{" "}
            {toBengaliDigits(liveFoodCounters.lunch_veg.total)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#78A98B]/50 bg-white p-3">
          <p className="flex items-center gap-1 text-xs font-bold text-[#286B50]">
            <Coffee className="h-3.5 w-3.5" />
            বিকেলের নাশতা
          </p>
          <p className="mt-1 text-lg font-extrabold text-[#26352D]">
            বাকি: {toBengaliDigits(liveFoodCounters.snacks.remaining)}
          </p>
          <p className="text-[11px] text-slate-600">
            বিতরণ: {toBengaliDigits(liveFoodCounters.snacks.redeemed)} /{" "}
            {toBengaliDigits(liveFoodCounters.snacks.total)}
          </p>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm font-bold ${
            feedback.kind === "success"
              ? "border-emerald-300 bg-emerald-50 text-emerald-900"
              : feedback.kind === "warn"
                ? "border-amber-300 bg-amber-50 text-amber-950"
                : "border-rose-300 bg-rose-50 text-rose-900"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            aria-label="বার্তা বন্ধ করুন"
            onClick={() => setFeedback(null)}
            className="min-h-[36px] min-w-[36px] rounded-lg p-1"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* QR Scanner & Offline Lookup Box */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          {/* QR Input + Camera */}
          <div className="rounded-2xl border border-[#78A98B]/50 bg-white p-4 shadow-sm">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#286B50]">
              <QrCode className="h-4 w-4" />
              <span>QR স্ক্যান (অফলাইন ও অনলাইন যাচাই)</span>
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleQrLookup(qrInput);
              }}
              className="mt-2.5 flex gap-2"
            >
              <input
                type="text"
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                placeholder="QR URL বা টোকেন স্ক্যান করুন..."
                className="min-h-[44px] flex-1 rounded-xl border border-slate-300 px-3 font-mono text-base"
              />
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-[#286B50] px-4 text-xs font-bold text-white"
              >
                খুঁজুন
              </button>
            </form>

            <div className="mt-2.5">
              {!cameraActive ? (
                <button
                  type="button"
                  onClick={startCameraScanner}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#286B50]/35 bg-[#DFF0E3]/60 px-4 text-xs font-bold text-[#286B50] hover:bg-[#DFF0E3]"
                >
                  <Camera className="h-4 w-4" />
                  <span>ক্যামেরা দিয়ে QR স্ক্যান করুন</span>
                </button>
              ) : (
                <div className="space-y-2">
                  <video
                    ref={videoRef}
                    muted
                    playsInline
                    className="h-48 w-full rounded-xl bg-black object-cover"
                  />
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="min-h-[44px] w-full rounded-xl bg-rose-600 text-xs font-bold text-white"
                  >
                    ক্যামেরা বন্ধ করুন
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Search by Serial (Paper Book 501-1000 / Digital), Name, Phone Last 4 */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <label
              htmlFor="checkin-roster-search"
              className="mb-2 block text-sm font-bold text-[#286B50]"
            >
              সিরিয়াল (পেপার বুক ৫০১–১০০০), নাম বা ফোনের শেষ ৪ ডিজিট
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
              <input
                id="checkin-roster-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="যেমন: ৫০১, রহিম, ৩৩৪৪..."
                className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-base"
              />
            </div>

            {loading && mergedParticipants.length === 0 ? (
              <div className="flex items-center justify-center py-6 text-xs text-slate-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                রোস্টার লোড হচ্ছে...
              </div>
            ) : (
              <div className="mt-3 max-h-80 space-y-1.5 overflow-y-auto pr-1">
                {searchResults.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">
                    কোনো অংশগ্রহণকারী পাওয়া যায়নি।
                  </p>
                ) : (
                  searchResults.map((p) => {
                    const active = p.participant_id === selectedParticipantId;
                    return (
                      <button
                        key={p.participant_id}
                        type="button"
                        onClick={() => {
                          setSelectedParticipantId(p.participant_id);
                          if (p.bus_id) setSelectedBusId(p.bus_id);
                        }}
                        className={`flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                          active
                            ? "border-[#286B50] bg-[#DFF0E3]"
                            : "border-slate-200 bg-[#FFF8E9]/60 hover:bg-[#FFF8E9]"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#26352D]">
                            #{formatSerialBn(p.ticket_serial)} — {p.name}
                          </p>
                          <p className="text-[11px] text-slate-600">
                            {p.food_preference} • ফোন: ****{p.phone_last4}
                            {p.bus_number ? ` • ${p.bus_number}` : ""}
                          </p>
                        </div>
                        {p.is_paper_book && (
                          <span className="shrink-0 rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            পেপার বুক
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>

        {/* Selected Participant Action Card */}
        <div className="lg:col-span-7">
          {selectedParticipant ? (
            <div className="space-y-4 rounded-2xl border-2 border-[#286B50]/40 bg-white p-4 shadow-sm sm:p-5">
              {/* Operational Non-Financial Header */}
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-[#286B50] px-2.5 py-1 font-mono text-sm font-bold text-[#F5C65D]">
                      #{formatSerialBn(selectedParticipant.ticket_serial)}
                    </span>
                    <span className="rounded-lg bg-[#DFF0E3] px-2.5 py-1 text-xs font-bold text-[#286B50]">
                      {selectedParticipant.food_preference}
                    </span>
                    {selectedParticipant.bus_number && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-[#1E3A8A]">
                        <Bus className="h-3.5 w-3.5" />
                        {selectedParticipant.bus_number}
                      </span>
                    )}
                  </div>
                  <h2 className="mt-2 text-xl font-extrabold text-[#26352D]">
                    {selectedParticipant.name}
                  </h2>
                  <p className="text-xs text-slate-600">
                    {selectedParticipant.age_category_label_bn} • বিল্ডিং:{" "}
                    {selectedParticipant.building_name_bn} • ট্র্যাকিং:{" "}
                    <span className="font-mono font-bold">
                      {selectedParticipant.tracking_code}
                    </span>
                  </p>
                </div>
              </div>

              {selectedParticipant.needs_special_assistance && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-950">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                  <span>
                    বিশেষ সহায়তা প্রয়োজন:{" "}
                    {selectedParticipant.special_needs || "হুইলচেয়ার / অগ্রাধিকার"}
                  </span>
                </div>
              )}

              {/* Bus Selector for Bus Attendance */}
              {(bootstrap?.buses ?? []).length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    htmlFor="checkin-bus-select"
                    className="text-xs font-bold text-[#286B50]"
                  >
                    উপস্থিতির বাস:
                  </label>
                  <select
                    id="checkin-bus-select"
                    value={selectedBusId}
                    onChange={(e) => setSelectedBusId(e.target.value)}
                    className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-base"
                  >
                    <option value="">স্বয়ংক্রিয় / বরাদ্দকৃত বাস</option>
                    {(bootstrap?.buses ?? []).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bus_number} {b.bus_name_bn ? `— ${b.bus_name_bn}` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* 6 Individual Check-in / Food Redemption Buttons */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {CHECK_ACTIONS.map(({ type, label_bn }) => {
                  const done = selectedParticipant.checks[type];
                  const dynamicLabel =
                    type === "FOOD_LUNCH"
                      ? `${label_bn} (${selectedParticipant.food_preference})`
                      : label_bn;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() =>
                        recordParticipantCheckin(selectedParticipant, type)
                      }
                      className={`flex min-h-[54px] items-center justify-between gap-2 rounded-xl border-2 px-3.5 py-2 text-left transition ${
                        done
                          ? "border-emerald-500 bg-emerald-50 text-emerald-950"
                          : "border-[#286B50]/30 bg-[#FFF8E9] text-[#26352D] hover:border-[#286B50] hover:bg-[#DFF0E3]/60"
                      }`}
                    >
                      <div>
                        <p className="text-sm font-bold">{dynamicLabel}</p>
                        {done ? (
                          <p className="text-[11px] font-semibold text-emerald-800">
                            সম্পন্ন • {done.operator_name}
                          </p>
                        ) : (
                          <p className="text-[11px] text-slate-600">
                            ট্যাপ করে নিশ্চিত করুন
                          </p>
                        )}
                      </div>
                      {done ? (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                      ) : (
                        <UserCheck className="h-5 w-5 shrink-0 text-[#286B50]" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Family-wise Quick Check-in */}
              {familyMembers.length > 1 && (
                <div className="space-y-2.5 rounded-2xl border border-[#78A98B]/40 bg-[#FFF8E9] p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-[#286B50]">
                    <Users className="h-4 w-4" />
                    একই পরিবারের সদস্যবৃন্দ ({toBengaliDigits(familyMembers.length)}{" "}
                    জন) — দ্রুত পারিবারিক চেক-ইন
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => recordFamilyCheckin("GATE_ARRIVAL")}
                      className="min-h-[44px] rounded-xl bg-[#286B50] px-3 text-xs font-bold text-white"
                    >
                      পুরো পরিবার: গেট আগমন
                    </button>
                    <button
                      type="button"
                      onClick={() => recordFamilyCheckin("BUS_GOING")}
                      className="min-h-[44px] rounded-xl border border-[#286B50] bg-white px-3 text-xs font-bold text-[#286B50]"
                    >
                      পুরো পরিবার: বাস যাওয়া
                    </button>
                    <button
                      type="button"
                      onClick={() => recordFamilyCheckin("BUS_RETURN")}
                      className="min-h-[44px] rounded-xl border border-[#286B50] bg-white px-3 text-xs font-bold text-[#286B50]"
                    >
                      পুরো পরিবার: বাস ফেরা
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {familyMembers.map((fm) => (
                      <button
                        key={fm.participant_id}
                        type="button"
                        onClick={() => setSelectedParticipantId(fm.participant_id)}
                        className={`min-h-[40px] rounded-lg px-2.5 text-xs font-bold ${
                          fm.participant_id === selectedParticipantId
                            ? "bg-[#286B50] text-white"
                            : "bg-white text-[#26352D] ring-1 ring-slate-300"
                        }`}
                      >
                        #{formatSerialBn(fm.ticket_serial)} {fm.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#78A98B] bg-white p-8 text-center">
              <QrCode className="h-10 w-10 text-[#286B50]/60" />
              <p className="mt-3 text-base font-bold text-[#286B50]">
                চেক-ইন বা খাবার টোকেন প্রদানের জন্য অংশগ্রহণকারী নির্বাচন করুন
              </p>
              <p className="mt-1 text-xs text-slate-600">
                বাম দিক থেকে QR কোড স্ক্যান করুন অথবা সিরিয়াল / নাম / ফোনের শেষ ৪ ডিজিট দিয়ে খুঁজুন।
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Sync Queue & Recent Redemption History */}
      {queue.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="text-sm font-bold text-[#286B50]">
            স্থানীয় সিঙ্ক কিউ ও অপারেশন ইতিহাস ({toBengaliDigits(queue.length)})
          </h3>
          <div className="mt-2.5 max-h-48 space-y-1.5 overflow-y-auto text-xs">
            {queue.map((op) => (
              <div
                key={op.client_op_id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-[#FFF8E9]/60 px-3 py-2"
              >
                <div>
                  <strong>
                    #{formatSerialBn(op.ticket_serial)} {op.participant_name}
                  </strong>{" "}
                  — {CHECK_ACTIONS.find((a) => a.type === op.check_type)?.label_bn}
                  {op.outcome_message ? ` • ${op.outcome_message}` : ""}
                </div>
                <span
                  className={`rounded-md px-2 py-0.5 font-bold ${
                    op.status === "SYNCED"
                      ? "bg-emerald-100 text-emerald-800"
                      : op.status === "PENDING"
                        ? "bg-amber-100 text-amber-900"
                        : "bg-rose-100 text-rose-800"
                  }`}
                >
                  {op.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
