"use client";

import { useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";

interface ShareButtonsProps {
  eventTitle: string;
  eventDate: string;
  venue: string;
}

export function ShareButtons({
  eventTitle,
  eventDate,
  venue,
}: ShareButtonsProps) {
  const [copied, setCopied] = useState(false);

  const shareMessage = `${eventTitle}\nতারিখ: ${eventDate}\nস্থান: ${venue}\nঅনলাইনে নিবন্ধন করতে ভিজিট করুন:`;

  function getShareUrl() {
    if (typeof window !== "undefined") {
      return window.location.origin;
    }
    return "";
  }

  function handleWhatsApp() {
    const url = getShareUrl();
    const text = encodeURIComponent(`${shareMessage} ${url}`);
    window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
  }

  function handleFacebook() {
    const url = encodeURIComponent(getShareUrl());
    window.open(
      `https://www.facebook.com/sharer/sharer.php?u=${url}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  async function handleCopyLink() {
    const url = getShareUrl();
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  }

  return (
    <div className="flex flex-wrap gap-2.5">
      <button
        type="button"
        onClick={handleWhatsApp}
        className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#F5C65D] px-4 text-sm font-bold text-[#1B4936] shadow-sm transition-colors hover:bg-[#F7D179]"
      >
        <Share2 className="h-4 w-4 shrink-0" />
        <span>হোয়াটসঅ্যাপে শেয়ার</span>
      </button>

      <button
        type="button"
        onClick={handleFacebook}
        className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#DFF0E3] px-4 text-sm font-bold text-[#286B50] shadow-sm transition-colors hover:bg-white"
      >
        <Share2 className="h-4 w-4 shrink-0" />
        <span>ফেসবুকে শেয়ার</span>
      </button>

      <button
        type="button"
        onClick={handleCopyLink}
        className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/15 px-4 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/25"
      >
        {copied ? (
          <>
            <Check className="h-4 w-4 text-[#F5C65D]" />
            <span>কপি হয়েছে</span>
          </>
        ) : (
          <>
            <Copy className="h-4 w-4" />
            <span>লিংক কপি</span>
          </>
        )}
      </button>
    </div>
  );
}
