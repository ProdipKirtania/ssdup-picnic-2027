"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Accessibility,
  AlertTriangle,
  Bus,
  CheckCircle2,
  Download,
  Edit3,
  Loader2,
  MapPin,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { formatSerialBn, toBengaliDigits } from "@/lib/bengali";
import { downloadCsvFile } from "@/lib/csv";
import type {
  HydratedBusSummary,
  TransportOverviewData,
} from "@/types/phase4";

type TransportTab = "buses" | "allocate" | "manifest";

export function TransportManager() {
  const [data, setData] = useState<TransportOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [tab, setTab] = useState<TransportTab>("buses");
  const [familyQuery, setFamilyQuery] = useState("");
  const [allocFilter, setAllocFilter] = useState<"ALL" | "UNASSIGNED" | "ASSIGNED">("ALL");
  const [familyTargetBusMap, setFamilyTargetBusMap] = useState<Record<string, string>>({});
  const [selectedManifestBusId, setSelectedManifestBusId] = useState<string>("");

  // Bus Add/Edit Modal
  const [busModalOpen, setBusModalOpen] = useState(false);
  const [editingBus, setEditingBus] = useState<HydratedBusSummary | null>(null);
  const [busNumber, setBusNumber] = useState("");
  const [busName, setBusName] = useState("");
  const [capacity, setCapacity] = useState("45");
  const [driverName, setDriverName] = useState("");
  const [driverPhone, setDriverPhone] = useState("");
  const [captainName, setCaptainName] = useState("");
  const [captainPhone, setCaptainPhone] = useState("");
  const [pickupPoint, setPickupPoint] = useState("");
  const [reportingTime, setReportingTime] = useState("সকাল ৭:০০");
  const [busNotes, setBusNotes] = useState("");
  const [busActive, setBusActive] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/transport");
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "পরিবহন তথ্য লোড করা যায়নি।");
        return;
      }
      const typed = json as TransportOverviewData;
      setData(typed);
      setSelectedManifestBusId((prev) =>
        prev && typed.buses.some((b) => b.id === prev)
          ? prev
          : typed.buses[0]?.id ?? ""
      );
    } catch {
      setError("নেটওয়ার্ক ত্রুটি হয়েছে।");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setBusModalOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const activeBuses = useMemo(
    () => (data?.buses ?? []).filter((b) => b.is_active),
    [data?.buses]
  );

  const filteredFamilies = useMemo(() => {
    const q = familyQuery.trim().toLowerCase();
    return (data?.families ?? []).filter((f) => {
      if (allocFilter === "UNASSIGNED" && f.assigned_bus_ids.length > 0) {
        return false;
      }
      if (allocFilter === "ASSIGNED" && f.assigned_bus_ids.length === 0) {
        return false;
      }
      if (!q) return true;
      return (
        f.tracking_code.toLowerCase().includes(q) ||
        f.building_name_bn.toLowerCase().includes(q) ||
        f.primary_phone.includes(q) ||
        f.members.some(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            String(m.ticket_serial).padStart(3, "0").includes(q)
        )
      );
    });
  }, [data?.families, familyQuery, allocFilter]);

  const manifestBus = useMemo(
    () =>
      (data?.buses ?? []).find((b) => b.id === selectedManifestBusId) ??
      data?.buses[0] ??
      null,
    [data?.buses, selectedManifestBusId]
  );

  function openNewBusModal() {
    setEditingBus(null);
    setBusNumber(`বাস-${String((data?.buses.length ?? 0) + 1).padStart(2, "0")}`);
    setBusName("");
    setCapacity("45");
    setDriverName("");
    setDriverPhone("");
    setCaptainName("");
    setCaptainPhone("");
    setPickupPoint("সবুজবাগ কেন্দ্রীয় পূজা মণ্ডপ");
    setReportingTime("সকাল ৭:০০");
    setBusNotes("");
    setBusActive(true);
    setBusModalOpen(true);
  }

  function openEditBusModal(bus: HydratedBusSummary) {
    setEditingBus(bus);
    setBusNumber(bus.bus_number);
    setBusName(bus.bus_name_bn);
    setCapacity(String(bus.capacity));
    setDriverName(bus.driver_name);
    setDriverPhone(bus.driver_phone);
    setCaptainName(bus.captain_name);
    setCaptainPhone(bus.captain_phone);
    setPickupPoint(bus.pickup_point_bn);
    setReportingTime(bus.reporting_time_bn);
    setBusNotes(bus.notes);
    setBusActive(bus.is_active);
    setBusModalOpen(true);
  }

  async function saveBusForm(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const cap = Number.parseInt(capacity, 10) || 45;
      const res = await fetch("/api/v1/admin/transport", {
        method: editingBus ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingBus ? { id: editingBus.id } : { action: "create_bus" }),
          bus_number: busNumber.trim(),
          bus_name_bn: busName.trim(),
          capacity: cap,
          driver_name: driverName.trim(),
          driver_phone: driverPhone.trim(),
          captain_name: captainName.trim(),
          captain_phone: captainPhone.trim(),
          pickup_point_bn: pickupPoint.trim(),
          reporting_time_bn: reportingTime.trim(),
          notes: busNotes.trim(),
          is_active: busActive,
          display_order: editingBus
            ? editingBus.display_order
            : (data?.buses.length ?? 0) + 1,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "বাসের তথ্য সংরক্ষণ করা যায়নি।");
        return;
      }
      setBusModalOpen(false);
      setNotice(
        editingBus ? "বাসের তথ্য হালনাগাদ হয়েছে।" : "নতুন বাস যুক্ত হয়েছে।"
      );
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  async function handleAllocateFamily(
    familyId: string,
    participantIds?: string[]
  ) {
    const targetBusId =
      familyTargetBusMap[familyId] || activeBuses[0]?.id || "";
    if (!targetBusId) {
      setError("প্রথমে অন্তত একটি সক্রিয় বাস তৈরি করুন।");
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/transport", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "allocate",
          bus_id: targetBusId,
          family_id: familyId,
          participant_ids: participantIds,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "বাস বরাদ্দ করা যায়নি।");
        return;
      }
      setNotice(
        `${json.bus_number} বাসে ${toBengaliDigits(json.allocated_count)} জন যাত্রী বরাদ্দ করা হয়েছে।`
      );
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  async function handleUnassignFamily(familyId: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/transport", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "unassign", family_id: familyId }),
      });
      if (!res.ok) {
        const json = await res.json();
        setError(json?.message_bn || "বরাদ্দ বাতিল করা যায়নি।");
        return;
      }
      setNotice("পরিবারের বাস বরাদ্দ সরানো হয়েছে।");
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  function handleExportManifestCsv(bus: HydratedBusSummary) {
    downloadCsvFile(
      `bus-manifest-${bus.bus_number}.csv`,
      [
        "বাস নম্বর",
        "পিকআপ",
        "রিপোর্টিং",
        "সিরিয়াল",
        "যাত্রীর নাম",
        "বয়স ক্যাটাগরি",
        "পরিবার ট্র্যাকিং",
        "বিল্ডিং",
        "জরুরি যোগাযোগ (ফোন)",
        "বিশেষ সহায়তা",
        "যাওয়া উপস্থিতি",
        "ফেরা উপস্থিতি",
      ],
      bus.passengers.map((p) => [
        bus.bus_number,
        bus.pickup_point_bn,
        bus.reporting_time_bn,
        String(p.ticket_serial).padStart(3, "0"),
        p.name,
        p.age_category_label_bn,
        p.tracking_code,
        p.building_name_bn,
        p.phone,
        p.needs_special_assistance ? `হ্যাঁ (${p.assistance_note})` : "না",
        p.going_checked ? "উপস্থিত" : "বাকি",
        p.return_checked ? "উপস্থিত" : "বাকি",
      ])
    );
  }

  if (loading && !data) {
    return (
      <div className="flex min-h-[220px] items-center justify-center rounded-2xl border border-slate-200 bg-white p-8">
        <Loader2 className="h-6 w-6 animate-spin text-[#286B50]" />
        <span className="ml-2 text-sm font-medium text-slate-600">
          পরিবহন তথ্য লোড হচ্ছে...
        </span>
      </div>
    );
  }

  const totalCapacity = (data?.buses ?? [])
    .filter((b) => b.is_active)
    .reduce((sum, b) => sum + b.capacity, 0);
  const totalAssigned = (data?.buses ?? []).reduce(
    (sum, b) => sum + b.assigned_count,
    0
  );

  return (
    <div className="space-y-5">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 print:hidden"
        >
          {error}
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 print:hidden">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* KPI bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#78A98B]/40 bg-white p-4 shadow-sm print:hidden">
        <div className="flex flex-wrap gap-2 text-xs sm:text-sm">
          <span className="rounded-lg bg-[#DFF0E3] px-3 py-1.5 font-bold text-[#286B50]">
            সক্রিয় বাস: {toBengaliDigits(activeBuses.length)}টি
          </span>
          <span className="rounded-lg bg-[#FFF8E9] px-3 py-1.5 font-bold text-[#26352D] border border-[#F5C65D]">
            আসন: {toBengaliDigits(totalAssigned)} /{" "}
            {toBengaliDigits(totalCapacity)}
          </span>
          <span className="rounded-lg bg-slate-100 px-3 py-1.5 font-bold text-slate-700">
            মোট পরিবার: {toBengaliDigits(data?.families.length ?? 0)}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={openNewBusModal}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#286B50] px-4 text-xs font-bold text-white hover:bg-[#1E533E] sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>নতুন বাস যোগ</span>
          </button>
          <button
            type="button"
            onClick={loadData}
            disabled={loading || busy}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            <span>রিফ্রেশ</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 print:hidden">
        {(
          [
            { key: "buses", label: "১. বাস তালিকা ও আসন", Icon: Bus },
            { key: "allocate", label: "২. পরিবার-ভিত্তিক বরাদ্দ", Icon: Users },
            { key: "manifest", label: "৩. যাত্রী ম্যানিফেস্ট ও জরুরি তালিকা", Icon: Printer },
          ] as const
        ).map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
              tab === key
                ? "bg-[#286B50] text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: BUSES */}
      {tab === "buses" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {(data?.buses ?? []).length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
              এখনও কোনো বাস যুক্ত করা হয়নি। উপরে &ldquo;নতুন বাস যোগ&rdquo; বাটনে ক্লিক করে বাস তৈরি করুন।
            </div>
          ) : (
            (data?.buses ?? []).map((bus) => {
              const pct =
                bus.capacity > 0
                  ? Math.min(100, Math.round((bus.assigned_count / bus.capacity) * 100))
                  : 0;
              return (
                <div
                  key={bus.id}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border bg-white p-4 shadow-sm ${
                    bus.is_active
                      ? "border-[#78A98B]/50"
                      : "border-slate-200 opacity-75"
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-lg bg-[#286B50] px-2.5 py-1 text-xs font-bold text-white">
                            {bus.bus_number}
                          </span>
                          {bus.bus_name_bn && (
                            <h3 className="text-base font-bold text-[#26352D]">
                              {bus.bus_name_bn}
                            </h3>
                          )}
                        </div>
                        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-600">
                          <MapPin className="h-3.5 w-3.5 text-[#286B50]" />
                          {bus.pickup_point_bn || "পিকআপ উল্লেখ নেই"} •{" "}
                          {bus.reporting_time_bn || "সময় উল্লেখ নেই"}
                        </p>
                      </div>
                      <span className="rounded-xl bg-[#FFF8E9] px-3 py-1 text-xs font-extrabold text-[#286B50] border border-[#F5C65D]">
                        খালি: {toBengaliDigits(bus.remaining_seats)} আসন
                      </span>
                    </div>

                    {/* Capacity bar */}
                    <div>
                      <div className="mb-1 flex justify-between text-xs font-semibold text-slate-700">
                        <span>
                          বরাদ্দ: {toBengaliDigits(bus.assigned_count)} /{" "}
                          {toBengaliDigits(bus.capacity)} জন
                        </span>
                        <span>{toBengaliDigits(pct)}%</span>
                      </div>
                      <div className="h-2.5 overflow-hidden rounded-full bg-[#DFF0E3]">
                        <div
                          className="h-full rounded-full bg-[#286B50]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-1.5 rounded-xl bg-[#FFF8E9] p-3 text-xs text-slate-700 sm:grid-cols-2">
                      <p>
                        <strong>ড্রাইভার:</strong> {bus.driver_name || "—"}{" "}
                        {bus.driver_phone ? `(${bus.driver_phone})` : ""}
                      </p>
                      <p>
                        <strong>বাস ক্যাপ্টেন:</strong> {bus.captain_name || "—"}{" "}
                        {bus.captain_phone ? `(${bus.captain_phone})` : ""}
                      </p>
                      <p>
                        <strong>বিশেষ সহায়তা যাত্রী:</strong>{" "}
                        {toBengaliDigits(bus.special_assistance_count)} জন
                      </p>
                      <p>
                        <strong>উপস্থিতি (যাওয়া/ফেরা):</strong>{" "}
                        {toBengaliDigits(bus.going_count)} /{" "}
                        {toBengaliDigits(bus.return_count)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => openEditBusModal(bus)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>সম্পাদনা</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedManifestBusId(bus.id);
                        setTab("manifest");
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#DFF0E3] px-3 text-xs font-bold text-[#286B50] hover:bg-[#cde5d3]"
                    >
                      <Users className="h-3.5 w-3.5" />
                      <span>যাত্রী তালিকা</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: FAMILY-WISE ALLOCATION */}
      {tab === "allocate" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={familyQuery}
                onChange={(e) => setFamilyQuery(e.target.value)}
                placeholder="পরিবার, বিল্ডিং, সদস্যের নাম, ফোন বা সিরিয়াল..."
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-base"
              />
            </div>
            <select
              value={allocFilter}
              onChange={(e) =>
                setAllocFilter(e.target.value as "ALL" | "UNASSIGNED" | "ASSIGNED")
              }
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base"
            >
              <option value="ALL">সকল পরিবার</option>
              <option value="UNASSIGNED">বাস বরাদ্দ বাকি</option>
              <option value="ASSIGNED">বাস বরাদ্দকৃত</option>
            </select>
          </div>

          <div className="space-y-3">
            {filteredFamilies.map((fam) => {
              const targetBusId =
                familyTargetBusMap[fam.family_id] || activeBuses[0]?.id || "";
              return (
                <article
                  key={fam.family_id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-[#1E3A8A]">
                          {fam.tracking_code}
                        </span>
                        <span className="rounded-md bg-[#DFF0E3] px-2 py-0.5 text-xs font-bold text-[#286B50]">
                          {fam.building_name_bn}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                          {toBengaliDigits(fam.member_count)} জন সদস্য
                        </span>
                        {fam.has_special_needs && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
                            <Accessibility className="h-3.5 w-3.5" />
                            বিশেষ সহায়তা
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        ফোন: {fam.primary_phone} • বর্তমান বাস:{" "}
                        <strong className="text-[#286B50]">
                          {fam.assigned_bus_labels.length > 0
                            ? fam.assigned_bus_labels.join(", ")
                            : "অবরাদ্দকৃত নয়"}
                        </strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="বাস নির্বাচন"
                        value={targetBusId}
                        onChange={(e) =>
                          setFamilyTargetBusMap((prev) => ({
                            ...prev,
                            [fam.family_id]: e.target.value,
                          }))
                        }
                        className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base"
                      >
                        {activeBuses.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.bus_number} (খালি {toBengaliDigits(b.remaining_seats)})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={busy || activeBuses.length === 0}
                        onClick={() => handleAllocateFamily(fam.family_id)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#286B50] px-3.5 text-xs font-bold text-white hover:bg-[#1E533E] disabled:opacity-50"
                      >
                        <Bus className="h-4 w-4" />
                        <span>পুরো পরিবার বরাদ্দ</span>
                      </button>
                      {fam.assigned_bus_ids.length > 0 && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleUnassignFamily(fam.family_id)}
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>সরান</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Family Members */}
                  <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {fam.members.map((m) => (
                      <div
                        key={m.participant_id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-[#FFF8E9] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#26352D]">
                            #{formatSerialBn(m.ticket_serial)} — {m.name}
                          </p>
                          <p className="text-slate-600">
                            {m.age_category_label_bn}
                            {m.needs_special_assistance ? " • বিশেষ সহায়তা" : ""}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-md bg-white px-2 py-1 font-bold text-[#286B50] ring-1 ring-[#78A98B]/40">
                          {m.bus_number || "অবরাদ্দকৃত নয়"}
                        </span>
                      </div>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: BUS PASSENGER MANIFEST & EMERGENCY CONTACT LIST */}
      {tab === "manifest" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 print:hidden">
            <select
              value={manifestBus?.id || ""}
              onChange={(e) => setSelectedManifestBusId(e.target.value)}
              aria-label="ম্যানিফেস্ট বাস নির্বাচন"
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base"
            >
              {(data?.buses ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.bus_number} {b.bus_name_bn ? `— ${b.bus_name_bn}` : ""} (
                  {toBengaliDigits(b.assigned_count)} জন)
                </option>
              ))}
            </select>

            {manifestBus && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleExportManifestCsv(manifestBus)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#286B50] px-4 text-xs font-bold text-white"
                >
                  <Download className="h-4 w-4" />
                  <span>ম্যানিফেস্ট CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700"
                >
                  <Printer className="h-4 w-4" />
                  <span>প্রিন্ট করুন</span>
                </button>
              </div>
            )}
          </div>

          {manifestBus ? (
            <div className="rounded-2xl border border-[#78A98B]/50 bg-white p-5 shadow-sm">
              <div className="border-b border-slate-200 pb-3">
                <h2 className="text-lg font-bold text-[#286B50]">
                  যাত্রী ম্যানিফেস্ট ও জরুরি তালিকা — {manifestBus.bus_number}{" "}
                  {manifestBus.bus_name_bn ? `(${manifestBus.bus_name_bn})` : ""}
                </h2>
                <div className="mt-2 grid grid-cols-1 gap-2 text-xs text-slate-700 sm:grid-cols-3">
                  <p>
                    <strong>পিকআপ ও সময়:</strong> {manifestBus.pickup_point_bn} (
                    {manifestBus.reporting_time_bn})
                  </p>
                  <p>
                    <strong>ড্রাইভার:</strong> {manifestBus.driver_name || "—"}{" "}
                    {manifestBus.driver_phone ? `• ${manifestBus.driver_phone}` : ""}
                  </p>
                  <p>
                    <strong>ক্যাপ্টেন:</strong> {manifestBus.captain_name || "—"}{" "}
                    {manifestBus.captain_phone ? `• ${manifestBus.captain_phone}` : ""}
                  </p>
                </div>
              </div>

              {manifestBus.passengers.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-600">
                  এই বাসে এখনও কোনো যাত্রী বরাদ্দ করা হয়নি।
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-xs sm:text-sm">
                    <thead className="bg-[#DFF0E3]/65 text-left font-bold text-[#286B50]">
                      <tr>
                        <th className="px-3 py-2">সিরিয়াল</th>
                        <th className="px-3 py-2">যাত্রীর নাম</th>
                        <th className="px-3 py-2">পরিবার ও বিল্ডিং</th>
                        <th className="px-3 py-2">বিশেষ সহায়তা</th>
                        <th className="px-3 py-2">যাওয়া / ফেরা</th>
                        <th className="px-3 py-2">জরুরি ফোন</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {manifestBus.passengers.map((p) => (
                        <tr key={p.allocation_id}>
                          <td className="px-3 py-2 font-mono font-bold text-[#286B50]">
                            #{formatSerialBn(p.ticket_serial)}
                          </td>
                          <td className="px-3 py-2 font-bold text-[#26352D]">
                            {p.name}
                            <span className="block text-[11px] font-normal text-slate-500">
                              {p.age_category_label_bn}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-xs">
                            <span className="font-mono font-semibold">
                              {p.tracking_code}
                            </span>
                            <span className="block text-slate-600">
                              {p.building_name_bn}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-xs">
                            {p.needs_special_assistance ? (
                              <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 font-bold text-amber-900">
                                <AlertTriangle className="h-3 w-3" />
                                {p.assistance_note || "প্রয়োজন"}
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="px-3 py-2 text-xs font-semibold">
                            {p.going_checked ? "✓ যাওয়া" : "— যাওয়া"} •{" "}
                            {p.return_checked ? "✓ ফেরা" : "— ফেরা"}
                          </td>
                          <td className="px-3 py-2 font-mono text-xs">
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3 w-3 text-[#286B50]" />
                              {p.phone}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* BUS CREATE / EDIT MODAL */}
      {busModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-6"
        >
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#78A98B]/50 bg-[#FFF8E9] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#78A98B]/30 pb-3">
              <h2 className="text-lg font-bold text-[#286B50]">
                {editingBus ? "বাসের তথ্য সম্পাদনা" : "নতুন বাস যুক্ত করুন"}
              </h2>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setBusModalOpen(false)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={saveBusForm} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    বাস নম্বর *
                  </label>
                  <input
                    type="text"
                    required
                    value={busNumber}
                    onChange={(e) => setBusNumber(e.target.value)}
                    placeholder="বাস-০১"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    বাসের নাম
                  </label>
                  <input
                    type="text"
                    value={busName}
                    onChange={(e) => setBusName(e.target.value)}
                    placeholder="পদ্মা এক্সপ্রেস"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    আসন সংখ্যা *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={200}
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    ড্রাইভারের নাম
                  </label>
                  <input
                    type="text"
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    ড্রাইভারের ফোন
                  </label>
                  <input
                    type="tel"
                    value={driverPhone}
                    onChange={(e) => setDriverPhone(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    বাস ক্যাপ্টেনের নাম
                  </label>
                  <input
                    type="text"
                    value={captainName}
                    onChange={(e) => setCaptainName(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    ক্যাপ্টেনের ফোন
                  </label>
                  <input
                    type="tel"
                    value={captainPhone}
                    onChange={(e) => setCaptainPhone(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    পিকআপ পয়েন্ট
                  </label>
                  <input
                    type="text"
                    value={pickupPoint}
                    onChange={(e) => setPickupPoint(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    রিপোর্টিং সময়
                  </label>
                  <input
                    type="text"
                    value={reportingTime}
                    onChange={(e) => setReportingTime(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
                  />
                </div>
              </div>

              <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3">
                <input
                  type="checkbox"
                  checked={busActive}
                  onChange={(e) => setBusActive(e.target.checked)}
                  className="h-5 w-5 accent-[#286B50]"
                />
                <span className="text-sm font-semibold text-slate-700">
                  বাসটি সক্রিয় রাখুন
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBusModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[44px] rounded-xl bg-[#286B50] px-5 text-sm font-bold text-white"
                >
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
