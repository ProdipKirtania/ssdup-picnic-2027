"use client";

import { useState } from "react";
import Image from "next/image";

interface MemberAvatarProps {
  src: string | null | undefined;
  alt: string;
  sizeClass?: string;
  priority?: boolean;
}

/**
 * Consistent portrait image with graceful neutral placeholder SVG when
 * no real photo is uploaded or an image fails to load.
 */
export function MemberAvatar({
  src,
  alt,
  sizeClass = "h-24 w-24",
  priority = false,
}: MemberAvatarProps) {
  const [failed, setFailed] = useState(false);
  const showReal = Boolean(src && src.trim() && !failed);

  if (!showReal) {
    return (
      <div
        role="img"
        aria-label={`${alt} — প্রোফাইল অ্যাভাটার`}
        className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#78A98B]/40 bg-gradient-to-br from-[#DFF0E3] to-[#FFF8E9] text-[#286B50] ${sizeClass}`}
      >
        <svg
          viewBox="0 0 80 80"
          className="h-3/4 w-3/4 opacity-80"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="40" cy="29" r="14" fill="#78A98B" fillOpacity="0.45" stroke="#286B50" strokeWidth="2.5" />
          <path
            d="M16 68C16 54.7452 26.7452 46 40 46C53.2548 46 64 54.7452 64 68"
            fill="#78A98B"
            fillOpacity="0.3"
            stroke="#286B50"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
    );
  }

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-2xl border border-[#78A98B]/40 bg-[#DFF0E3] ${sizeClass}`}
    >
      <Image
        src={src!}
        alt={alt}
        fill
        sizes="160px"
        loading={priority ? "eager" : "lazy"}
        onError={() => setFailed(true)}
        className="object-cover object-top"
      />
    </div>
  );
}
