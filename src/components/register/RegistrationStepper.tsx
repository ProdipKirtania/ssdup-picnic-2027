"use client";

import { Check } from "lucide-react";
import { toBengaliDigits } from "@/lib/bengali";

export interface RegistrationStepDef {
  id: 1 | 2 | 3 | 4;
  shortLabel: string;
  fullLabel: string;
}

export const REGISTRATION_STEPS: RegistrationStepDef[] = [
  { id: 1, shortLabel: "ধরন", fullLabel: "নিবন্ধনের ধরন" },
  { id: 2, shortLabel: "বাসা ও যোগাযোগ", fullLabel: "আবাসিক ও যোগাযোগ" },
  { id: 3, shortLabel: "সদস্যবৃন্দ", fullLabel: "অংশগ্রহণকারীর তথ্য" },
  { id: 4, shortLabel: "রিভিউ ও পেমেন্ট", fullLabel: "পর্যালোচনা ও পেমেন্ট" },
];

interface RegistrationStepperProps {
  currentStep: 1 | 2 | 3 | 4;
  maxVisitedStep: 1 | 2 | 3 | 4;
  onSelectStep: (step: 1 | 2 | 3 | 4) => void;
}

export function RegistrationStepper({
  currentStep,
  maxVisitedStep,
  onSelectStep,
}: RegistrationStepperProps) {
  return (
    <nav
      aria-label="নিবন্ধনের ধাপসমূহ"
      className="rounded-2xl border border-[#286B50]/20 bg-white p-3 shadow-xs sm:p-4"
    >
      <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#286B50]">
        <span>
          ধাপ {toBengaliDigits(currentStep)} / {toBengaliDigits(4)}:{" "}
          {REGISTRATION_STEPS.find((s) => s.id === currentStep)?.fullLabel}
        </span>
        <span className="rounded-full bg-[#DFF0E3] px-2.5 py-0.5 text-[11px] font-bold text-[#286B50]">
          {toBengaliDigits(Math.round((currentStep / 4) * 100))}% সম্পন্ন
        </span>
      </div>

      {/* Slim progress bar */}
      <div
        className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-[#DFF0E3]"
        aria-hidden="true"
      >
        <div
          className="h-full rounded-full bg-[#286B50] transition-all duration-300"
          style={{ width: `${(currentStep / 4) * 100}%` }}
        />
      </div>

      <ol className="grid grid-cols-4 gap-1.5 sm:gap-2">
        {REGISTRATION_STEPS.map((s) => {
          const isCurrent = s.id === currentStep;
          const isCompleted = s.id < currentStep;
          const isReachable = s.id <= maxVisitedStep && !isCurrent;

          return (
            <li key={s.id}>
              <button
                type="button"
                disabled={!isReachable && !isCurrent}
                onClick={() => {
                  if (isReachable) onSelectStep(s.id);
                }}
                aria-current={isCurrent ? "step" : undefined}
                className={`flex min-h-[48px] w-full flex-col items-center justify-center rounded-xl border px-1.5 py-1.5 text-center transition-colors ${
                  isCurrent
                    ? "border-[#286B50] bg-[#286B50] text-white shadow-xs"
                    : isCompleted
                      ? "border-[#78A98B] bg-[#DFF0E3]/65 text-[#286B50] hover:bg-[#DFF0E3]"
                      : isReachable
                        ? "border-slate-200 bg-[#FFF8E9] text-slate-700 hover:border-[#286B50]/40"
                        : "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400"
                }`}
              >
                <span
                  className={`mb-0.5 flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                    isCurrent
                      ? "bg-[#F5C65D] text-[#1D3B2D]"
                      : isCompleted
                        ? "bg-[#286B50] text-white"
                        : "bg-white text-slate-500 ring-1 ring-slate-200"
                  }`}
                >
                  {isCompleted ? (
                    <Check className="h-3 w-3" />
                  ) : (
                    toBengaliDigits(s.id)
                  )}
                </span>
                <span className="line-clamp-1 text-[11px] font-bold leading-tight sm:text-xs">
                  {s.shortLabel}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
