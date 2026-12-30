"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import jsQR from "jsqr";
import {
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  ImageUp,
  Loader2,
  Printer,
  QrCode,
  Search,
  ShieldAlert,
  Ticket,
  X,
} from "lucide-react";
import { DigitalTicketCard } from "@/components/DigitalTicketCard";
import { PersonalizedGreetingCard } from "@/components/PersonalizedGreetingCard";
import {
  formatBdt,
  isValidBdPhone,
  isValidTicketNumber,
  normalizeBdPhone,
  normalizeTicketNumber,
} from "@/lib/bengali";
import { downloadDigitalTicketPdf } from "@/lib/ticket-pdf";
import { buildTicketPublicPath, getPaymentBadgeMeta } from "@/lib/ticket-url";
import type { PaymentMethodMasterRecord } from "@/types/picnic";
import type { PublicTicketSearchResult } from "@/types/ticket";

interface MyTicketLookupProps {
  initialTicketId?: string;
  logoSrc: string;
  eventTitle: string;
  organizerName: string;
  eventDate: string;
  venue: string;
  helplinePhone: string;
}

const GENERIC_ERROR_BN =
  "দুঃখিত! প্রদত্ত তথ্য দিয়ে কোনো টিকিট খুঁজে পাওয়া যায়নি। Ticket ID এবং নিবন্ধিত মোবাইল নম্বর পুনরায় যাচাই করুন।";

const STATUS_BADGE_META: Record<
  PublicTicketSearchResult["display_state"],
  { label: string; cls: string }
> = {
  AVAILABLE: {
    label: "উপলব্ধ (AVAILABLE)",
    cls: "border-emerald-400 bg-emerald-100 text-emerald-900",
  },
  BOOKED: {
    label: "বুক করা হয়েছে (BOOKED)",
    cls: "border-blue-300 bg-blue-100 text-blue-900",
  },
  ASSIGNED: {
    label: "বিক্রিত / নিশ্চিতকৃত (SOLD)",
    cls: "border-red-300 bg-red-100 text-red-900",
  },
  CHECKED_IN: {
    label: "চেক-ইন সম্পন্ন (Already Checked-in)",
    cls: "border-teal-300 bg-teal-100 text-teal-900",
  },
  PAYMENT_PENDING: {
    label: "পেমেন্ট অপেক্ষমাণ (PAYMENT PENDING)",
    cls: "border-amber-300 bg-amber-100 text-amber-950",
  },
  ASSIGNMENT_PENDING: {
    label: "টিকিট বরাদ্দ অপেক্ষমাণ (Ticket Assignment Pending)",
    cls: "border-amber-300 bg-amber-100 text-amber-950",
  },
  CANCELLED: {
    label: "বাতিলকৃত (CANCELLED)",
    cls: "border-slate-300 bg-slate-200 text-slate-800",
  },
  EXPIRED: {
    label: "মেয়াদোত্তীর্ণ (EXPIRED)",
    cls: "border-slate-300 bg-slate-200 text-slate-800",
  },
  INVALID: {
    label: "অবৈধ টিকিট (Invalid Ticket)",
    cls: "border-red-300 bg-red-100 text-red-900",
  },
};

export function MyTicketLookup({
  initialTicketId = "",
  logoSrc,
  eventTitle,
  organizerName,
  eventDate,
  venue,
  helplinePhone,
}: MyTicketLookupProps) {
  const [ticketId, setTicketId] = useState(initialTicketId);
  const [mobile, setMobile] = useState("");
  const [loading, setLoading] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<"SEARCH" | "QR" | null>(null);
  const [result, setResult] = useState<PublicTicketSearchResult | null>(null);

  // Camera QR Scanner state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<string | null>(null);
  const [manualQrInput, setManualQrInput] = useState("");
  const [activeMfsMethods, setActiveMfsMethods] = useState<
    PaymentMethodMasterRecord[]
  >([]);
  const [payMethodCode, setPayMethodCode] = useState<"BKASH" | "NAGAD">("BKASH");
  const [paySenderPhone, setPaySenderPhone] = useState("");
  const [payTrxId, setPayTrxId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [paySuccessMsg, setPaySuccessMsg] = useState<string | null>(null);
  const [ownerVerifyMobile, setOwnerVerifyMobile] = useState("");
  const [ownerVerifyBusy, setOwnerVerifyBusy] = useState(false);
  const [ownerVerifyError, setOwnerVerifyError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  function stopCamera() {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      for (const tr of streamRef.current.getTracks()) {
        tr.stop();
      }
      streamRef.current = null;
    }
    setCameraOpen(false);
  }

  useEffect(() => {
    fetch("/api/v1/payment-methods")
      .then((r) => r.json())
      .then((d) => {
        const list = (d?.payment_methods || []) as PaymentMethodMasterRecord[];
        const mfs = list.filter(
          (pm) => pm.payment_type === "MFS" && pm.is_active && pm.receiving_account_number
        );
        setActiveMfsMethods(mfs);
        if (mfs.length > 0) {
          setPayMethodCode(mfs[0].code === "NAGAD" ? "NAGAD" : "BKASH");
        }
      })
      .catch(() => null);
    return () => {
      if (scanTimerRef.current !== null) {
        window.clearInterval(scanTimerRef.current);
      }
      if (streamRef.current) {
        for (const tr of streamRef.current.getTracks()) {
          tr.stop();
        }
      }
    };
  }, []);

  async function handleSearchByTicketAndMobile(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setErrorKind(null);
    setResult(null);

    const normId = normalizeTicketNumber(ticketId);
    const normPhone = normalizeBdPhone(mobile);

    if (!ticketId.trim() || !mobile.trim()) {
      setError("Ticket Number এবং নিবন্ধিত মোবাইল নম্বর — উভয় ঘর পূরণ করা বাধ্যতামূলক।");
      return;
    }
    if (!isValidTicketNumber(normId)) {
      setError("সঠিক ৩ ডিজিটের টিকিট নম্বর লিখুন (001 থেকে 500, যেমন: 001)।");
      return;
    }
    if (!isValidBdPhone(normPhone)) {
      setError("সঠিক ১১ সংখ্যার নিবন্ধিত মোবাইল নম্বর লিখুন।");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/v1/tickets/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket_id: normId, mobile: normPhone }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ticket) {
        setErrorKind("SEARCH");
        setError(data?.message_bn || GENERIC_ERROR_BN);
        return;
      }
      setResult(data.ticket as PublicTicketSearchResult);
    } catch {
      setErrorKind("SEARCH");
      setError("টিকিট খুঁজতে নেটওয়ার্ক সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।");
    } finally {
      setLoading(false);
    }
  }

  async function validateScannedQrToken(rawToken: string) {
    const clean = rawToken.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    setErrorKind(null);
    setResult(null);
    try {
      const res = await fetch("/api/v1/tickets/verify-public", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: clean }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ticket) {
        setErrorKind("QR");
        setError(
          data?.message_bn ||
            "দুঃখিত! QR Code টি সঠিক নয় অথবা টিকিটটি খুঁজে পাওয়া যায়নি।"
        );
        return;
      }
      setResult(data.ticket as PublicTicketSearchResult);
    } catch {
      setErrorKind("QR");
      setError("QR Code যাচাই করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।");
    } finally {
      setLoading(false);
    }
  }

  async function handleStartCameraScan() {
    setError(null);
    setErrorKind(null);
    setCameraStatus(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setCameraStatus(
        "এই ব্রাউজারে সরাসরি ক্যামেরা স্ক্যান সমর্থিত নয়। নিচের থেকে টিকিটের ছবি আপলোড করে অথবা QR লিংক/টোকেন দিয়ে যাচাই করুন।"
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setCameraOpen(true);

      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => null);
        }
      }, 60);

      type BarcodeDetectorCtor = new (opts: { formats: string[] }) => {
        detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
      };
      const BD = (
        window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }
      ).BarcodeDetector;
      const detector = BD ? new BD({ formats: ["qr_code"] }) : null;

      scanTimerRef.current = window.setInterval(async () => {
        const video = videoRef.current;
        if (!video || video.readyState < 2) return;

        // 1. Prefer native BarcodeDetector when available
        if (detector) {
          try {
            const hits = await detector.detect(video);
            if (hits[0]?.rawValue) {
              stopCamera();
              await validateScannedQrToken(hits[0].rawValue);
              return;
            }
          } catch {
            // Fall through to canvas jsQR
          }
        }

        // 2. Pure JS canvas jsQR fallback (works on iOS Safari, Firefox, etc.)
        const canvas = canvasRef.current;
        if (!canvas || !video.videoWidth || !video.videoHeight) return;
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imgData.data, imgData.width, imgData.height);
        if (decoded?.data) {
          stopCamera();
          await validateScannedQrToken(decoded.data);
        }
      }, 450);
    } catch {
      stopCamera();
      setCameraStatus(
        "ক্যামেরা অনুমতি পাওয়া যায়নি বা ক্যামেরা চালু করা যায়নি। নিচের ছবি আপলোড করে অথবা Ticket ID ও মোবাইল নম্বর দিয়ে টিকিট খুঁজুন।"
      );
    }
  }

  async function handleQrImageUpload(file: File | undefined) {
    if (!file) return;
    setError(null);
    setErrorKind(null);
    setCameraStatus(null);
    const imgUrl = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Image load failed"));
        img.src = imgUrl;
      });
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, imageData.width, imageData.height);
      if (!decoded?.data) {
        setErrorKind("QR");
        setError("আপলোডকৃত ছবিতে কোনো স্পষ্ট QR Code পাওয়া যায়নি।");
        return;
      }
      await validateScannedQrToken(decoded.data);
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  }

  async function handleDownloadPdf(res: PublicTicketSearchResult) {
    if (!res.qr_token) return;
    setDownloadingPdf(true);
    try {
      await downloadDigitalTicketPdf({
        logoSrc,
        eventTitle,
        organizerName,
        eventDate,
        venue,
        helplinePhone,
        trackingCode: res.ticket_id,
        ticketSerial: res.ticket_serial,
        ticketCode: res.ticket_id,
        name: res.participant_name,
        ageCategoryLabelBn: res.age_category_label_bn,
        feeSnapshot: res.fee_snapshot,
        foodPreference: res.food_preference,
        tshirtSize: res.tshirt_size,
        registrationStatus: res.registration_status,
        paymentStatus: res.payment_status,
        dueAmount: res.due_amount,
        qrToken: res.qr_token,
        photoUrl: res.photo_status === "APPROVED" ? res.photo_url ?? null : null,
      });
    } finally {
      setDownloadingPdf(false);
    }
  }

  async function handleCopyTicketId(id: string) {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 md:grid-cols-12 print:hidden">
        {/* Option A: Search by Ticket Information */}
        <form
          onSubmit={handleSearchByTicketAndMobile}
          className="space-y-4 rounded-2xl border border-[#286B50]/20 bg-white p-5 shadow-sm md:col-span-7"
        >
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DFF0E3] px-3 py-1 text-xs font-bold text-[#286B50]">
              <Ticket className="h-3.5 w-3.5" />
              <span>বিকল্প ১ — টিকিট তথ্য দিয়ে খুঁজুন</span>
            </span>
            <h2 className="mt-2 text-lg font-bold text-[#286B50]">
              Ticket ID ও মোবাইল নম্বর দিয়ে যাচাই
            </h2>
          </div>

          <div>
            <label
              htmlFor="search-ticket-id"
              className="mb-1.5 block text-sm font-bold text-slate-800"
            >
              Ticket ID <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              id="search-ticket-id"
              type="text"
              required
              value={ticketId}
              onChange={(e) => setTicketId(e.target.value)}
              placeholder="Enter 3-digit Ticket Number (e.g. 001)"
              className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-base uppercase text-slate-900 focus:border-[#286B50] focus:outline-none focus:ring-2 focus:ring-[#286B50]/20"
            />
          </div>

          <div>
            <label
              htmlFor="search-mobile"
              className="mb-1.5 block text-sm font-bold text-slate-800"
            >
              Registered Mobile Number <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              id="search-mobile"
              type="tel"
              inputMode="tel"
              required
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="Enter Registered Mobile Number"
              className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900 focus:border-[#286B50] focus:outline-none focus:ring-2 focus:ring-[#286B50]/20"
            />
            <p className="mt-1 text-xs text-slate-500">
              নিরাপত্তার স্বার্থে আপনার Ticket ID এবং নিবন্ধিত মোবাইল নম্বর — উভয়টি দেওয়া বাধ্যতামূলক।
            </p>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#286B50] px-5 text-base font-bold text-white shadow-sm hover:bg-[#1E533E] disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>যাচাই করা হচ্ছে...</span>
              </>
            ) : (
              <>
                <Search className="h-5 w-5 text-[#F5C65D]" />
                <span>Search Ticket</span>
              </>
            )}
          </button>
        </form>

        {/* Option B: Search by QR Code Scan */}
        <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-[#286B50]/20 bg-gradient-to-b from-[#DFF0E3]/55 to-white p-5 shadow-sm md:col-span-5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold text-[#286B50] ring-1 ring-[#286B50]/20">
              <QrCode className="h-3.5 w-3.5" />
              <span>বিকল্প ২ — সরাসরি QR স্ক্যান</span>
            </span>
            <h2 className="mt-2 text-lg font-bold text-[#286B50]">
              QR Code দিয়ে সরাসরি টিকিট দেখুন
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              টিকিটে প্রিন্ট করা ইউনিক QR কোডটি স্ক্যান করলে কোনো মোবাইল নম্বর ছাড়াই সরাসরি আপনার টিকিট চলে আসবে।
            </p>
          </div>

          {!cameraOpen ? (
            <button
              type="button"
              disabled={loading}
              onClick={handleStartCameraScan}
              className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#1E3A8A] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#172554] disabled:opacity-60"
            >
              <Camera className="h-5 w-5 text-[#F5C65D]" />
              <span>Scan Ticket QR Code</span>
            </button>
          ) : (
            <div className="space-y-2.5">
              <div className="overflow-hidden rounded-xl border-2 border-[#286B50] bg-black">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className="aspect-square w-full object-cover"
                />
              </div>
              <canvas ref={canvasRef} className="hidden" />
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-red-300 bg-white px-4 text-xs font-bold text-red-700 hover:bg-red-50"
              >
                <X className="h-4 w-4" />
                <span>ক্যামেরা বন্ধ করুন (Exit Camera)</span>
              </button>
            </div>
          )}

          {cameraStatus && (
            <p className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs font-medium text-amber-950">
              {cameraStatus}
            </p>
          )}

          {/* Optional non-camera image/token fallback for desktop or blocked camera */}
          <div className="space-y-2 border-t border-[#286B50]/15 pt-3">
            <label className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#286B50]/25 bg-white px-3 text-xs font-bold text-[#286B50] hover:bg-[#FFF8E9]">
              <ImageUp className="h-4 w-4" />
              <span>টিকিটের ছবি আপলোড করে QR স্ক্যান করুন</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => handleQrImageUpload(e.target.files?.[0])}
              />
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={manualQrInput}
                onChange={(e) => setManualQrInput(e.target.value)}
                placeholder="অথবা QR লিংক/টোকেন পেস্ট করুন"
                className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs"
              />
              <button
                type="button"
                disabled={loading || !manualQrInput.trim()}
                onClick={() => validateScannedQrToken(manualQrInput)}
                className="min-h-[40px] shrink-0 rounded-xl bg-[#286B50] px-3 text-xs font-bold text-white disabled:opacity-50"
              >
                যাচাই
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Validation Error + Invalid Greeting */}
      {error && (
        <div
          role="alert"
          className="space-y-3 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm font-semibold text-red-900"
        >
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
            <span>{error}</span>
          </div>
          {errorKind === "QR" && (
            <PersonalizedGreetingCard
              state="INVALID"
              eventDateBn={eventDate}
              venueBn={venue}
            />
          )}
        </div>
      )}

      {/* Search / QR Result */}
      {result && (
        <div className="space-y-5">
          {/* Status Header & Primary Ticket ID */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#286B50]/25 bg-white p-4 shadow-sm print:hidden">
            <div>
              <p className="text-xs font-semibold text-slate-500">Ticket ID</p>
              <div className="mt-0.5 flex items-center gap-2">
                <p className="font-mono text-2xl font-extrabold text-[#286B50]">
                  {result.display_state === "ASSIGNMENT_PENDING"
                    ? "অপেক্ষমাণ (Pending)"
                    : result.ticket_id}
                </p>
                {result.display_state !== "ASSIGNMENT_PENDING" && (
                  <button
                    type="button"
                    onClick={() => handleCopyTicketId(result.ticket_id)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    {copiedId ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span>কপি হয়েছে</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Ticket ID</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full border px-3 py-1 text-xs font-bold ${
                  STATUS_BADGE_META[result.display_state].cls
                }`}
              >
                {STATUS_BADGE_META[result.display_state].label}
              </span>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-bold ${
                  getPaymentBadgeMeta(result.payment_status).badgeClass
                }`}
              >
                {getPaymentBadgeMeta(result.payment_status).label_bn}
              </span>
            </div>
          </div>

          {/* Personalized Greeting & Dynamic Countdown */}
          <PersonalizedGreetingCard
            state={result.display_state}
            participantName={result.participant_name || undefined}
            ticketIds={
              result.display_state === "ASSIGNMENT_PENDING"
                ? []
                : [result.ticket_id]
            }
            checkedInAt={result.checked_in_at}
            eventDateBn={eventDate}
            venueBn={venue}
          />

          {/* AVAILABLE State Card (Green) */}
          {result.display_state === "AVAILABLE" && (
            <div className="space-y-3 rounded-2xl border-2 border-emerald-400 bg-emerald-50/90 p-5 text-emerald-950 print:hidden">
              <p className="text-base font-extrabold">
                টিকিটটি বর্তমানে বিক্রির জন্য উপলব্ধ।
              </p>
              <p className="text-xs leading-relaxed text-emerald-900">
                Ticket ID <span className="font-mono font-bold">{result.ticket_id}</span> এখনো বুক করা হয়নি। অনলাইনে নিবন্ধন করে এই টিকিটটি সংগ্রহ করতে পারেন।
              </p>
              <Link
                href="/register"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#286B50] px-5 text-xs font-bold text-white hover:bg-[#1E533E]"
              >
                <span>টিকিট বুক / রেজিস্ট্রেশন করুন</span>
              </Link>
            </div>
          )}

          {/* BOOKED State Card (Blue) */}
          {result.display_state === "BOOKED" && (
            <div className="space-y-3 rounded-2xl border-2 border-blue-300 bg-blue-50 p-5 text-blue-950 print:hidden">
              <p className="text-base font-extrabold">
                এই টিকিটটি ইতোমধ্যে বুক করা হয়েছে।
              </p>
              <p className="text-xs leading-relaxed text-blue-900">
                Ticket ID <span className="font-mono font-bold">{result.ticket_id}</span>
                {result.booking_status ? ` • অবস্থা: ${result.booking_status}` : ""}।
                নিরাপত্তার কারণে বুকিংকারীর ব্যক্তিগত তথ্য অপরিচিত স্ক্যানারের কাছে গোপন রাখা হয়েছে।
              </p>
              {result.requires_owner_verification && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setOwnerVerifyBusy(true);
                    setOwnerVerifyError(null);
                    try {
                      const res = await fetch("/api/v1/tickets/search", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          ticket_id: result.ticket_id,
                          mobile: ownerVerifyMobile.trim(),
                        }),
                      });
                      const data = await res.json();
                      if (!res.ok || !data?.ticket) {
                        setOwnerVerifyError(
                          data?.message_bn || "প্রদত্ত মোবাইল নম্বরটি মেলেনি।"
                        );
                        return;
                      }
                      setMobile(ownerVerifyMobile.trim());
                      setResult(data.ticket as PublicTicketSearchResult);
                    } catch {
                      setOwnerVerifyError("যাচাই করতে সমস্যা হয়েছে।");
                    } finally {
                      setOwnerVerifyBusy(false);
                    }
                  }}
                  className="flex flex-col gap-2 rounded-xl border border-blue-200 bg-white p-3 sm:flex-row"
                >
                  <input
                    type="tel"
                    required
                    value={ownerVerifyMobile}
                    onChange={(e) => setOwnerVerifyMobile(e.target.value)}
                    placeholder="নিজের বুকিং দেখতে নিবন্ধিত মোবাইল নম্বর দিন"
                    className="min-h-[40px] flex-1 rounded-lg border border-slate-300 px-3 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={ownerVerifyBusy}
                    className="min-h-[40px] rounded-lg bg-[#286B50] px-4 text-xs font-bold text-white"
                  >
                    {ownerVerifyBusy ? "যাচাই হচ্ছে..." : "মালিকানা যাচাই করুন"}
                  </button>
                  {ownerVerifyError && (
                    <p className="text-xs font-bold text-red-700 sm:self-center">
                      {ownerVerifyError}
                    </p>
                  )}
                </form>
              )}
            </div>
          )}

          {/* CANCELLED / EXPIRED State Card (Neutral Grey) */}
          {(result.display_state === "CANCELLED" ||
            result.display_state === "EXPIRED") && (
            <div className="space-y-3 rounded-2xl border-2 border-slate-300 bg-slate-100 p-5 text-slate-800 print:hidden">
              <p className="text-base font-extrabold text-slate-900">
                {result.display_state === "EXPIRED"
                  ? "এই টিকিট বুকিংয়ের মেয়াদোত্তীর্ণ হয়েছে।"
                  : "এই টিকিটটি বাতিল করা হয়েছে এবং ব্যবহারের জন্য বৈধ নয়।"}
              </p>
              {helplinePhone && (
                <p className="text-xs font-bold text-[#286B50]">
                  সহায়তা ও তথ্যের জন্য কমিটির সাথে যোগাযোগ করুন: {helplinePhone}
                </p>
              )}
              <Link
                href="/register"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#286B50] px-4 text-xs font-bold text-white"
              >
                <span>নতুন নিবন্ধন করুন</span>
              </Link>
            </div>
          )}

          {/* Ticket Actions Toolbar (only for SOLD / CHECKED_IN) */}
          {(result.display_state === "ASSIGNED" ||
            result.display_state === "CHECKED_IN") && (
            <div className="flex flex-wrap gap-2 print:hidden">
              {result.qr_token && (
                <>
                  <Link
                    href={buildTicketPublicPath(result.qr_token)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#286B50] px-4 text-xs font-bold text-white hover:bg-[#1E533E]"
                  >
                    <ExternalLink className="h-4 w-4 text-[#F5C65D]" />
                    <span>View Ticket</span>
                  </Link>
                  <button
                    type="button"
                    disabled={downloadingPdf}
                    onClick={() => handleDownloadPdf(result)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 text-xs font-bold text-white hover:bg-[#172554] disabled:opacity-60"
                  >
                    <Download className="h-4 w-4 text-amber-300" />
                    <span>
                      {downloadingPdf
                        ? "PDF তৈরি হচ্ছে..."
                        : "Download Ticket PDF"}
                    </span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-800 hover:bg-slate-50"
              >
                <Printer className="h-4 w-4" />
                <span>Print Ticket</span>
              </button>
            </div>
          )}

          {/* Detailed Digital Ticket Card (shown only for SOLD / CHECKED_IN) */}
          {(result.display_state === "ASSIGNED" ||
            result.display_state === "CHECKED_IN") && (
            <DigitalTicketCard
              logoSrc={logoSrc}
              eventTitle={eventTitle}
              organizerName={organizerName}
              eventDate={eventDate}
              venue={venue}
              helplinePhone={helplinePhone}
              trackingCode={result.ticket_id}
              registrationStatus={result.registration_status}
              paymentStatus={result.payment_status}
              dueAmount={result.due_amount}
              participant={{
                id: result.ticket_id,
                name: result.participant_name,
                age_category_label_bn: result.age_category_label_bn,
                fee_snapshot: result.fee_snapshot,
                food_preference: result.food_preference,
                tshirt_size: result.tshirt_size,
                ticket_serial: result.ticket_serial,
                ticket_code: result.ticket_id,
                ticket_inventory_status: result.ticket_inventory_status,
                qr_token: result.qr_token,
                ticket_status: result.ticket_status,
                photo_url: result.photo_url,
                photo_status: result.photo_status,
              }}
            />
          )}

          {(result.display_state === "ASSIGNMENT_PENDING" ||
            result.display_state === "PAYMENT_PENDING") && (
            <div className="space-y-4 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 print:hidden">
              {result.requires_owner_verification ? (
                <div className="space-y-3">
                  <p className="text-sm font-extrabold">
                    আপনার টিকিট বুক করা হয়েছে। অনুগ্রহ করে পেমেন্ট সম্পন্ন করুন।
                  </p>
                  {result.payment_deadline_at && (
                    <p className="font-bold text-amber-900">
                      পেমেন্টের শেষ সময়:{" "}
                      {new Date(result.payment_deadline_at).toLocaleString("bn-BD", {
                        timeZone: "Asia/Dhaka",
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  )}
                  <p className="text-xs text-amber-900">
                    অন্য কেউ যাতে আপনার পেমেন্ট লিংক দেখতে না পারে, সেজন্য নিবন্ধিত মোবাইল নম্বর দিয়ে যাচাই করে Pay Now বাটন খুলুন।
                  </p>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setOwnerVerifyBusy(true);
                      setOwnerVerifyError(null);
                      try {
                        const res = await fetch("/api/v1/tickets/search", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            ticket_id: result.ticket_id,
                            mobile: ownerVerifyMobile.trim(),
                          }),
                        });
                        const data = await res.json();
                        if (!res.ok || !data?.ticket) {
                          setOwnerVerifyError(
                            data?.message_bn ||
                              "দুঃখিত! প্রদত্ত মোবাইল নম্বরটি এই টিকিটের সাথে মেলেনি।"
                          );
                          return;
                        }
                        setMobile(ownerVerifyMobile.trim());
                        setPaySenderPhone(ownerVerifyMobile.trim());
                        setResult(data.ticket as PublicTicketSearchResult);
                      } catch {
                        setOwnerVerifyError("যাচাই করতে সমস্যা হয়েছে।");
                      } finally {
                        setOwnerVerifyBusy(false);
                      }
                    }}
                    className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-white p-3 sm:flex-row"
                  >
                    <input
                      type="tel"
                      required
                      value={ownerVerifyMobile}
                      onChange={(e) => setOwnerVerifyMobile(e.target.value)}
                      placeholder="নিবন্ধিত মোবাইল নম্বর (017...)"
                      className="min-h-[42px] flex-1 rounded-lg border border-slate-300 px-3 text-xs text-slate-900"
                    />
                    <button
                      type="submit"
                      disabled={ownerVerifyBusy}
                      className="min-h-[42px] rounded-lg bg-[#286B50] px-4 text-xs font-bold text-white"
                    >
                      {ownerVerifyBusy ? "যাচাই হচ্ছে..." : "পেমেন্ট করুন / Pay Now"}
                    </button>
                  </form>
                  {ownerVerifyError && (
                    <p className="font-bold text-red-700">{ownerVerifyError}</p>
                  )}
                </div>
              ) : (
                <>
                  <div>
                    <p className="font-bold">
                      অপেক্ষমাণ তথ্য: {result.participant_name} • বকেয়া / ফি:{" "}
                      {formatBdt(result.due_amount || result.fee_snapshot, true)}
                    </p>
                    {result.payment_deadline_at && (
                      <p className="mt-1 font-bold text-amber-900">
                        পেমেন্টের শেষ সময়:{" "}
                        {new Date(result.payment_deadline_at).toLocaleString("bn-BD", {
                          timeZone: "Asia/Dhaka",
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    )}
                    <p className="mt-1">
                      {result.payment_status === "PENDING_VERIFICATION"
                        ? "আপনার পেমেন্টের তথ্য জমা হয়েছে। কোষাধ্যক্ষের যাচাই সম্পন্ন হলে পেমেন্ট ও QR টিকিট নিশ্চিত হবে।"
                        : "বুকিং নিশ্চিত রাখতে নির্ধারিত সময়ের মধ্যে নিচে বিকাশ/নগদ TrxID জমা দিন অথবা কমিটির বুথে নগদ পরিশোধ করুন।"}
                    </p>
                  </div>

                  {(result.payment_status === "UNPAID" ||
                    result.payment_status === "REJECTED" ||
                    result.payment_status === "PARTIAL") &&
                    activeMfsMethods.length > 0 && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setPayBusy(true);
                      setPayError(null);
                      setPaySuccessMsg(null);
                      try {
                        const res = await fetch("/api/v1/registrations/pay-later", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            booking_ref: result.ticket_id,
                            mobile: normalizeBdPhone(mobile) || paySenderPhone,
                            method: payMethodCode,
                            amount: Number.parseInt(
                              payAmount || String(result.due_amount || result.fee_snapshot || 0),
                              10
                            ),
                            sender_phone: paySenderPhone,
                            trx_id: payTrxId,
                          }),
                        });
                        const data = await res.json();
                        if (!res.ok) {
                          setPayError(data?.message_bn || "পেমেন্ট জমা দেওয়া যায়নি।");
                          return;
                        }
                        setPaySuccessMsg(data.message_bn);
                        setPayTrxId("");
                        setResult((prev) =>
                          prev
                            ? {
                                ...prev,
                                payment_status: "PENDING_VERIFICATION",
                                status_label_bn: "পেমেন্ট যাচাই অপেক্ষমাণ",
                              }
                            : prev
                        );
                      } catch {
                        setPayError("নেটওয়ার্ক ত্রুটি হয়েছে।");
                      } finally {
                        setPayBusy(false);
                      }
                    }}
                    className="space-y-3 rounded-xl border border-[#286B50]/25 bg-white p-3.5 text-[#26352D]"
                  >
                    <p className="text-sm font-bold text-[#286B50]">
                      বকেয়া পেমেন্ট (TrxID) জমা দিন (Pay Now)
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {activeMfsMethods.map((pm) => (
                        <button
                          key={pm.id}
                          type="button"
                          onClick={() =>
                            setPayMethodCode(pm.code === "NAGAD" ? "NAGAD" : "BKASH")
                          }
                          className={`min-h-[40px] rounded-xl border px-3 text-xs font-bold ${
                            payMethodCode === pm.code
                              ? "border-[#286B50] bg-[#286B50] text-white"
                              : "border-slate-300 bg-[#FFF8E9]"
                          }`}
                        >
                          {pm.name_bn} ({pm.receiving_account_number})
                        </button>
                      ))}
                    </div>
                    {(() => {
                      const activePm = activeMfsMethods.find(
                        (m) => m.code === payMethodCode
                      );
                      if (!activePm) return null;
                      return (
                        <div className="rounded-lg bg-[#DFF0E3]/45 p-2.5 text-xs">
                          প্রাপক নম্বর:{" "}
                          <strong className="font-mono">
                            {activePm.receiving_account_number}
                          </strong>{" "}
                          ({activePm.account_holder_name})
                        </div>
                      );
                    })()}
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <input
                        type="tel"
                        required
                        value={paySenderPhone}
                        onChange={(e) => setPaySenderPhone(e.target.value)}
                        placeholder="প্রেরকের নম্বর (017...)"
                        className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs"
                      />
                      <input
                        type="text"
                        required
                        value={payTrxId}
                        onChange={(e) => setPayTrxId(e.target.value)}
                        placeholder="TrxID লিখুন"
                        className="min-h-[42px] rounded-xl border border-slate-300 px-3 font-mono text-xs uppercase"
                      />
                      <input
                        type="number"
                        required
                        value={payAmount || String(result.due_amount || result.fee_snapshot || "")}
                        onChange={(e) => setPayAmount(e.target.value)}
                        placeholder="টাকার পরিমাণ"
                        className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs"
                      />
                    </div>
                    {payError && (
                      <p className="text-xs font-bold text-[#B91C1C]">{payError}</p>
                    )}
                    {paySuccessMsg && (
                      <p className="text-xs font-bold text-[#286B50]">{paySuccessMsg}</p>
                    )}
                    <button
                      type="submit"
                      disabled={payBusy}
                      className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#286B50] px-4 text-xs font-bold text-white hover:bg-[#1E533E] disabled:opacity-60"
                    >
                      {payBusy ? "জমা হচ্ছে..." : "পেমেন্ট তথ্য জমা দিন"}
                    </button>
                  </form>
                  )}
                </>
              )}
            </div>
          )}

          {result.already_checked_in && (
            <div className="flex items-center gap-2 rounded-2xl border border-teal-300 bg-teal-50 p-3.5 text-xs font-bold text-teal-900 print:hidden">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>এই টিকিটটি ভেন্যুতে ইতিমধ্যে চেক-ইন সম্পন্ন হয়েছে।</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
