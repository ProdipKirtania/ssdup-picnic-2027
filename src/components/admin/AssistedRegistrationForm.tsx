"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Loader2,
  Plus,
  QrCode,
  Trash2,
  UserPlus,
} from "lucide-react";
import { AdminQrScannerModal } from "@/components/admin/AdminQrScannerModal";
import { BuildingSelect } from "@/components/BuildingSelect";
import {
  formatBdt,
  formatDhakaDateTimeBn,
  formatSerialBn,
  getBookingStatusLabelBn,
  normalizeBdPhone,
  normalizeDigits,
  toBengaliDigits,
} from "@/lib/bengali";
import { calculateFamilyTotal, resolveAgeCategory } from "@/lib/fee";
import type { AdminRegistrationRecord } from "@/types/admin";
import type {
  BuildingOption,
  FeeTier,
  FoodPreference,
  PaymentMethod,
  PaymentMethodMasterRecord,
  TShirtSize,
} from "@/types/picnic";

interface AssistedMemberDraft {
  localId: string;
  name: string;
  ageInput: string;
  age_category_code: string;
  food_preference: FoodPreference;
  phone: string;
  address: string;
  tshirt_size: TShirtSize;
  paper_serial: string;
}

function createDraft(phone = "", address = ""): AssistedMemberDraft {
  return {
    localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: "",
    ageInput: "",
    age_category_code: "",
    food_preference: "আমিষ",
    phone,
    address,
    tshirt_size: "NONE",
    paper_serial: "",
  };
}

export function AssistedRegistrationForm({
  feeTiers,
  buildings = [],
  canPaperBook,
  canEnterPayment = true,
  initialChannel = "BOOTH_DIGITAL",
  initialTicketCode = "",
}: {
  feeTiers: FeeTier[];
  buildings?: BuildingOption[];
  canPaperBook: boolean;
  canEnterPayment?: boolean;
  initialChannel?: "COMMITTEE_BOOTH" | "PAPERBOOK" | "BOOTH_DIGITAL" | "WALK_IN" | "OFFLINE_BOOK" | "OFFLINE_PREPRINTED";
  initialTicketCode?: string;
}) {
  const [selectedBuildingId, setSelectedBuildingId] = useState("");
  const [customBuildingName, setCustomBuildingName] = useState("");
  const normalizedInitialChannel: "COMMITTEE_BOOTH" | "PAPERBOOK" =
    initialChannel === "PAPERBOOK" ||
    initialChannel === "OFFLINE_BOOK" ||
    initialChannel === "OFFLINE_PREPRINTED" ||
    Boolean(initialTicketCode)
      ? "PAPERBOOK"
      : "COMMITTEE_BOOTH";
  const [channel, setChannel] = useState<"COMMITTEE_BOOTH" | "PAPERBOOK">(
    normalizedInitialChannel === "PAPERBOOK" && !canPaperBook
      ? "COMMITTEE_BOOTH"
      : normalizedInitialChannel
  );
  const [members, setMembers] = useState<AssistedMemberDraft[]>(() => {
    const first = createDraft();
    if (initialTicketCode) {
      first.paper_serial = initialTicketCode.toUpperCase();
    }
    return [first];
  });
  const [scanModalMemberIdx, setScanModalMemberIdx] = useState<number | null>(null);
  const [clientRequestId, setClientRequestId] = useState<string>(() =>
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `adm-${Date.now()}`
  );
  const [masterMethods, setMasterMethods] = useState<PaymentMethodMasterRecord[]>([]);
  const [bookWithoutPayment, setBookWithoutPayment] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [amountInput, setAmountInput] = useState("");
  const [amountTouched, setAmountTouched] = useState(false);
  const [trxId, setTrxId] = useState("");
  const [senderPhone, setSenderPhone] = useState("");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<AdminRegistrationRecord | null>(null);

  useEffect(() => {
    fetch("/api/v1/payment-methods")
      .then((r) => r.json())
      .then((d) => {
        setMasterMethods(
          ((d?.payment_methods || []) as PaymentMethodMasterRecord[]).filter(
            (m) => m.is_active
          )
        );
      })
      .catch(() => null);
  }, []);

  const totalFee = useMemo(
    () =>
      calculateFamilyTotal(
        members.map((m) => m.age_category_code),
        feeTiers
      ),
    [members, feeTiers]
  );

  const effectiveAmount = !canEnterPayment || bookWithoutPayment
    ? "0"
    : amountTouched
      ? amountInput
      : String(totalFee);

  function updateMember(index: number, patch: Partial<AssistedMemberDraft>) {
    setMembers((prev) =>
      prev.map((m, i) => (i === index ? { ...m, ...patch } : m))
    );
  }

  function handleAgeChange(index: number, raw: string) {
    const normalized = normalizeDigits(raw).replace(/[^0-9]/g, "");
    if (!normalized) {
      updateMember(index, { ageInput: "" });
      return;
    }
    const ageNum = Number.parseInt(normalized, 10);
    const res = resolveAgeCategory(ageNum, feeTiers, true);
    updateMember(index, {
      ageInput: normalized,
      age_category_code: res.matchedTier
        ? res.matchedTier.code
        : members[index].age_category_code,
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const parsedAmount =
        totalFee === 0
          ? 0
          : Number.parseInt(
              normalizeDigits(effectiveAmount).replace(/[^0-9]/g, "") || "0",
              10
            );

      const preferredSeqs =
        channel === "PAPERBOOK"
          ? members
              .map((m) => {
                const cleaned = normalizeDigits(m.paper_serial)
                  .trim()
                  .toUpperCase()
                  .replace(/^SSDUP-?/i, "");
                return Number.parseInt(cleaned.replace(/[^0-9]/g, "") || "0", 10);
              })
              .filter((n) => n > 0)
          : undefined;

      const res = await fetch("/api/v1/admin/registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_request_id: clientRequestId,
          channel,
          building_id: selectedBuildingId || null,
          custom_building_name: customBuildingName.trim(),
          preferred_ticket_seqs:
            preferredSeqs && preferredSeqs.length > 0 ? preferredSeqs : undefined,
          members: members.map((m) => ({
            name: m.name.trim(),
            age: m.ageInput
              ? Number.parseInt(normalizeDigits(m.ageInput), 10)
              : null,
            age_category_code: m.age_category_code,
            food_preference: m.food_preference,
            phone: normalizeBdPhone(m.phone),
            address: m.address.trim(),
            tshirt_size: m.tshirt_size,
          })),
          payment: {
            method: paymentMethod,
            amount: parsedAmount,
            sender_phone: senderPhone ? normalizeBdPhone(senderPhone) : "",
            trx_id: trxId,
            notes,
          },
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data?.message_bn || "নিবন্ধন সম্পন্ন করা যায়নি।");
        return;
      }
      setCreated(data.registration as AdminRegistrationRecord);
      setSelectedBuildingId("");
      setCustomBuildingName("");
      setMembers([createDraft()]);
      setAmountTouched(false);
      setAmountInput("");
      setTrxId("");
      setSenderPhone("");
      setNotes("");
      setClientRequestId(
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `adm-${Date.now()}`
      );
    } catch {
      setError("নেটওয়ার্ক সমস্যা হয়েছে।");
    } finally {
      setSubmitting(false);
    }
  }

  if (created) {
    return (
      <div className="rounded-2xl border border-emerald-300 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2 text-emerald-700">
          <CheckCircle2 className="h-6 w-6" />
          <h2 className="text-lg font-bold">
            কমিটি-সহায়তায় নিবন্ধন সম্পন্ন হয়েছে!
          </h2>
        </div>
        <p className="mt-2 text-sm text-slate-700">
          Booking ID:{" "}
          <strong className="font-mono text-[#286B50]">
            {created.tracking_code}
          </strong>{" "}
          • অবস্থা:{" "}
          <strong>
            {getBookingStatusLabelBn(created.booking_status)}
          </strong>{" "}
          • মোট ফি: {formatBdt(created.total_amount, true)} • জমা:{" "}
          {formatBdt(created.paid_amount)} • বকেয়া:{" "}
          {formatBdt(created.due_amount)}
        </p>
        {created.payment_deadline_at && created.due_amount > 0 && (
          <p className="mt-1 text-xs font-bold text-amber-800">
            ৪৮ ঘণ্টা পেমেন্টের শেষ সময়:{" "}
            {formatDhakaDateTimeBn(created.payment_deadline_at)}
          </p>
        )}
        <div className="mt-3 space-y-1.5">
          {created.participants.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between rounded-xl bg-[#FFFDF7] px-3 py-2 text-xs"
            >
              <span className="font-bold">{p.name}</span>
              <span className="rounded-md bg-[#286B50] px-2.5 py-0.5 font-mono font-bold text-white">
                {p.ticket_code || `#${formatSerialBn(p.ticket_serial)}`}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCreated(null)}
            className="min-h-[44px] rounded-xl bg-[#1E3A8A] px-4 text-sm font-bold text-white"
          >
            আরেকটি নিবন্ধন করুন
          </button>
          <Link
            href="/admin/registrations"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700"
          >
            নিবন্ধন তালিকায় দেখুন
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {buildings.length > 0 && (
        <div className="rounded-2xl border border-[#78A98B]/50 bg-white p-4 shadow-sm">
          <BuildingSelect
            buildings={buildings}
            selectedBuildingId={selectedBuildingId}
            customBuildingName={customBuildingName}
            onSelectBuilding={setSelectedBuildingId}
            onChangeCustomName={setCustomBuildingName}
            required={false}
          />
        </div>
      )}

      {/* Channel Selector (Unified Options: A = Committee Booth E-Ticket, B = Paperbook / QR Sticker) */}
      <div className="rounded-2xl border border-[#286B50]/20 bg-white p-4 shadow-sm">
        <p className="mb-2 text-sm font-bold text-[#286B50]">
          নিবন্ধন ও টিকিট চ্যানেল (সেন্ট্রাল ৫০০ টিকিট পুল: SSDUP-0001–0500)
        </p>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setChannel("COMMITTEE_BOOTH")}
            className={`flex min-h-[56px] flex-col items-start justify-center rounded-xl border-2 px-3.5 py-2 text-left text-xs font-bold sm:text-sm ${
              channel === "COMMITTEE_BOOTH"
                ? "border-[#286B50] bg-[#286B50] text-white"
                : "border-slate-200 bg-[#FFF8E9]/50 text-[#26352D]"
            }`}
          >
            <span>অপশন ক: ডিজিটাল বুথ নিবন্ধন (E-Ticket)</span>
            <span className={`text-[11px] font-normal ${channel === "COMMITTEE_BOOTH" ? "text-[#DFF0E3]" : "text-slate-600"}`}>
              সেন্ট্রাল পুল থেকে স্বয়ংক্রিয় Ticket ID ও QR বরাদ্দ
            </span>
          </button>
          {canPaperBook && (
            <button
              type="button"
              onClick={() => setChannel("PAPERBOOK")}
              className={`flex min-h-[56px] flex-col items-start justify-center rounded-xl border-2 px-3.5 py-2 text-left text-xs font-bold sm:text-sm ${
                channel === "PAPERBOOK"
                  ? "border-[#286B50] bg-[#286B50] text-white"
                  : "border-slate-200 bg-[#FFF8E9]/50 text-[#26352D]"
              }`}
            >
              <span>অপশন খ: পেপার বুক / QR স্টিকার টিকিট</span>
              <span className={`text-[11px] font-normal ${channel === "PAPERBOOK" ? "text-[#DFF0E3]" : "text-slate-600"}`}>
                ফিজিক্যাল QR স্টিকার / Ticket ID (SSDUP-0001..0500) যুক্ত করুন
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Members */}
      {members.map((m, idx) => (
        <div
          key={m.localId}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h2 className="text-sm font-bold text-[#1E3A8A]">
              সদস্য {toBengaliDigits(idx + 1)}
            </h2>
            {idx > 0 && (
              <button
                type="button"
                onClick={() =>
                  setMembers((prev) => prev.filter((_, i) => i !== idx))
                }
                className="inline-flex min-h-[44px] items-center gap-1 text-xs font-bold text-red-600"
              >
                <Trash2 className="h-4 w-4" />
                <span>মুছুন</span>
              </button>
            )}
          </div>

          {channel === "PAPERBOOK" && (
            <div>
              <label className="mb-1 block text-xs font-bold text-[#286B50]">
                প্রি-প্রিন্টেড Ticket ID / QR স্টিকার নম্বর (১–৫০০, যেমন: SSDUP-0015 বা 15) *
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  required
                  value={m.paper_serial}
                  onChange={(e) =>
                    updateMember(idx, { paper_serial: e.target.value })
                  }
                  placeholder="SSDUP-0015 অথবা 15"
                  className="min-h-[44px] flex-1 rounded-xl border border-amber-400 bg-amber-50/40 px-3 font-mono text-base font-bold uppercase"
                />
                <button
                  type="button"
                  onClick={() => setScanModalMemberIdx(idx)}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#286B50] px-3.5 text-xs font-bold text-white shadow-xs hover:bg-[#1E533E]"
                >
                  <QrCode className="h-4 w-4" />
                  <span>QR স্ক্যান ও যাচাই</span>
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={m.name}
              onChange={(e) => updateMember(idx, { name: e.target.value })}
              placeholder="অংশগ্রহণকারীর নাম *"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <input
              type="text"
              inputMode="numeric"
              value={m.ageInput}
              onChange={(e) => handleAgeChange(idx, e.target.value)}
              placeholder="বয়স (যেমন: ২৫)"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            {feeTiers.map((t) => (
              <button
                key={t.code}
                type="button"
                onClick={() =>
                  updateMember(idx, { age_category_code: t.code })
                }
                className={`min-h-[48px] rounded-xl border px-2 text-xs font-bold ${
                  m.age_category_code === t.code
                    ? "border-[#1E3A8A] bg-[#1E3A8A] text-white"
                    : "border-slate-300 bg-[#FFFDF7] text-slate-800"
                }`}
              >
                {t.label_bn} ({formatBdt(t.fee_amount, true)})
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(["আমিষ", "নিরামিষ"] as FoodPreference[]).map((pref) => (
              <button
                key={pref}
                type="button"
                onClick={() => updateMember(idx, { food_preference: pref })}
                className={`min-h-[44px] rounded-xl border text-xs font-bold ${
                  m.food_preference === pref
                    ? "border-[#1E3A8A] bg-[#1E3A8A] text-white"
                    : "border-slate-300 bg-white text-slate-700"
                }`}
              >
                {pref}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="tel"
              required
              value={m.phone}
              onChange={(e) => updateMember(idx, { phone: e.target.value })}
              placeholder="মোবাইল নম্বর (017...) *"
              className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
            />
            <select
              value={m.tshirt_size}
              onChange={(e) =>
                updateMember(idx, { tshirt_size: e.target.value as TShirtSize })
              }
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base"
            >
              <option value="NONE">টি-শার্ট: প্রযোজ্য নয়</option>
              <option value="S">S</option>
              <option value="M">M</option>
              <option value="L">L</option>
              <option value="XL">XL</option>
              <option value="XXL">XXL</option>
            </select>
          </div>

          <input
            type="text"
            required
            value={m.address}
            onChange={(e) => updateMember(idx, { address: e.target.value })}
            placeholder="ঠিকানা *"
            className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-base"
          />
        </div>
      ))}

      <button
        type="button"
        onClick={() =>
          setMembers((prev) => [
            ...prev,
            createDraft(prev[0]?.phone || "", prev[0]?.address || ""),
          ])
        }
        className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#1E3A8A]/40 bg-blue-50/40 text-sm font-bold text-[#1E3A8A]"
      >
        <Plus className="h-4 w-4" />
        <span>নতুন সদস্য যোগ করুন</span>
      </button>

      {/* Payment Box */}
      <div className="space-y-3 rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold text-[#1E3A8A]">মোট পরিবার ফি</span>
          <span className="text-xl font-bold text-[#B91C1C]">
            {formatBdt(totalFee, true)}
          </span>
        </div>

        {totalFee > 0 && canEnterPayment && (
          <div className="space-y-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-amber-300 bg-[#FFF8E9] px-3 py-2 text-xs font-bold text-amber-950">
              <input
                type="checkbox"
                checked={bookWithoutPayment}
                onChange={(e) => setBookWithoutPayment(e.target.checked)}
                className="h-4 w-4 accent-[#286B50]"
              />
              <span>পেমেন্ট ছাড়া বুকিং করুন (Book Without Payment — ৪৮ ঘণ্টার জন্য সংরক্ষিত থাকবে)</span>
            </label>

            {!bookWithoutPayment && (
              <div className="space-y-2">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base"
                  >
                    {(masterMethods.length > 0
                      ? masterMethods
                      : [
                          { code: "CASH", name_bn: "ক্যাশ (Cash)" },
                          { code: "BKASH", name_bn: "বিকাশ (bKash — 01728837907)" },
                        ]
                    ).map((pm) => (
                      <option key={pm.code} value={pm.code}>
                        {pm.name_bn}
                        {"receiving_account_number" in pm && pm.receiving_account_number
                          ? ` (${pm.receiving_account_number})`
                          : ""}
                      </option>
                    ))}
                  </select>

                  <input
                    type="text"
                    inputMode="numeric"
                    value={effectiveAmount}
                    onChange={(e) => {
                      setAmountTouched(true);
                      setAmountInput(e.target.value);
                    }}
                    placeholder="জমা টাকার পরিমাণ"
                    className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
                  />

                  {paymentMethod !== "CASH" && paymentMethod !== "SPONSORED" ? (
                    <input
                      type="text"
                      required
                      value={trxId}
                      onChange={(e) => setTrxId(e.target.value)}
                      placeholder="TrxID *"
                      className="min-h-[44px] rounded-xl border border-slate-300 px-3 font-mono text-base uppercase"
                    />
                  ) : (
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="মন্তব্য (ঐচ্ছিক)"
                      className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-base"
                    />
                  )}
                </div>

                {paymentMethod !== "CASH" && paymentMethod !== "SPONSORED" && (
                  <input
                    type="tel"
                    required
                    value={senderPhone}
                    onChange={(e) => setSenderPhone(e.target.value)}
                    placeholder="প্রেরকের মোবাইল নম্বর (017XXXXXXXX) *"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-base sm:w-1/2"
                  />
                )}
              </div>
            )}
          </div>
        )}
        {totalFee > 0 && !canEnterPayment && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
            পেমেন্ট গ্রহণ/যাচাই অর্থ বা হিসাব ইউজার সম্পন্ন করবেন — এই নিবন্ধনটি বকেয়া (RESERVED) হিসেবে সংরক্ষিত হবে।
          </p>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-800"
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#B91C1C] px-6 text-base font-bold text-white shadow-sm hover:bg-[#991B1B] disabled:opacity-60"
      >
        {submitting ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>সংরক্ষণ হচ্ছে...</span>
          </>
        ) : (
          <>
            <UserPlus className="h-5 w-5" />
            <span>নিবন্ধন সংরক্ষণ করুন</span>
          </>
        )}
      </button>

      <AdminQrScannerModal
        open={scanModalMemberIdx !== null}
        onClose={() => setScanModalMemberIdx(null)}
        confirmAvailableLabelBn="এই Ticket ID যুক্ত করুন"
        onSelectAvailable={(scan) => {
          if (scanModalMemberIdx !== null && scan.ticket_code) {
            updateMember(scanModalMemberIdx, { paper_serial: scan.ticket_code });
            setChannel("PAPERBOOK");
          }
          setScanModalMemberIdx(null);
        }}
      />
    </form>
  );
}
