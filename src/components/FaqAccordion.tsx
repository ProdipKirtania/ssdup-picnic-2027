"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { FaqItem } from "@/types/picnic";

export function FaqAccordion({ items }: { items: FaqItem[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="space-y-3">
      {items.map((item, idx) => {
        const isOpen = openIndex === idx;
        return (
          <div
            key={item.q_bn}
            className="overflow-hidden rounded-2xl border border-[#286B50]/15 bg-white shadow-sm transition-shadow hover:shadow-md"
          >
            <button
              type="button"
              onClick={() => setOpenIndex(isOpen ? null : idx)}
              aria-expanded={isOpen}
              className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left text-sm font-bold text-[#286B50] sm:text-base"
            >
              <span>{item.q_bn}</span>
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
                  isOpen
                    ? "bg-[#286B50] text-[#F5C65D]"
                    : "bg-[#DFF0E3] text-[#286B50]"
                }`}
              >
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${
                    isOpen ? "rotate-180" : ""
                  }`}
                />
              </span>
            </button>
            {isOpen && (
              <div className="border-t border-[#286B50]/10 bg-[#DFF0E3]/45 px-4 py-3.5 text-sm leading-relaxed text-[#1F3A2E]">
                {item.a_bn}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
