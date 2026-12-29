import {
  PICNIC_CO_SIGNATURE_NAME,
  PICNIC_CO_SIGNATURE_ROLE,
  PICNIC_SIGNATURE_HEADING,
  PICNIC_SIGNATURE_NAME,
  PICNIC_SIGNATURE_ROLE,
} from "@/lib/picnic-countdown";

interface DualSignatureProps {
  variant?: "banner" | "compact";
  className?: string;
}

/**
 * Shared Dual Organizer Signature component displaying both the Convener
 * (প্রদীপ কির্ত্তনীয়া) and Member Secretary (অরবিন্দু দেবনাথ) with balanced
 * two-column desktop/tablet layout and clear typographic hierarchy.
 */
export function DualSignature({
  variant = "banner",
  className = "",
}: DualSignatureProps) {
  const isCompact = variant === "compact";

  return (
    <div
      aria-label="আয়োজক স্বাক্ষর"
      className={`${
        isCompact
          ? "border-t border-black/10 pt-3"
          : "rounded-2xl border border-[#286B50]/15 bg-white p-5 shadow-2xs sm:p-6"
      } ${className}`}
    >
      <p
        className={`font-semibold text-[#286B50] ${
          isCompact ? "text-xs sm:text-sm" : "text-center text-sm sm:text-base"
        }`}
      >
        {PICNIC_SIGNATURE_HEADING}
      </p>

      <div
        className={`grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 ${
          isCompact ? "mt-2" : "mt-4 items-center"
        }`}
      >
        {/* LEFT SIDE — আহবায়ক (Larger & Bold) */}
        <div
          className={`${
            isCompact
              ? "rounded-xl bg-white/65 px-3 py-2 sm:text-left"
              : "rounded-2xl border border-[#286B50]/15 bg-[#DFF0E3]/45 px-4 py-3.5 text-center"
          }`}
        >
          <p
            className={`font-bold leading-snug text-[#1B3A2B] ${
              isCompact ? "text-base sm:text-lg" : "text-xl sm:text-2xl"
            }`}
          >
            {PICNIC_SIGNATURE_NAME}
          </p>
          <p
            className={`mt-0.5 font-semibold text-[#286B50] ${
              isCompact ? "text-xs" : "text-xs sm:text-sm"
            }`}
          >
            {PICNIC_SIGNATURE_ROLE}
          </p>
        </div>

        {/* RIGHT SIDE — সদস্য সচিব (Bold, One Typography Size Smaller) */}
        <div
          className={`${
            isCompact
              ? "rounded-xl bg-white/65 px-3 py-2 sm:text-right"
              : "rounded-2xl border border-[#F5C65D]/60 bg-[#FFF8E9] px-4 py-3.5 text-center"
          }`}
        >
          <p
            className={`font-bold leading-snug text-[#1B3A2B] ${
              isCompact ? "text-sm sm:text-base" : "text-lg sm:text-xl"
            }`}
          >
            {PICNIC_CO_SIGNATURE_NAME}
          </p>
          <p
            className={`mt-0.5 font-semibold text-[#78530E] ${
              isCompact ? "text-xs" : "text-xs sm:text-sm"
            }`}
          >
            {PICNIC_CO_SIGNATURE_ROLE}
          </p>
        </div>
      </div>
    </div>
  );
}
