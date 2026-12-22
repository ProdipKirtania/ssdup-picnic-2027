"use client";

import { useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  RefreshCw,
  Trash2,
  UserCircle2,
  X,
} from "lucide-react";
import { isValidBdPhone, normalizeBdPhone } from "@/lib/bengali";
import type { ParticipantPhotoStatus } from "@/types/picnic";

interface ParticipantPhotoCaptureProps {
  mode: "draft" | "existing";
  /** For mode === "draft" */
  clientRequestId?: string;
  initialPhotoUrl?: string | null;
  onDraftUploaded?: (photoUrl: string | null) => void;
  /** For mode === "existing" */
  participantId?: string;
  trackingCode?: string;
  qrToken?: string | null;
  defaultPhone?: string;
  currentPhotoStatus?: ParticipantPhotoStatus;
  onExistingSubmitted?: (newStatus: ParticipantPhotoStatus, previewUrl: string) => void;
}

const ALLOWED_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const MAX_BYTES = 5 * 1024 * 1024;

export function ParticipantPhotoCapture({
  mode,
  clientRequestId = "",
  initialPhotoUrl = null,
  onDraftUploaded,
  participantId = "",
  trackingCode = "",
  qrToken = "",
  defaultPhone = "",
  currentPhotoStatus = "NONE",
  onExistingSubmitted,
}: ParticipantPhotoCaptureProps) {
  const [phoneInput, setPhoneInput] = useState(defaultPhone);
  const [previewUrl, setPreviewUrl] = useState<string | null>(initialPhotoUrl);
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);

  function stopCamera() {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraOpen(false);
    setCameraReady(false);
  }

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }
    };
  }, []);

  async function startLiveSelfieCamera() {
    setError(null);
    setSuccessMsg(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      // Fallback cleanly to mobile native camera input
      nativeCameraInputRef.current?.click();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 720 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => null);
          setCameraReady(true);
        }
      });
    } catch {
      // If permission denied or no webcam, offer native camera input fallback
      setError(
        "লাইভ ক্যামেরা চালু করা যায়নি। নিচে ফোনের ক্যামেরা বা গ্যালারি থেকে ছবি নির্বাচন করুন।"
      );
      nativeCameraInputRef.current?.click();
    }
  }

  function handleCaptureFromVideo() {
    const video = videoRef.current;
    if (!video) return;

    const size = Math.min(video.videoWidth || 640, video.videoHeight || 640);
    const sx = ((video.videoWidth || size) - size) / 2;
    const sy = ((video.videoHeight || size) - size) / 2;

    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Mirror selfie horizontally so captured image matches mirror preview
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, size, size, 0, 0, 720, 720);

    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          setError("সেলফি ক্যাপচার করতে সমস্যা হয়েছে।");
          return;
        }
        const file = new File([blob], `selfie-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        stopCamera();
        await handleChosenFile(file);
      },
      "image/jpeg",
      0.9
    );
  }

  async function handleChosenFile(file: File) {
    setError(null);
    setSuccessMsg(null);

    if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
      setError("শুধুমাত্র JPG, PNG বা WebP ছবি নির্বাচন করুন।");
      return;
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      setError("ছবির সাইজ সর্বোচ্চ ৫ মেগাবাইটের মধ্যে হতে হবে।");
      return;
    }

    const localObjUrl = URL.createObjectURL(file);
    setPreviewUrl(localObjUrl);
    setPendingFile(file);

    if (mode === "draft") {
      await uploadDraftFile(file, localObjUrl);
    }
  }

  async function uploadDraftFile(file: File, fallbackPreview: string) {
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.set("mode", "draft");
      fd.set("client_request_id", clientRequestId || `draft-${Date.now()}`);
      fd.set("file", file);

      const res = await fetch("/api/v1/participants/photo", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "ছবি আপলোড করা যায়নি।");
        onDraftUploaded?.(null);
        return;
      }
      setPreviewUrl(json.photo_url || fallbackPreview);
      setPendingFile(null);
      setSuccessMsg("ছবি সংযুক্ত হয়েছে (অ্যাডমিন অনুমোদনের পর টিকিটে দেখাবে)।");
      onDraftUploaded?.(json.photo_url);
    } catch {
      setError("নেটওয়ার্ক ত্রুটি হয়েছে। আবার চেষ্টা করুন।");
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmitExisting(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!pendingFile) {
      setError("প্রথমে গ্যালারি থেকে ছবি নিন বা সেলফি তুলুন।");
      return;
    }

    const normalizedPhone = normalizeBdPhone(phoneInput);
    if (!isValidBdPhone(normalizedPhone)) {
      setError("যাচাইয়ের জন্য নিবন্ধিত ১১ ডিজিটের মোবাইল নম্বর দিন।");
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.set("mode", "existing");
      fd.set("participant_id", participantId);
      fd.set("phone", normalizedPhone);
      if (trackingCode) fd.set("tracking_code", trackingCode);
      if (qrToken) fd.set("qr_token", qrToken);
      fd.set("file", pendingFile);

      const res = await fetch("/api/v1/participants/photo", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "ছবি জমা দেওয়া যায়নি।");
        return;
      }

      setPendingFile(null);
      setSuccessMsg(
        json?.message_bn ||
          "আপনার ছবি সফলভাবে জমা হয়েছে! অ্যাডমিন অনুমোদনের পর টিকিটে যুক্ত হবে।"
      );
      onExistingSubmitted?.("PENDING", previewUrl || "");
    } catch {
      setError("নেটওয়ার্ক ত্রুটির কারণে ছবি জমা দেওয়া যায়নি।");
    } finally {
      setUploading(false);
    }
  }

  function clearDraftPhoto() {
    setPreviewUrl(null);
    setPendingFile(null);
    setSuccessMsg(null);
    setError(null);
    onDraftUploaded?.(null);
  }

  return (
    <div className="space-y-3 rounded-2xl border border-[#78A98B]/45 bg-[#FFF8E9]/70 p-3.5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        {/* Portrait Preview */}
        <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-[#286B50]/30 bg-white">
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt="অংশগ্রহণকারীর ছবি প্রিভিউ"
              className="h-full w-full object-cover"
            />
          ) : (
            <UserCircle2 className="h-10 w-10 text-[#78A98B]" />
          )}
          {uploading && (
            <div className="absolute inset-0 flex items-center justify-center bg-white/80">
              <Loader2 className="h-5 w-5 animate-spin text-[#286B50]" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-xs font-bold text-[#286B50]">
            অংশগ্রহণকারীর প্রোফাইল ও ডিজিটাল টিকিটের ছবি{" "}
            {mode === "draft" ? "(ঐচ্ছিক)" : ""}
          </p>
          <p className="text-[11px] leading-relaxed text-[#26352D]/75">
            গ্যালারি থেকে ছবি আপলোড করুন অথবা সরাসরি সেলফি তুলুন। অ্যাডমিন
            অনুমোদনের পর এটি ডিজিটাল টিকিটে যুক্ত হবে।
          </p>

          {/* Action Buttons */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={uploading}
              onClick={() => galleryInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#286B50]/30 bg-white px-3 text-xs font-bold text-[#286B50] hover:bg-[#DFF0E3]/60"
            >
              <ImagePlus className="h-4 w-4" />
              <span>গ্যালারি থেকে নিন</span>
            </button>

            <button
              type="button"
              disabled={uploading}
              onClick={startLiveSelfieCamera}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#286B50] px-3 text-xs font-bold text-white hover:bg-[#1E533E]"
            >
              <Camera className="h-4 w-4 text-[#F5C65D]" />
              <span>সেলফি তুলুন</span>
            </button>

            <button
              type="button"
              disabled={uploading}
              onClick={() => nativeCameraInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>ফোন ক্যামেরা</span>
            </button>

            {mode === "draft" && previewUrl && (
              <button
                type="button"
                disabled={uploading}
                onClick={clearDraftPhoto}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>সরান</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Hidden File Inputs */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) handleChosenFile(f);
        }}
      />
      <input
        ref={nativeCameraInputRef}
        type="file"
        accept="image/*"
        capture="user"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) handleChosenFile(f);
        }}
      />

      {/* Live WebRTC Selfie Viewfinder */}
      {cameraOpen && (
        <div className="space-y-2.5 rounded-2xl border-2 border-[#286B50] bg-slate-950 p-3 text-white">
          <div className="relative mx-auto aspect-square max-w-[280px] overflow-hidden rounded-2xl bg-black">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full -scale-x-100 object-cover"
            />
          </div>
          <div className="flex justify-center gap-2">
            <button
              type="button"
              disabled={!cameraReady}
              onClick={handleCaptureFromVideo}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#F5C65D] px-5 text-xs font-extrabold text-[#1B4936] hover:bg-[#eab848]"
            >
              <Camera className="h-4 w-4" />
              <span>ছবি ক্যাপচার করুন</span>
            </button>
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-white/30 px-4 text-xs font-semibold text-white hover:bg-white/10"
            >
              <X className="h-4 w-4" />
              <span>বন্ধ করুন</span>
            </button>
          </div>
        </div>
      )}

      {/* Existing Participant Phone Verification + Submit Form */}
      {mode === "existing" && pendingFile && (
        <form
          onSubmit={handleSubmitExisting}
          className="space-y-2.5 rounded-xl border border-[#286B50]/25 bg-white p-3"
        >
          <div>
            <label className="mb-1 block text-xs font-bold text-[#26352D]">
              নিবন্ধিত ১১ ডিজিটের মোবাইল নম্বর দিয়ে যাচাই করুন *
            </label>
            <input
              type="tel"
              inputMode="tel"
              required
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="017XXXXXXXX"
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={uploading}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#286B50] px-4 text-xs font-bold text-white hover:bg-[#1E533E] disabled:opacity-60"
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-[#F5C65D]" />
              )}
              <span>অনুমোদনের জন্য ছবি জমা দিন</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingFile(null);
                setPreviewUrl(initialPhotoUrl);
              }}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
            >
              বাতিল
            </button>
          </div>
        </form>
      )}

      {currentPhotoStatus === "PENDING" && !successMsg && (
        <p className="rounded-xl bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-950">
          আপনার জমা দেওয়া ছবিটি অ্যাডমিন অনুমোদনের অপেক্ষায় রয়েছে। নতুন ছবি দিলে পূর্বেরটি প্রতিস্থাপিত হবে।
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800"
        >
          {error}
        </p>
      )}

      {successMsg && (
        <p
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900"
        >
          {successMsg}
        </p>
      )}
    </div>
  );
}
