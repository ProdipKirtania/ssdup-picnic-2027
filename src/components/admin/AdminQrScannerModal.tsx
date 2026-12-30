"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  QrCode,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import { formatDhakaDateTimeBn } from "@/lib/bengali";
import type { InventoryScanResult } from "@/types/inventory";

interface AdminQrScannerModalProps {
  open: boolean;
  onClose: () => void;
  titleBn?: string;
  onSelectAvailable?: (scan: InventoryScanResult) => void;
  confirmAvailableLabelBn?: string;
}

export function AdminQrScannerModal({
  open,
  onClose,
  titleBn = "QR স্ক্যান ও লাইভ টিকিট যাচাই (Scan & Sell)",
  onSelectAvailable,
  confirmAvailableLabelBn = "এই টিকিট বিক্রি শুরু করুন (Paperbook)",
}: AdminQrScannerModalProps) {
  const [manualInput, setManualInput] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<InventoryScanResult | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);

  const stopCamera = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setScanResult(null);
      setError(null);
      setManualInput("");
    }
    return () => stopCamera();
  }, [open, stopCamera]);

  const verifyCodeOrToken = useCallback(
    async (raw: string) => {
      const clean = raw.trim();
      if (!clean) return;
      setBusy(true);
      setError(null);
      setScanResult(null);
      try {
        const res = await fetch("/api/v1/admin/tickets/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ input: clean }),
        });
        const data = (await res.json()) as InventoryScanResult;
        setScanResult(data);
        if (!res.ok && !data?.scan_state) {
          setError(data?.message_bn || "টিকিট যাচাই করা যায়নি।");
        }
      } catch {
        setError("নেটওয়ার্ক ত্রুটি হয়েছে। ইন্টারনেট সংযোগ পরীক্ষা করুন।");
      } finally {
        setBusy(false);
      }
    },
    []
  );

  async function startCamera() {
    setError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setError("এই ব্রাউজারে ক্যামেরা সাপোর্ট পাওয়া যায়নি। নিচে টিকিট/QR কোড লিখুন।");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setCameraActive(true);

      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => null);
        }
      }, 60);

      const BarcodeDetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts?: { formats?: string[] }) => {
            detect: (
              src: HTMLVideoElement
            ) => Promise<Array<{ rawValue?: string }>>;
          };
        }
      ).BarcodeDetector;

      if (BarcodeDetectorCtor) {
        const detector = new BarcodeDetectorCtor({ formats: ["qr_code"] });
        timerRef.current = window.setInterval(async () => {
          if (!videoRef.current || videoRef.current.readyState < 2) return;
          try {
            const codes = await detector.detect(videoRef.current);
            const val = codes.find((c) => c.rawValue)?.rawValue;
            if (val) {
              stopCamera();
              setManualInput(val);
              await verifyCodeOrToken(val);
            }
          } catch {
            // frame detect ignored
          }
        }, 450);
      }
    } catch {
      setError("ক্যামেরা অনুমতি পাওয়া যায়নি। ম্যানুয়াল ইনপুট ব্যবহার করুন।");
    }
  }

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="scan-sell-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#286B50]/25 bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2
              id="scan-sell-modal-title"
              className="flex items-center gap-2 text-base font-bold text-[#286B50] sm:text-lg"
            >
              <QrCode className="h-5 w-5" />
              <span>{titleBn}</span>
            </h2>
            <p className="text-xs text-slate-600">
              ফিজিক্যাল টিকিটের পেছনের QR স্টিকার স্ক্যান বা Ticket ID দিয়ে লাইভ কেন্দ্রীয় স্ট্যাটাস যাচাই করুন
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="বন্ধ করুন"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {cameraActive ? (
            <div className="relative overflow-hidden rounded-2xl border-2 border-[#286B50] bg-black">
              <video
                ref={videoRef}
                muted
                playsInline
                className="h-56 w-full object-cover"
              />
              <button
                type="button"
                onClick={stopCamera}
                className="absolute top-2 right-2 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white shadow"
              >
                ক্যামেরা বন্ধ করুন
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={startCamera}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#286B50] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#1E533E]"
            >
              <Camera className="h-4 w-4" />
              <span>ক্যামেরা দিয়ে QR স্টিকার স্ক্যান করুন</span>
            </button>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              verifyCodeOrToken(manualInput);
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="QR URL/Token অথবা ৩-ডিজিট টিকিট নম্বর (যেমন: 015)"
              className="min-h-[44px] flex-1 rounded-xl border border-slate-300 px-3 font-mono text-sm"
            />
            <button
              type="submit"
              disabled={busy || !manualInput.trim()}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 text-sm font-bold text-white disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              <span>যাচাই</span>
            </button>
          </form>

          {error && (
            <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs font-medium text-red-800">
              {error}
            </div>
          )}

          {scanResult && (
            <div
              className={`rounded-2xl border p-4 ${
                scanResult.scan_state === "AVAILABLE"
                  ? "border-emerald-300 bg-emerald-50"
                  : scanResult.scan_state === "PAYMENT_PENDING"
                    ? "border-amber-300 bg-amber-50"
                    : scanResult.scan_state === "BOOKED"
                      ? "border-blue-300 bg-blue-50"
                      : "border-red-300 bg-red-50"
              }`}
            >
              <div className="flex items-start gap-2.5">
                {scanResult.scan_state === "AVAILABLE" ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                ) : scanResult.scan_state === "REVOKED" ||
                  scanResult.scan_state === "INVALID" ? (
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                )}
                <div className="flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {scanResult.ticket_code && (
                      <span className="rounded-md bg-white px-2 py-0.5 font-mono text-xs font-extrabold text-[#1E3A8A] shadow-xs">
                        {scanResult.ticket_code}
                      </span>
                    )}
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-700">
                      {scanResult.scan_state}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-900">
                    {scanResult.message_bn}
                  </p>

                  {scanResult.scan_state !== "AVAILABLE" &&
                    scanResult.found && (
                      <div className="mt-2 space-y-0.5 rounded-xl bg-white/80 p-2.5 text-xs text-slate-700">
                        {scanResult.tracking_code && (
                          <p>
                            বুকিং কোড:{" "}
                            <strong className="font-mono">
                              {scanResult.tracking_code}
                            </strong>
                          </p>
                        )}
                        {scanResult.participant_name && (
                          <p>অংশগ্রহণকারী: {scanResult.participant_name}</p>
                        )}
                        {scanResult.sales_channel && (
                          <p>চ্যানেল: {scanResult.sales_channel}</p>
                        )}
                        {scanResult.reserved_until && (
                          <p>
                            বুকিং মেয়াদ:{" "}
                            {formatDhakaDateTimeBn(scanResult.reserved_until)}
                          </p>
                        )}
                      </div>
                    )}
                </div>
              </div>

              {scanResult.can_sell &&
                scanResult.ticket_code &&
                onSelectAvailable && (
                  <button
                    type="button"
                    onClick={() => onSelectAvailable(scanResult)}
                    className="mt-3 flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#286B50] px-4 text-sm font-bold text-white shadow hover:bg-[#1E533E]"
                  >
                    {confirmAvailableLabelBn}
                  </button>
                )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
