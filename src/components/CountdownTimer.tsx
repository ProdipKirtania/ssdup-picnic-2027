"use client";

import { useEffect, useState } from "react";
import { toBengaliDigits } from "@/lib/bengali";
import { getPicnicCountdown } from "@/lib/picnic-countdown";

interface CountdownTimerProps {
  targetIsoDate: string; // e.g. "2027-02-05T06:30:00+06:00"
}

interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  phase: "BEFORE" | "EVENT_DAY" | "AFTER";
  headlineBn: string;
}

function computeTimeLeft(targetMs: number): TimeLeft {
  const now = new Date();
  const countdown = getPicnicCountdown(now);
  if (countdown.phase !== "BEFORE") {
    return {
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      phase: countdown.phase,
      headlineBn: countdown.headlineBn,
    };
  }
  const diff = Math.max(0, targetMs - now.getTime());
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return {
    days: countdown.daysRemaining,
    hours,
    minutes,
    seconds,
    phase: countdown.phase,
    headlineBn: countdown.headlineBn,
  };
}

export function CountdownTimer({ targetIsoDate }: CountdownTimerProps) {
  const targetMs = new Date(targetIsoDate).getTime();
  const [timeLeft, setTimeLeft] = useState<TimeLeft | null>(null);

  useEffect(() => {
    setTimeLeft(computeTimeLeft(targetMs));
    const timer = setInterval(() => {
      setTimeLeft(computeTimeLeft(targetMs));
    }, 1000);
    return () => clearInterval(timer);
  }, [targetMs]);

  if (!timeLeft) {
    return (
      <div className="grid grid-cols-4 gap-2 sm:gap-3" aria-label="ইভেন্ট কাউন্টডাউন">
        {["দিন", "ঘণ্টা", "মিনিট", "সেকেন্ড"].map((label) => (
          <div
            key={label}
            className="rounded-2xl border border-[#286B50]/15 bg-white px-2 py-2.5 text-center shadow-sm"
          >
            <div className="text-xl font-bold text-[#286B50] sm:text-2xl">--</div>
            <div className="text-xs font-medium text-[#286B50]/75">{label}</div>
          </div>
        ))}
      </div>
    );
  }

  if (timeLeft.phase !== "BEFORE") {
    return (
      <div className="rounded-2xl border border-[#286B50]/25 bg-[#DFF0E3] px-4 py-3 text-center text-sm font-bold text-[#286B50] shadow-sm">
        {timeLeft.headlineBn}
      </div>
    );
  }

  const units = [
    { label: "দিন", value: toBengaliDigits(String(timeLeft.days).padStart(2, "0")) },
    { label: "ঘণ্টা", value: toBengaliDigits(String(timeLeft.hours).padStart(2, "0")) },
    { label: "মিনিট", value: toBengaliDigits(String(timeLeft.minutes).padStart(2, "0")) },
    { label: "সেকেন্ড", value: toBengaliDigits(String(timeLeft.seconds).padStart(2, "0")) },
  ];

  return (
    <div className="grid grid-cols-4 gap-2 sm:gap-3" aria-label="ইভেন্ট কাউন্টডাউন">
      {units.map((u) => (
        <div
          key={u.label}
          className="rounded-2xl border border-[#286B50]/15 bg-white px-2 py-2.5 text-center shadow-sm"
        >
          <div className="text-xl font-bold tabular-nums text-[#286B50] sm:text-2xl">
            {u.value}
          </div>
          <div className="text-xs font-semibold text-[#286B50]/75">{u.label}</div>
        </div>
      ))}
    </div>
  );
}
