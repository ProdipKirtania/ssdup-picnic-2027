"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Building2, Check, ChevronDown, Search, X } from "lucide-react";
import type { BuildingOption } from "@/types/picnic";

interface BuildingSelectProps {
  buildings: BuildingOption[];
  selectedBuildingId: string;
  customBuildingName: string;
  onSelectBuilding: (buildingId: string) => void;
  onChangeCustomName: (name: string) => void;
  buildingError?: string;
  customNameError?: string;
  required?: boolean;
}

export function BuildingSelect({
  buildings,
  selectedBuildingId,
  customBuildingName,
  onSelectBuilding,
  onChangeCustomName,
  buildingError,
  customNameError,
  required = true,
}: BuildingSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedBuilding = useMemo(
    () => buildings.find((b) => b.id === selectedBuildingId) || null,
    [buildings, selectedBuildingId]
  );

  const filteredBuildings = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return buildings;
    return buildings.filter((b) => b.name_bn.toLowerCase().includes(q));
  }, [buildings, search]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, []);

  return (
    <div ref={containerRef} className="space-y-3">
      <div className="relative">
        <label className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-[#286B50]">
          <Building2 className="h-4 w-4 shrink-0" />
          <span>
            বিল্ডিং / বাসার নাম (পরিবারের জন্য একবার){required ? " *" : ""}
          </span>
        </label>

        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          data-testid="building-dropdown-trigger"
          onClick={() => setOpen((prev) => !prev)}
          className={`flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border bg-white px-3.5 py-2.5 text-left text-base transition focus:outline-none focus:ring-2 ${
            buildingError
              ? "border-red-400 focus:ring-red-200"
              : "border-[#78A98B] focus:border-[#286B50] focus:ring-[#286B50]/20"
          }`}
        >
          <span
            className={
              selectedBuilding ? "font-bold text-[#26352D]" : "text-slate-500"
            }
          >
            {selectedBuilding
              ? selectedBuilding.name_bn
              : "বিল্ডিং / বাসার নাম নির্বাচন করুন"}
          </span>
          <ChevronDown
            className={`h-5 w-5 shrink-0 text-[#286B50] transition-transform ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>

        {open && (
          <div
            role="listbox"
            className="mt-1.5 overflow-hidden rounded-2xl border-2 border-[#286B50]/30 bg-white shadow-xl"
          >
            {/* Search Box inside dropdown */}
            <div className="border-b border-slate-200 bg-[#FFF8E9] p-2.5">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#286B50]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="বিল্ডিং খুঁজুন... (যেমন: শান্তিনিকেতন)"
                  aria-label="বিল্ডিং খুঁজুন"
                  autoFocus
                  className="min-h-[44px] w-full rounded-xl border border-[#78A98B]/60 bg-white pl-9 pr-9 text-base text-[#26352D] focus:border-[#286B50] focus:outline-none"
                />
                {search && (
                  <button
                    type="button"
                    aria-label="সার্চ মুছুন"
                    onClick={() => setSearch("")}
                    className="absolute right-2 inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="max-h-64 overflow-y-auto p-1.5">
              {filteredBuildings.length === 0 ? (
                <p className="px-3 py-4 text-center text-sm text-slate-500">
                  কোনো বিল্ডিং পাওয়া যায়নি। &quot;অন্যান্য&quot; নির্বাচন করতে সার্চ মুছুন।
                </p>
              ) : (
                filteredBuildings.map((b) => {
                  const selected = b.id === selectedBuildingId;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        onSelectBuilding(b.id);
                        setOpen(false);
                        setSearch("");
                      }}
                      className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-left text-base transition ${
                        selected
                          ? "bg-[#DFF0E3] font-bold text-[#286B50]"
                          : "font-medium text-[#26352D] hover:bg-[#FFF8E9]"
                      }`}
                    >
                      <span>{b.name_bn}</span>
                      {selected && (
                        <Check className="h-4 w-4 shrink-0 text-[#286B50]" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {buildingError && (
          <p className="mt-1 text-xs font-semibold text-red-700">
            {buildingError}
          </p>
        )}
      </div>

      {/* Custom Building Name field when "অন্যান্য" is selected */}
      {selectedBuilding?.is_other && (
        <div>
          <label
            htmlFor="custom-building-name"
            className="mb-1.5 block text-xs font-bold text-[#286B50]"
          >
            অন্যান্য বিল্ডিং / বাসার নাম লিখুন *
          </label>
          <input
            id="custom-building-name"
            type="text"
            required
            value={customBuildingName}
            onChange={(e) => onChangeCustomName(e.target.value)}
            placeholder="আপনার বিল্ডিং বা বাসার নাম লিখুন"
            className={`min-h-[46px] w-full rounded-xl border bg-white px-3.5 text-base text-[#26352D] focus:outline-none focus:ring-2 ${
              customNameError
                ? "border-red-400 focus:ring-red-200"
                : "border-[#78A98B] focus:border-[#286B50] focus:ring-[#286B50]/20"
            }`}
          />
          {customNameError && (
            <p className="mt-1 text-xs font-semibold text-red-700">
              {customNameError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
