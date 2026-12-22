"use client";

import {
  Award,
  Camera,
  Dumbbell,
  Flag,
  Gift,
  Heart,
  HelpCircle,
  Mic,
  Music,
  Palette,
  Smile,
  Sparkles,
  Target,
  Ticket,
  Trophy,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { ActivityIconKey } from "@/types/food-activities";

export const ACTIVITY_ICON_OPTIONS: Array<{
  key: ActivityIconKey;
  label: string;
  Icon: LucideIcon;
}> = [
  { key: "trophy", label: "ট্রফি", Icon: Trophy },
  { key: "music", label: "সংগীত", Icon: Music },
  { key: "gift", label: "পুরস্কার", Icon: Gift },
  { key: "zap", label: "গতি", Icon: Zap },
  { key: "sparkles", label: "আনন্দ", Icon: Sparkles },
  { key: "target", label: "লক্ষ্য", Icon: Target },
  { key: "award", label: "সম্মাননা", Icon: Award },
  { key: "dumbbell", label: "শক্তি", Icon: Dumbbell },
  { key: "flag", label: "রিলে", Icon: Flag },
  { key: "help", label: "কুইজ", Icon: HelpCircle },
  { key: "heart", label: "জুটি", Icon: Heart },
  { key: "users", label: "দল", Icon: Users },
  { key: "smile", label: "পরিবার", Icon: Smile },
  { key: "camera", label: "ফটো বুথ", Icon: Camera },
  { key: "palette", label: "কিডস", Icon: Palette },
  { key: "mic", label: "ওপেন মাইক", Icon: Mic },
  { key: "ticket", label: "র‍্যাফল", Icon: Ticket },
];

export function ActivityIcon({
  iconKey,
  className = "h-5 w-5",
}: {
  iconKey: ActivityIconKey;
  className?: string;
}) {
  const found = ACTIVITY_ICON_OPTIONS.find((item) => item.key === iconKey);
  const Icon = found?.Icon ?? Sparkles;
  return <Icon className={className} />;
}
