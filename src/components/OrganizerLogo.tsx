import Image from "next/image";

interface OrganizerLogoProps {
  src: string;
  size?: number;
  className?: string;
}

export function OrganizerLogo({
  src,
  size = 48,
  className = "",
}: OrganizerLogoProps) {
  return (
    <Image
      src={src}
      alt="সবুজবাগ সার্বজনীন দুর্গাপূজা উদযাপন পরিষদ লোগো"
      width={size}
      height={size}
      className={`shrink-0 rounded-xl bg-white object-contain p-0.5 ${className}`}
      priority
    />
  );
}
