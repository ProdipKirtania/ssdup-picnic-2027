"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ImagePlus,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import type { GalleryItem } from "@/types/picnic";

interface LandingMediaState {
  hero_cover_url: string;
  gallery_items: GalleryItem[];
}

export function LandingContentManager() {
  const [data, setData] = useState<LandingMediaState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Hero cover controls
  const [heroUrlInput, setHeroUrlInput] = useState("");
  const [uploadingHero, setUploadingHero] = useState(false);

  // Gallery item controls
  const [galleryImageUrl, setGalleryImageUrl] = useState("");
  const [galleryTitle, setGalleryTitle] = useState("");
  const [galleryCaption, setGalleryCaption] = useState("");
  const [uploadingGallery, setUploadingGallery] = useState(false);

  const loadMedia = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/content");
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "মিডিয়া তথ্য লোড করা যায়নি।");
        return;
      }
      setData(json as LandingMediaState);
      setHeroUrlInput(json.hero_cover_url || "");
    } catch {
      setError("নেটওয়ার্ক ত্রুটি হয়েছে।");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMedia();
  }, [loadMedia]);

  async function uploadImageFile(file: File): Promise<string | null> {
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch("/api/v1/admin/content/upload", {
      method: "POST",
      body: formData,
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.message_bn || "ছবি আপলোড করা যায়নি।");
      return null;
    }
    return json.url as string;
  }

  async function handleHeroFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setNotice(null);
    setUploadingHero(true);
    try {
      const uploadedUrl = await uploadImageFile(file);
      if (uploadedUrl) {
        setHeroUrlInput(uploadedUrl);
        await saveHeroCover(uploadedUrl);
      }
    } finally {
      setUploadingHero(false);
      e.target.value = "";
    }
  }

  async function saveHeroCover(urlOverride?: string) {
    const targetUrl = (urlOverride ?? heroUrlInput).trim();
    if (!targetUrl) {
      setError("হিরো কভার ছবির লিংক বা ফাইল দিন।");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/content", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SET_HERO_COVER",
          hero_cover_url: targetUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "হিরো কভার সেভ করা যায়নি।");
        return;
      }
      setData(json as LandingMediaState);
      setHeroUrlInput(json.hero_cover_url);
      setNotice("হিরো কভার ছবি সফলভাবে আপডেট হয়েছে!");
    } finally {
      setBusy(false);
    }
  }

  async function handleResetHero() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/content", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "RESET_HERO_COVER" }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "রিসেট করা যায়নি।");
        return;
      }
      setData(json as LandingMediaState);
      setHeroUrlInput(json.hero_cover_url);
      setNotice("হিরো কভার ডিফল্ট ছবিতে ফিরিয়ে নেওয়া হয়েছে।");
    } finally {
      setBusy(false);
    }
  }

  async function handleGalleryFileChange(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingGallery(true);
    try {
      const uploadedUrl = await uploadImageFile(file);
      if (uploadedUrl) {
        setGalleryImageUrl(uploadedUrl);
      }
    } finally {
      setUploadingGallery(false);
      e.target.value = "";
    }
  }

  async function handleAddGallery(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch("/api/v1/admin/content", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ADD_GALLERY_ITEM",
          image_url: galleryImageUrl,
          title_bn: galleryTitle,
          caption_bn: galleryCaption,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "গ্যালারি ছবি যোগ করা যায়নি।");
        return;
      }
      setData(json as LandingMediaState);
      setGalleryImageUrl("");
      setGalleryTitle("");
      setGalleryCaption("");
      setNotice("পূর্ববর্তী পিকনিকের ছবি ও ক্যাপশন গ্যালারিতে যুক্ত হয়েছে!");
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveGallery(id: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/content", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "REMOVE_GALLERY_ITEM", id }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "ছবিটি মুছে ফেলা যায়নি।");
        return;
      }
      setData(json as LandingMediaState);
      setNotice("গ্যালারি থেকে ছবিটি সরানো হয়েছে।");
    } finally {
      setBusy(false);
    }
  }

  if (loading || !data) {
    return (
      <div className="flex items-center justify-center py-10 text-sm text-slate-600">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1E3A8A]" />
        <span>ল্যান্ডিং পেজ মিডিয়া লোড হচ্ছে...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-800"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm font-medium text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* 1. HERO COVER MANAGER */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#1E3A8A]">
              হিরো কভার ছবি (Hero Cover)
            </h2>
            <p className="text-xs text-slate-600">
              মূল ল্যান্ডিং পেজের উপরের বড় প্রদর্শনী ছবি পরিবর্তন করুন
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleResetHero}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>ডিফল্ট ছবি</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-[#FFFDF7]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={data.hero_cover_url}
              alt="বর্তমান হিরো কভার"
              className="h-48 w-full object-cover"
            />
            <p className="truncate px-3 py-2 font-mono text-[11px] text-slate-600">
              {data.hero_cover_url}
            </p>
          </div>

          <div className="space-y-3">
            <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#1E3A8A]/40 bg-blue-50/50 px-4 text-sm font-bold text-[#1E3A8A] hover:border-[#1E3A8A]">
              <Upload className="h-4 w-4" />
              <span>
                {uploadingHero
                  ? "ছবি আপলোড হচ্ছে..."
                  : "ডিভাইস থেকে নতুন হিরো কভার আপলোড করুন"}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleHeroFileChange}
                disabled={uploadingHero || busy}
                className="sr-only"
              />
            </label>

            <div>
              <label
                htmlFor="hero-url-input"
                className="mb-1 block text-xs font-bold text-slate-700"
              >
                অথবা ছবির URL দিন
              </label>
              <input
                id="hero-url-input"
                type="text"
                value={heroUrlInput}
                onChange={(e) => setHeroUrlInput(e.target.value)}
                placeholder="/uploads/... বা https://..."
                className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-base"
              />
            </div>

            <button
              type="button"
              disabled={busy || uploadingHero}
              onClick={() => saveHeroCover()}
              className="min-h-[44px] w-full rounded-xl bg-[#1E3A8A] px-4 text-sm font-bold text-white hover:bg-[#172554] disabled:opacity-60"
            >
              হিরো কভার সেভ করুন
            </button>
          </div>
        </div>
      </section>

      {/* 2. PREVIOUS PICNIC GALLERY MANAGER (IMAGE + CAPTION) */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-[#1E3A8A]">
            <ImagePlus className="h-5 w-5 text-[#D97706]" />
            <span>পূর্ববর্তী পিকনিক গ্যালারি (ছবি + ক্যাপশন)</span>
          </h2>
          <p className="text-xs text-slate-600">
            পূর্ববর্তী আনন্দ ভ্রমণের স্মৃতিময় ছবি ও ক্যাপশন যোগ বা পরিচালনা করুন
          </p>
        </div>

        <form
          onSubmit={handleAddGallery}
          className="space-y-3 rounded-2xl border border-amber-200 bg-[#FFFDF7] p-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#D97706]/60 bg-white px-3 text-xs font-bold text-[#1E3A8A] sm:text-sm">
              <Upload className="h-4 w-4 shrink-0" />
              <span>
                {uploadingGallery
                  ? "আপলোড হচ্ছে..."
                  : "গ্যালারির ছবি আপলোড করুন (JPG/PNG)"}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleGalleryFileChange}
                disabled={uploadingGallery || busy}
                className="sr-only"
              />
            </label>

            <input
              type="text"
              required
              value={galleryImageUrl}
              onChange={(e) => setGalleryImageUrl(e.target.value)}
              placeholder="ছবির পাথ / URL (আপলোড করলে স্বয়ংক্রিয় বসবে)"
              className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-base"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={galleryTitle}
              onChange={(e) => setGalleryTitle(e.target.value)}
              placeholder="ছবির শিরোনাম (যেমন: আনন্দ ভ্রমণ ২০২৬) *"
              className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-base"
            />
            <input
              type="text"
              required
              value={galleryCaption}
              onChange={(e) => setGalleryCaption(e.target.value)}
              placeholder="ছবির ক্যাপশন (যেমন: সপরিবারে আনন্দঘন মুহূর্ত) *"
              className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-base"
            />
          </div>

          {galleryImageUrl && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={galleryImageUrl}
                alt="নতুন গ্যালারি প্রিভিউ"
                className="h-32 w-full rounded-lg object-cover sm:w-64"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busy || uploadingGallery}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#B91C1C] px-5 text-sm font-bold text-white hover:bg-[#991B1B] disabled:opacity-60"
          >
            <ImagePlus className="h-4 w-4" />
            <span>গ্যালারিতে যোগ করুন</span>
          </button>
        </form>

        {/* Existing Gallery Items */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {data.gallery_items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.image_url || "/images/gallery-nature.jpg"}
                  alt={item.title_bn}
                  className="h-36 w-full object-cover"
                />
                <div className="p-3">
                  <p className="text-sm font-bold text-[#1E3A8A]">
                    {item.title_bn}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {item.caption_bn}
                  </p>
                </div>
              </div>
              <div className="border-t border-slate-100 p-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleRemoveGallery(item.id)}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50/50 text-xs font-bold text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>মুছুন</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
