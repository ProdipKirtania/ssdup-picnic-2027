"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Ticket,
  Trash2,
  Users,
} from "lucide-react";
import { BuildingSelect } from "@/components/BuildingSelect";
import { DigitalTicketCard } from "@/components/DigitalTicketCard";
import { ParticipantPhotoCapture } from "@/components/ParticipantPhotoCapture";
import { PersonalizedGreetingCard } from "@/components/PersonalizedGreetingCard";
import {
  formatBdt,
  getPaymentMethodLabelBn,
  getPaymentStatusLabelBn,
  getRegistrationStatusLabelBn,
  isValidBdPhone,
  normalizeBdPhone,
  normalizeDigits,
  toBengaliDigits,
} from "@/lib/bengali";
import { calculateFamilyTotal, resolveAgeCategory } from "@/lib/fee";
import { downloadDigitalTicketPdf } from "@/lib/ticket-pdf";
import { buildTicketPublicPath } from "@/lib/ticket-url";
import type {
  BuildingOption,
  FeeTier,
  FoodPreference,
  PaymentMethod,
  PublicEventSettings,
  RegistrationResponse,
  TShirtSize,
} from "@/types/picnic";

interface MemberDraft {
  localId: string;
  name: string;
  ageInput: string;
  age_category_code: string;
  food_preference: FoodPreference;
  phone: string;
  address: string;
  tshirt_size: TShirtSize;
  special_needs: string;
  remarks: string;
  photo_url: string | null;
  showExtra: boolean;
}

interface RegistrationFormProps {
  logoSrc: string;
  organizerName: string;
  helplinePhone: string;
  eventSlug: string;
  eventTitle: string;
  eventDate: string;
  venue: string;
  registrationOpen: boolean;
  remainingOnlineSerials: number;
  settings: PublicEventSettings;
  feeTiers: FeeTier[];
  buildings?: BuildingOption[];
}

const DRAFT_STORAGE_KEY = "ssdup_picnic_reg_draft_v1";

function makeClientId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function createEmptyMember(phone = "", address = ""): MemberDraft {
  return {
    localId: makeClientId(),
    name: "",
    ageInput: "",
    age_category_code: "",
    food_preference: "আমিষ",
    phone,
    address,
    tshirt_size: "NONE",
    special_needs: "",
    remarks: "",
    photo_url: null,
    showExtra: false,
  };
}

export function RegistrationForm({
  logoSrc,
  organizerName,
  helplinePhone,
  eventSlug,
  eventTitle,
  eventDate,
  venue,
  registrationOpen,
  remainingOnlineSerials,
  settings,
  feeTiers,
  buildings = [],
}: RegistrationFormProps) {
  const [selectedBuildingId, setSelectedBuildingId] = useState("");
  const [customBuildingName, setCustomBuildingName] = useState("");
  const [members, setMembers] = useState<MemberDraft[]>([createEmptyMember()]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("BKASH_PRA");
  const [senderPhone, setSenderPhone] = useState("");
  const [trxId, setTrxId] = useState("");
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paymentReference, setPaymentReference] = useState("");
  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [uploadingScreenshot, setUploadingScreenshot] = useState(false);
  const [amountInput, setAmountInput] = useState("");
  const [amountEditedManually, setAmountEditedManually] = useState(false);

  const [clientRequestId, setClientRequestId] = useState<string>("");
  const [hasSavedDraft, setHasSavedDraft] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);

  const [duplicatePhoneFound, setDuplicatePhoneFound] = useState(false);
  const [confirmDuplicateSubmit, setConfirmDuplicateSubmit] = useState(false);
  const [copiedBkash, setCopiedBkash] = useState(false);
  const [copiedTracking, setCopiedTracking] = useState(false);

  const [step, setStep] = useState<"form" | "preview" | "success">("form");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [confirmation, setConfirmation] = useState<RegistrationResponse | null>(
    null
  );

  const tierMap = useMemo(
    () => new Map(feeTiers.map((tier) => [tier.code, tier])),
    [feeTiers]
  );

  const totalFee = useMemo(
    () =>
      calculateFamilyTotal(
        members.map((m) => m.age_category_code),
        feeTiers
      ),
    [members, feeTiers]
  );

  // Initialize client request ID & restore draft from localStorage
  useEffect(() => {
    setClientRequestId(makeClientId());
    try {
      const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          selectedBuildingId?: string;
          customBuildingName?: string;
          members?: MemberDraft[];
          paymentMethod?: PaymentMethod;
          senderPhone?: string;
          trxId?: string;
        };
        if (
          Array.isArray(parsed.members) &&
          parsed.members.length > 0 &&
          (parsed.selectedBuildingId ||
            parsed.members.some(
              (m) => m.name.trim() || m.phone.trim() || m.address.trim()
            ))
        ) {
          if (parsed.selectedBuildingId) {
            setSelectedBuildingId(parsed.selectedBuildingId);
          }
          if (parsed.customBuildingName) {
            setCustomBuildingName(parsed.customBuildingName);
          }
          setMembers(parsed.members);
          if (parsed.paymentMethod) setPaymentMethod(parsed.paymentMethod);
          if (parsed.senderPhone) setSenderPhone(parsed.senderPhone);
          if (parsed.trxId) setTrxId(parsed.trxId);
          setHasSavedDraft(true);
        }
      }
    } catch {
      // Ignore storage errors
    } finally {
      setDraftLoaded(true);
    }
  }, []);

  // Auto-save draft while editing
  useEffect(() => {
    if (!draftLoaded || step === "success") return;
    try {
      localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          selectedBuildingId,
          customBuildingName,
          members,
          paymentMethod,
          senderPhone,
          trxId,
        })
      );
    } catch {
      // Ignore quota errors
    }
  }, [
    selectedBuildingId,
    customBuildingName,
    members,
    paymentMethod,
    senderPhone,
    trxId,
    draftLoaded,
    step,
  ]);

  // Keep payment amount synced to calculated total unless user manually changed it
  useEffect(() => {
    if (!amountEditedManually) {
      setAmountInput(String(totalFee));
    }
  }, [totalFee, amountEditedManually]);

  // Duplicate phone check on primary member phone
  const primaryNormalizedPhone = normalizeBdPhone(members[0]?.phone || "");
  useEffect(() => {
    if (!isValidBdPhone(primaryNormalizedPhone)) {
      setDuplicatePhoneFound(false);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/v1/registrations/check-duplicate?phone=${encodeURIComponent(
            primaryNormalizedPhone
          )}`
        );
        if (!res.ok) return;
        const data = (await res.json()) as { hasDuplicate?: boolean };
        if (!cancelled) {
          setDuplicatePhoneFound(Boolean(data.hasDuplicate));
        }
      } catch {
        // Non-blocking warning check
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [primaryNormalizedPhone]);

  function updateMember(index: number, patch: Partial<MemberDraft>) {
    setMembers((prev) =>
      prev.map((member, i) => (i === index ? { ...member, ...patch } : member))
    );
  }

  function handleAgeInputChange(index: number, raw: string) {
    const normalized = normalizeDigits(raw).replace(/[^0-9]/g, "");
    if (!normalized) {
      updateMember(index, { ageInput: "" });
      return;
    }
    const parsedAge = Number.parseInt(normalized, 10);
    const resolution = resolveAgeCategory(
      parsedAge,
      feeTiers,
      settings.age_boundaries_approved
    );

    if (resolution.matchedTier) {
      updateMember(index, {
        ageInput: normalized,
        age_category_code: resolution.matchedTier.code,
      });
    } else if (resolution.isAmbiguousBoundary) {
      // Clear auto-selection if current choice isn't in valid candidates so user explicitly chooses
      const currentCode = members[index].age_category_code;
      const keepCode = resolution.candidateCodes.includes(currentCode)
        ? currentCode
        : "";
      updateMember(index, {
        ageInput: normalized,
        age_category_code: keepCode,
      });
    } else {
      updateMember(index, { ageInput: normalized });
    }
  }

  function handleAddFamilyMember() {
    const first = members[0];
    setMembers((prev) => [
      ...prev,
      createEmptyMember(first?.phone || "", first?.address || ""),
    ]);
  }

  function handleRemoveMember(index: number) {
    if (members.length <= 1 || index === 0) return;
    setMembers((prev) => prev.filter((_, i) => i !== index));
  }

  function handleClearDraft() {
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Ignore
    }
    setSelectedBuildingId("");
    setCustomBuildingName("");
    setMembers([createEmptyMember()]);
    setPaymentMethod("BKASH_PRA");
    setSenderPhone("");
    setTrxId("");
    setAmountEditedManually(false);
    setHasSavedDraft(false);
    setFieldErrors({});
    setFormError(null);
  }

  const selectedBuildingObj = useMemo(
    () => buildings.find((b) => b.id === selectedBuildingId) || null,
    [buildings, selectedBuildingId]
  );

  const selectedBuildingDisplay = useMemo(() => {
    if (!selectedBuildingObj) return "";
    if (selectedBuildingObj.is_other) {
      const custom = customBuildingName.trim();
      return custom
        ? `${selectedBuildingObj.name_bn} — ${custom}`
        : selectedBuildingObj.name_bn;
    }
    return selectedBuildingObj.name_bn;
  }, [selectedBuildingObj, customBuildingName]);

  function validateForm(): boolean {
    const errors: Record<string, string> = {};

    if (buildings.length > 0) {
      if (!selectedBuildingObj) {
        errors.building_id = "বিল্ডিং / বাসার নাম নির্বাচন করুন।";
      } else if (
        selectedBuildingObj.is_other &&
        customBuildingName.trim().length < 2
      ) {
        errors.custom_building_name =
          "\"অন্যান্য\" নির্বাচন করলে বিল্ডিং / বাসার নাম লিখুন।";
      }
    }

    members.forEach((m, idx) => {
      if (m.name.trim().length < 2) {
        errors[`member_${idx}_name`] = "অংশগ্রহণকারীর পূর্ণ নাম লিখুন (কমপক্ষে ২ অক্ষর)।";
      }

      if (m.ageInput.trim()) {
        const ageNum = Number.parseInt(normalizeDigits(m.ageInput), 10);
        if (Number.isNaN(ageNum) || ageNum < 0 || ageNum > 120) {
          errors[`member_${idx}_age`] = "সঠিক বয়স লিখুন (০ থেকে ১২০)।";
        }
      }

      if (!m.age_category_code || !tierMap.has(m.age_category_code)) {
        errors[`member_${idx}_category`] = "বয়স অনুযায়ী ফি ক্যাটাগরি নির্বাচন করুন।";
      }

      if (!isValidBdPhone(m.phone)) {
        errors[`member_${idx}_phone`] =
          "সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।";
      }

      if (m.address.trim().length < 3) {
        errors[`member_${idx}_address`] = "বিস্তারিত ঠিকানা লিখুন।";
      }
    });

    const isDigital =
      totalFee > 0 &&
      (paymentMethod === "BKASH_PRA" ||
        paymentMethod === "NAGAD" ||
        paymentMethod === "ROCKET" ||
        paymentMethod === "BANK");

    if (isDigital) {
      if (!isValidBdPhone(senderPhone)) {
        errors.payment_sender_phone =
          "যে মোবাইল নম্বর থেকে টাকা পাঠানো হয়েছে সেটি সঠিকভাবে লিখুন।";
      }
      const cleanTrx = normalizeDigits(trxId).trim();
      if (cleanTrx.length < 4) {
        errors.payment_trx_id = "সঠিক ট্রানজেকশন আইডি (TrxID) লিখুন।";
      }
      const amt = Number.parseInt(normalizeDigits(amountInput) || "0", 10);
      if (Number.isNaN(amt) || amt <= 0) {
        errors.payment_amount = "প্রদত্ত টাকার পরিমাণ সঠিকভাবে লিখুন।";
      }
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setFormError("অনুগ্রহ করে লাল চিহ্নিত ঘরগুলো সঠিকভাবে পূরণ করুন।");
      return false;
    }

    setFormError(null);
    return true;
  }

  function handleProceedToPreview(e: React.FormEvent) {
    e.preventDefault();
    if (!validateForm()) return;
    setStep("preview");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleFinalSubmit(forceAllowDuplicate = false) {
    if (submitting) return;
    setSubmitting(true);
    setFormError(null);

    const parsedAmount =
      totalFee === 0 || paymentMethod === "CASH"
        ? 0
        : Number.parseInt(normalizeDigits(amountInput) || "0", 10);

    try {
      const response = await fetch("/api/v1/registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event_slug: eventSlug,
          client_request_id: clientRequestId || makeClientId(),
          allow_duplicate_phone: forceAllowDuplicate || confirmDuplicateSubmit,
          building_id: selectedBuildingId || null,
          custom_building_name: customBuildingName.trim(),
          members: members.map((m) => ({
            name: m.name.trim(),
            age: m.ageInput.trim()
              ? Number.parseInt(normalizeDigits(m.ageInput), 10)
              : null,
            age_category_code: m.age_category_code,
            food_preference: m.food_preference,
            phone: normalizeBdPhone(m.phone),
            address: m.address.trim(),
            tshirt_size: m.tshirt_size,
            special_needs: m.special_needs.trim(),
            remarks: m.remarks.trim(),
            photo_url: m.photo_url || null,
          })),
          payment: {
            method: totalFee === 0 ? "CASH" : paymentMethod,
            amount: parsedAmount,
            sender_phone:
              totalFee > 0 && paymentMethod !== "CASH"
                ? normalizeBdPhone(senderPhone)
                : "",
            trx_id:
              totalFee > 0 && paymentMethod !== "CASH"
                ? normalizeDigits(trxId).trim().toUpperCase()
                : "",
            payment_date: paymentDate || undefined,
            payment_reference: paymentReference.trim(),
            screenshot_url:
              totalFee > 0 && paymentMethod !== "CASH" ? screenshotUrl : null,
          },
        }),
      });

      const data = await response.json();

      if (response.status === 409 && data?.requires_confirmation) {
        setConfirmDuplicateSubmit(true);
        setFormError(data.message_bn);
        setSubmitting(false);
        return;
      }

      if (!response.ok) {
        setFormError(
          data?.message_bn || "নিবন্ধন জমা দিতে সমস্যা হয়েছে। আবার চেষ্টা করুন।"
        );
        setSubmitting(false);
        return;
      }

      try {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // Ignore
      }

      setConfirmation(data as RegistrationResponse);
      setStep("success");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setFormError(
        "ইন্টারনেট সংযোগে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।"
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyBkash() {
    try {
      await navigator.clipboard.writeText(
        settings.bkash_pra_number.replace(/[^0-9]/g, "")
      );
      setCopiedBkash(true);
      setTimeout(() => setCopiedBkash(false), 2000);
    } catch {
      // Ignore
    }
  }

  async function handleCopyTracking(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedTracking(true);
      setTimeout(() => setCopiedTracking(false), 2000);
    } catch {
      // Ignore
    }
  }

  function handleStartNew() {
    handleClearDraft();
    setConfirmation(null);
    setConfirmDuplicateSubmit(false);
    setClientRequestId(makeClientId());
    setStep("form");
  }

  if (!registrationOpen || remainingOnlineSerials <= 0) {
    return (
      <div className="rounded-2xl border border-red-200 bg-white p-6 text-center shadow-xs">
        <AlertTriangle className="mx-auto h-10 w-10 text-[#B91C1C]" />
        <h2 className="mt-3 text-xl font-bold text-[#1E3A8A]">
          অনলাইন নিবন্ধন বর্তমানে বন্ধ রয়েছে
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          অনুগ্রহ করে বিস্তারিত জানতে আয়োজক কমিটির হেল্পলাইনে যোগাযোগ করুন।
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#1E3A8A] px-5 text-sm font-bold text-white"
        >
          মূল পাতায় ফিরে যান
        </Link>
      </div>
    );
  }

  // SUCCESS SCREEN
  if (step === "success" && confirmation) {
    const isPaidOrFree =
      confirmation.payment_status === "PAID" ||
      confirmation.payment_status === "FREE";
    const isConfirmedAssigned =
      isPaidOrFree &&
      confirmation.participants.every(
        (p) => p.ticket_inventory_status !== "RESERVED"
      );
    const assignedTicketIds = isConfirmedAssigned
      ? confirmation.participants.map(
          (p) => p.ticket_code || `SSDUP-${String(p.ticket_serial).padStart(4, "0")}`
        )
      : [];

    return (
      <div className="space-y-5">
        {/* Personalized Greeting & Countdown (Adapts to Confirmed vs Pending) */}
        <PersonalizedGreetingCard
          state={isConfirmedAssigned ? "REGISTRATION_CONFIRMED" : "REGISTRATION_PENDING"}
          isFamily={confirmation.participants.length > 1}
          ticketIds={assignedTicketIds}
          referenceCode={confirmation.tracking_code}
          eventDateBn={eventDate}
          venueBn={venue}
        />

        <div className="rounded-2xl border border-emerald-300 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col items-center text-center">
            <div
              className={`flex h-14 w-14 items-center justify-center rounded-full ${
                isConfirmedAssigned
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="mt-3 text-xl font-bold text-[#286B50] sm:text-2xl">
              {isConfirmedAssigned
                ? confirmation.participants.length === 1
                  ? "নিবন্ধন ও টিকিট বরাদ্দ সম্পন্ন হয়েছে!"
                  : "পরিবার নিবন্ধন ও টিকিট বরাদ্দ সম্পন্ন হয়েছে!"
                : "নিবন্ধন জমা হয়েছে — টিকিট বরাদ্দ অপেক্ষমাণ (Ticket Assignment Pending)"}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {eventTitle} • {eventDate}
            </p>

            {/* Primary Ticket IDs Box (when assigned) OR Order Reference Box (when pending) */}
            {isConfirmedAssigned ? (
              <div className="mt-5 w-full rounded-2xl border-2 border-[#286B50]/35 bg-[#DFF0E3]/55 p-4">
                <p className="text-xs font-bold text-[#286B50]">
                  আপনার বরাদ্দকৃত Ticket ID
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                  {assignedTicketIds.map((tid) => (
                    <button
                      key={tid}
                      type="button"
                      onClick={() => handleCopyTracking(tid)}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#286B50] px-3.5 font-mono text-base font-bold text-white shadow-xs hover:bg-[#1E533E]"
                    >
                      <span>{tid}</span>
                      {copiedTracking ? (
                        <Check className="h-4 w-4 text-[#F5C65D]" />
                      ) : (
                        <Copy className="h-4 w-4 text-[#F5C65D]" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mt-5 w-full rounded-2xl border-2 border-dashed border-amber-400 bg-amber-50/70 p-4">
                <p className="text-xs font-bold text-amber-900">
                  রেজিস্ট্রেশন রেফারেন্স (পেমেন্ট যাচাই শেষে Ticket ID সক্রিয় হবে)
                </p>
                <div className="mt-1.5 flex items-center justify-center gap-2">
                  <span className="font-mono text-xl font-bold tracking-wider text-[#1E3A8A]">
                    {confirmation.tracking_code}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyTracking(confirmation.tracking_code)}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-amber-300 bg-white px-3 text-xs font-bold text-[#1E3A8A]"
                  >
                    {copiedTracking ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-600" />
                        <span>কপি হয়েছে</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        <span>কপি</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Status Badges */}
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {confirmation.building_name_bn && (
                <span className="rounded-full bg-[#DFF0E3] px-3.5 py-1.5 text-xs font-bold text-[#286B50]">
                  বিল্ডিং: {confirmation.building_name_bn}
                </span>
              )}
              <span className="rounded-full bg-blue-50 px-3.5 py-1.5 text-xs font-bold text-[#1E3A8A]">
                নিবন্ধন অবস্থা:{" "}
                {getRegistrationStatusLabelBn(confirmation.registration_status)}
              </span>
              <span className="rounded-full bg-amber-50 px-3.5 py-1.5 text-xs font-bold text-[#D97706]">
                পেমেন্ট অবস্থা:{" "}
                {getPaymentStatusLabelBn(confirmation.payment_status)}
              </span>
              <span className="rounded-full bg-red-50 px-3.5 py-1.5 text-xs font-bold text-[#B91C1C]">
                মোট ফি: {formatBdt(confirmation.total_amount, true)}
              </span>
            </div>
          </div>

          {/* Participant Ticket Summary Table */}
          <div className="mt-6 border-t border-slate-100 pt-5">
            <h3 className="flex items-center gap-2 text-base font-bold text-[#286B50]">
              <Ticket className="h-5 w-5 text-[#D97706]" />
              <span>অংশগ্রহণকারী ও টিকিট সারসংক্ষেপ</span>
            </h3>

            <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[520px] text-left text-xs sm:text-sm">
                <thead className="bg-[#DFF0E3]/65 text-[#286B50]">
                  <tr>
                    <th className="px-3 py-2.5 font-bold">Participant</th>
                    <th className="px-3 py-2.5 font-bold">Ticket ID</th>
                    <th className="px-3 py-2.5 font-bold">QR Code</th>
                    <th className="px-3 py-2.5 font-bold">Status</th>
                    <th className="px-3 py-2.5 font-bold text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {confirmation.participants.map((p) => {
                    const tid =
                      p.ticket_code ||
                      `SSDUP-${String(p.ticket_serial).padStart(4, "0")}`;
                    const itemConfirmed =
                      isPaidOrFree && p.ticket_inventory_status !== "RESERVED";
                    return (
                      <tr key={p.id}>
                        <td className="px-3 py-2.5 font-bold text-slate-900">
                          {p.name}
                          <p className="text-[11px] font-normal text-slate-500">
                            {p.age_category_label_bn} • {formatBdt(p.fee_snapshot, true)}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 font-mono font-bold text-[#286B50]">
                          {itemConfirmed ? tid : "অপেক্ষমাণ (Pending)"}
                        </td>
                        <td className="px-3 py-2.5">
                          {itemConfirmed && p.qr_token ? "Unique QR" : "যাচাইয়ের পর"}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              itemConfirmed
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-900"
                            }`}
                          >
                            {itemConfirmed ? "Assigned" : "Pending"}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {itemConfirmed && p.qr_token ? (
                            <div className="inline-flex flex-wrap justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleCopyTracking(tid)}
                                className="rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                              >
                                Copy ID
                              </button>
                              <Link
                                href={buildTicketPublicPath(p.qr_token)}
                                className="rounded-lg bg-[#286B50] px-2 py-1 text-[11px] font-bold text-white"
                              >
                                View
                              </Link>
                              <button
                                type="button"
                                onClick={() =>
                                  downloadDigitalTicketPdf({
                                    logoSrc,
                                    eventTitle,
                                    organizerName,
                                    eventDate,
                                    venue,
                                    helplinePhone,
                                    trackingCode: tid,
                                    ticketSerial: p.ticket_serial,
                                    ticketCode: tid,
                                    name: p.name,
                                    ageCategoryLabelBn: p.age_category_label_bn,
                                    feeSnapshot: p.fee_snapshot,
                                    foodPreference: p.food_preference,
                                    tshirtSize: p.tshirt_size,
                                    registrationStatus: confirmation.registration_status,
                                    paymentStatus: confirmation.payment_status,
                                    dueAmount: confirmation.total_amount,
                                    qrToken: p.qr_token!,
                                  })
                                }
                                className="rounded-lg bg-[#1E3A8A] px-2 py-1 text-[11px] font-bold text-white"
                              >
                                PDF
                              </button>
                            </div>
                          ) : (
                            <Link
                              href="/my-ticket"
                              className="text-[11px] font-bold text-[#286B50] underline"
                            >
                              Check Status
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {isConfirmedAssigned && (
              <div className="mt-4 space-y-4">
                {confirmation.participants.map((p, idx) => {
                  const draftMember = members[idx];
                  return (
                    <DigitalTicketCard
                      key={p.id}
                      logoSrc={logoSrc}
                      eventTitle={eventTitle}
                      organizerName={organizerName}
                      eventDate={eventDate}
                      venue={venue}
                      helplinePhone={helplinePhone}
                      trackingCode={confirmation.tracking_code}
                      registrationStatus={confirmation.registration_status}
                      paymentStatus={confirmation.payment_status}
                      dueAmount={confirmation.total_amount}
                      participant={{
                        ...p,
                        is_paper_book: p.is_paper_book ?? false,
                        qr_token: p.qr_token ?? null,
                        ticket_status: "ACTIVE",
                        phone: draftMember ? normalizeBdPhone(draftMember.phone) : undefined,
                        address: draftMember?.address,
                        special_needs: draftMember?.special_needs,
                        remarks: draftMember?.remarks,
                      }}
                    />
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row print:hidden">
            <Link
              href={
                isConfirmedAssigned && assignedTicketIds[0]
                  ? `/my-ticket?ticket=${encodeURIComponent(assignedTicketIds[0])}`
                  : "/my-ticket"
              }
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#286B50] px-4 text-sm font-bold text-white hover:bg-[#1E533E]"
            >
              <Ticket className="h-4 w-4 text-[#F5C65D]" />
              <span>Check Ticket Status</span>
            </Link>
            {isConfirmedAssigned && (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#286B50]/30 bg-white px-4 text-sm font-bold text-[#286B50] hover:bg-[#DFF0E3]/60"
              >
                <span>Print Ticket</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleStartNew}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4" />
              <span>আরেকটি নিবন্ধন</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // PREVIEW SCREEN
  if (step === "preview") {
    return (
      <div className="space-y-5">
        <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-lg font-bold text-[#1E3A8A] sm:text-xl">
                জমা দেওয়ার আগে তথ্য যাচাই করুন
              </h2>
              <p className="text-xs text-slate-600">
                {eventTitle} • {venue}
              </p>
            </div>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
              সদস্য: {toBengaliDigits(members.length)} জন
            </span>
          </div>

          <div className="mt-4 space-y-3">
            {selectedBuildingDisplay && (
              <div className="rounded-xl border border-[#78A98B]/50 bg-[#DFF0E3]/60 px-3.5 py-2.5 text-xs font-bold text-[#286B50]">
                বিল্ডিং / বাসার নাম: {selectedBuildingDisplay}
              </div>
            )}
            {members.map((m, idx) => {
              const tier = tierMap.get(m.age_category_code);
              return (
                <div
                  key={m.localId}
                  className="rounded-xl border border-slate-200 bg-[#FFFDF7] p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[#D97706]">
                        সদস্য {toBengaliDigits(idx + 1)}
                      </p>
                      <h3 className="text-base font-bold text-slate-900">
                        {m.name}
                      </h3>
                    </div>
                    <span className="rounded-lg bg-red-50 px-2.5 py-1 text-sm font-bold text-[#B91C1C]">
                      {formatBdt(tier?.fee_amount ?? 0, true)}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-1.5 text-xs text-slate-700">
                    <p>
                      বয়স:{" "}
                      {m.ageInput
                        ? `${toBengaliDigits(m.ageInput)} বছর`
                        : "উল্লেখিত ক্যাটাগরি"}
                    </p>
                    <p>ক্যাটাগরি: {tier?.label_bn}</p>
                    <p>খাবার: {m.food_preference}</p>
                    <p>
                      টি-শার্ট:{" "}
                      {m.tshirt_size === "NONE" ? "প্রযোজ্য নয়" : m.tshirt_size}
                    </p>
                    <p className="col-span-2">
                      মোবাইল: {normalizeBdPhone(m.phone)}
                    </p>
                    <p className="col-span-2">ঠিকানা: {m.address}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Payment Summary */}
          <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/60 p-4">
            <div className="flex items-center justify-between text-base font-bold text-[#1E3A8A]">
              <span>মোট পরিবার ফি</span>
              <span className="text-xl text-[#B91C1C]">
                {formatBdt(totalFee, true)}
              </span>
            </div>
            {totalFee > 0 && (
              <div className="mt-2 space-y-1 border-t border-blue-200/70 pt-2 text-xs text-slate-700">
                <p>
                  পেমেন্ট মাধ্যম:{" "}
                  <strong>{getPaymentMethodLabelBn(paymentMethod)}</strong>
                </p>
                {paymentMethod !== "CASH" && (
                  <>
                    <p>প্রেরকের নম্বর: {normalizeBdPhone(senderPhone)}</p>
                    <p>
                      TrxID:{" "}
                      <span className="font-mono font-bold">
                        {normalizeDigits(trxId).trim().toUpperCase()}
                      </span>
                    </p>
                    <p>
                      প্রদত্ত পরিমাণ:{" "}
                      {formatBdt(
                        Number.parseInt(normalizeDigits(amountInput) || "0", 10)
                      )}
                    </p>
                  </>
                )}
              </div>
            )}
          </div>

          {formError && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-300 bg-red-50 p-3.5 text-sm font-medium text-red-900"
            >
              <p>{formError}</p>
              {confirmDuplicateSubmit && (
                <button
                  type="button"
                  onClick={() => handleFinalSubmit(true)}
                  disabled={submitting}
                  className="mt-3 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#B91C1C] px-4 text-sm font-bold text-white"
                >
                  হ্যাঁ, নিশ্চিতভাবে নতুন নিবন্ধন জমা দিন
                </button>
              )}
            </div>
          )}

          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={() => {
                setStep("form");
                setFormError(null);
              }}
              disabled={submitting}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>তথ্য সংশোধন করুন</span>
            </button>

            <button
              type="button"
              onClick={() => handleFinalSubmit(false)}
              disabled={submitting}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#B91C1C] px-6 text-base font-bold text-white shadow-sm hover:bg-[#991B1B] disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span>জমা হচ্ছে...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-5 w-5" />
                  <span>নিশ্চিত করে নিবন্ধন জমা দিন</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // FORM SCREEN (Single-column mobile-first)
  return (
    <form onSubmit={handleProceedToPreview} className="space-y-5" noValidate>
      {hasSavedDraft && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
          <span>আপনার পূর্বের অসমাপ্ত খসড়া (Draft) সংরক্ষিত আছে।</span>
          <button
            type="button"
            onClick={handleClearDraft}
            className="min-h-[44px] rounded-xl border border-amber-400 bg-white px-3 text-xs font-bold text-amber-900 hover:bg-amber-100"
          >
            খসড়া মুছে নতুন করে শুরু করুন
          </button>
        </div>
      )}

      {duplicatePhoneFound && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
          <p>
            <strong>সতর্কতা:</strong> এই মোবাইল নম্বর (
            <span className="font-mono">{primaryNormalizedPhone}</span>) দিয়ে
            ইতিপূর্বে একটি নিবন্ধন পাওয়া গেছে। একই নিবন্ধন দুবার না করার অনুরোধ রইলো।
          </p>
        </div>
      )}

      {formError && (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-3.5 text-sm font-semibold text-red-800"
        >
          {formError}
        </div>
      )}

      {/* Individual vs Family Registration Guide / Quick Mode Toggle */}
      <section className="rounded-2xl border border-[#78A98B]/50 bg-[#DFF0E3]/45 p-4 shadow-xs">
        <p className="text-xs font-bold text-[#286B50]">
          নিবন্ধনের ধরন নির্বাচন করুন (একই ফর্মে একক ও পারিবারিক নিবন্ধন সুবিধা):
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              if (members.length > 1) {
                setMembers((prev) => [prev[0]]);
              }
            }}
            className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold transition-colors sm:text-sm ${
              members.length === 1
                ? "border-[#286B50] bg-[#286B50] text-white"
                : "border-[#78A98B]/60 bg-white text-[#26352D]"
            }`}
          >
            ব্যক্তিগত / একক (১ জন)
          </button>
          <button
            type="button"
            onClick={() => {
              if (members.length === 1) {
                const first = members[0];
                setMembers((prev) => [
                  ...prev,
                  createEmptyMember(first.phone, first.address),
                ]);
              }
            }}
            className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold transition-colors sm:text-sm ${
              members.length > 1
                ? "border-[#286B50] bg-[#286B50] text-white"
                : "border-[#78A98B]/60 bg-white text-[#26352D]"
            }`}
          >
            পারিবারিক (একাধিক সদস্য)
          </button>
        </div>
      </section>

      {/* Family Building Selection (Shared across entire family) */}
      {buildings.length > 0 && (
        <section className="rounded-2xl border-2 border-[#78A98B]/50 bg-white p-4 shadow-xs sm:p-5">
          <div className="mb-3 border-b border-[#DFF0E3] pb-2.5">
            <h2 className="text-base font-bold text-[#286B50]">
              পরিবারের আবাসিক তথ্য
            </h2>
            <p className="text-xs text-slate-600">
              একই পরিবারের সকল সদস্যের জন্য বিল্ডিং / বাসার নাম একবার নির্বাচন করুন।
            </p>
          </div>
          <BuildingSelect
            buildings={buildings}
            selectedBuildingId={selectedBuildingId}
            customBuildingName={customBuildingName}
            onSelectBuilding={(id) => {
              setSelectedBuildingId(id);
              setFieldErrors((prev) => ({
                ...prev,
                building_id: "",
                custom_building_name: "",
              }));
            }}
            onChangeCustomName={(name) => {
              setCustomBuildingName(name);
              setFieldErrors((prev) => ({ ...prev, custom_building_name: "" }));
            }}
            buildingError={fieldErrors.building_id}
            customNameError={fieldErrors.custom_building_name}
          />
        </section>
      )}

      {/* Family Members List */}
      <div className="space-y-4">
        {members.map((member, index) => {
          const parsedAge = member.ageInput.trim()
            ? Number.parseInt(normalizeDigits(member.ageInput), 10)
            : null;
          const ageResolution = resolveAgeCategory(
            parsedAge,
            feeTiers,
            settings.age_boundaries_approved
          );
          const selectedTier = tierMap.get(member.age_category_code);

          return (
            <section
              key={member.localId}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
            >
              <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1E3A8A] text-xs font-bold text-white">
                    {toBengaliDigits(index + 1)}
                  </span>
                  <h2 className="text-base font-bold text-[#1E3A8A]">
                    সদস্য {toBengaliDigits(index + 1)}
                    {index === 0 ? " (প্রধান নিবন্ধনকারী)" : ""}
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-red-50 px-2.5 py-1 text-xs font-bold text-[#B91C1C]">
                    {selectedTier
                      ? formatBdt(selectedTier.fee_amount, true)
                      : "ফি নির্বাচিত নয়"}
                  </span>
                  {index > 0 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(index)}
                      aria-label={`সদস্য ${toBengaliDigits(index + 1)} মুছুন`}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-red-200 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                {/* Name */}
                <div>
                  <label
                    htmlFor={`member-${index}-name`}
                    className="mb-1.5 block text-sm font-bold text-slate-800"
                  >
                    অংশগ্রহণকারীর নাম <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id={`member-${index}-name`}
                    type="text"
                    value={member.name}
                    onChange={(e) =>
                      updateMember(index, { name: e.target.value })
                    }
                    placeholder="পূর্ণ নাম লিখুন"
                    className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
                  />
                  {fieldErrors[`member_${index}_name`] && (
                    <p className="mt-1 text-xs font-medium text-[#B91C1C]">
                      {fieldErrors[`member_${index}_name`]}
                    </p>
                  )}
                </div>

                {/* Age & Age Category */}
                <div className="space-y-2.5">
                  <div>
                    <label
                      htmlFor={`member-${index}-age`}
                      className="mb-1.5 block text-sm font-bold text-slate-800"
                    >
                      বয়স (বছর) — নিবন্ধনের সময়ের বয়স
                    </label>
                    <input
                      id={`member-${index}-age`}
                      type="text"
                      inputMode="numeric"
                      value={member.ageInput}
                      onChange={(e) =>
                        handleAgeInputChange(index, e.target.value)
                      }
                      placeholder="যেমন: ২৫ বা ০৫ (ইংরেজি/বাংলা সংখ্যা)"
                      className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
                    />
                    {fieldErrors[`member_${index}_age`] && (
                      <p className="mt-1 text-xs font-medium text-[#B91C1C]">
                        {fieldErrors[`member_${index}_age`]}
                      </p>
                    )}
                  </div>

                  {ageResolution.isAmbiguousBoundary &&
                    ageResolution.ambiguousReasonBn && (
                      <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-950">
                        {ageResolution.ambiguousReasonBn}
                      </div>
                    )}

                  <div>
                    <p className="mb-1.5 text-sm font-bold text-slate-800">
                      বয়স ক্যাটাগরি ও টিকিট ফি{" "}
                      <span className="text-[#B91C1C]">*</span>
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {feeTiers.map((tier) => {
                        const active = member.age_category_code === tier.code;
                        return (
                          <button
                            key={tier.code}
                            type="button"
                            onClick={() =>
                              updateMember(index, {
                                age_category_code: tier.code,
                              })
                            }
                            className={`flex min-h-[54px] flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition-colors ${
                              active
                                ? "border-[#1E3A8A] bg-[#1E3A8A] text-white shadow-xs"
                                : "border-slate-300 bg-[#FFFDF7] text-slate-800 hover:border-[#1E3A8A]/50"
                            }`}
                          >
                            <span className="text-xs font-bold sm:text-sm">
                              {tier.label_bn}
                            </span>
                            <span
                              className={`text-xs font-semibold ${
                                active ? "text-amber-300" : "text-[#B91C1C]"
                              }`}
                            >
                              {formatBdt(tier.fee_amount, true)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    {fieldErrors[`member_${index}_category`] && (
                      <p className="mt-1 text-xs font-medium text-[#B91C1C]">
                        {fieldErrors[`member_${index}_category`]}
                      </p>
                    )}
                  </div>
                </div>

                {/* Food Preference */}
                <div>
                  <p className="mb-1.5 text-sm font-bold text-slate-800">
                    খাবারের পছন্দ <span className="text-[#B91C1C]">*</span>
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(["আমিষ", "নিরামিষ"] as FoodPreference[]).map((pref) => {
                      const active = member.food_preference === pref;
                      return (
                        <button
                          key={pref}
                          type="button"
                          onClick={() =>
                            updateMember(index, { food_preference: pref })
                          }
                          className={`min-h-[46px] rounded-xl border px-4 text-sm font-bold transition-colors ${
                            active
                              ? "border-[#1E3A8A] bg-[#1E3A8A] text-white"
                              : "border-slate-300 bg-white text-slate-700 hover:border-[#1E3A8A]/50"
                          }`}
                        >
                          {pref}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Phone */}
                <div>
                  <label
                    htmlFor={`member-${index}-phone`}
                    className="mb-1.5 block text-sm font-bold text-slate-800"
                  >
                    মোবাইল নম্বর <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id={`member-${index}-phone`}
                    type="tel"
                    inputMode="tel"
                    value={member.phone}
                    onChange={(e) =>
                      updateMember(index, { phone: e.target.value })
                    }
                    placeholder="017XXXXXXXX"
                    className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
                  />
                  {fieldErrors[`member_${index}_phone`] && (
                    <p className="mt-1 text-xs font-medium text-[#B91C1C]">
                      {fieldErrors[`member_${index}_phone`]}
                    </p>
                  )}
                </div>

                {/* Address */}
                <div>
                  <label
                    htmlFor={`member-${index}-address`}
                    className="mb-1.5 block text-sm font-bold text-slate-800"
                  >
                    ঠিকানা <span className="text-[#B91C1C]">*</span>
                  </label>
                  <textarea
                    id={`member-${index}-address`}
                    rows={2}
                    value={member.address}
                    onChange={(e) =>
                      updateMember(index, { address: e.target.value })
                    }
                    placeholder="বাসা/হোল্ডিং নম্বর, রোড, এলাকা (যেমন: সবুজবাগ, ঢাকা)"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
                  />
                  {fieldErrors[`member_${index}_address`] && (
                    <p className="mt-1 text-xs font-medium text-[#B91C1C]">
                      {fieldErrors[`member_${index}_address`]}
                    </p>
                  )}
                </div>

                {/* Optional Fields Toggle */}
                <div>
                  <button
                    type="button"
                    onClick={() =>
                      updateMember(index, { showExtra: !member.showExtra })
                    }
                    className="min-h-[44px] text-sm font-semibold text-[#1E3A8A] underline underline-offset-4"
                  >
                    {member.showExtra
                      ? "অতিরিক্ত তথ্য লুকান"
                      : "+ টি-শার্ট সাইজ ও বিশেষ প্রয়োজন (ঐচ্ছিক)"}
                  </button>

                  {member.showExtra && (
                    <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-[#FFFDF7] p-3.5">
                      <div>
                        <label
                          htmlFor={`member-${index}-tshirt`}
                          className="mb-1.5 block text-xs font-bold text-slate-700"
                        >
                          টি-শার্ট সাইজ (ঐচ্ছিক)
                        </label>
                        <select
                          id={`member-${index}-tshirt`}
                          value={member.tshirt_size}
                          onChange={(e) =>
                            updateMember(index, {
                              tshirt_size: e.target.value as TShirtSize,
                            })
                          }
                          className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900"
                        >
                          <option value="NONE">প্রযোজ্য নয় / নির্বাচন করিনি</option>
                          <option value="S">S</option>
                          <option value="M">M</option>
                          <option value="L">L</option>
                          <option value="XL">XL</option>
                          <option value="XXL">XXL</option>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor={`member-${index}-special`}
                          className="mb-1.5 block text-xs font-bold text-slate-700"
                        >
                          বিশেষ প্রয়োজন (যেমন: হুইলচেয়ার / শিশুর আসন)
                        </label>
                        <input
                          id={`member-${index}-special`}
                          type="text"
                          value={member.special_needs}
                          onChange={(e) =>
                            updateMember(index, {
                              special_needs: e.target.value,
                            })
                          }
                          placeholder="যদি থাকে তবে লিখুন"
                          className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`member-${index}-remarks`}
                          className="mb-1.5 block text-xs font-bold text-slate-700"
                        >
                          মন্তব্য
                        </label>
                        <input
                          id={`member-${index}-remarks`}
                          type="text"
                          value={member.remarks}
                          onChange={(e) =>
                            updateMember(index, { remarks: e.target.value })
                          }
                          placeholder="অতিরিক্ত কোনো তথ্য থাকলে লিখুন"
                          className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Optional Participant Photo / Selfie Capture */}
                <ParticipantPhotoCapture
                  mode="draft"
                  clientRequestId={clientRequestId}
                  initialPhotoUrl={member.photo_url}
                  onDraftUploaded={(url) =>
                    updateMember(index, { photo_url: url })
                  }
                />
              </div>
            </section>
          );
        })}

        {/* Add Family Member Button */}
        <button
          type="button"
          onClick={handleAddFamilyMember}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#1E3A8A]/40 bg-blue-50/50 px-4 text-sm font-bold text-[#1E3A8A] transition-colors hover:border-[#1E3A8A] hover:bg-blue-50"
        >
          <Plus className="h-5 w-5" />
          <span>নতুন পরিবারের সদস্য যোগ করুন</span>
        </button>
      </div>

      {/* Live Family Total Bar */}
      <div className="rounded-2xl border border-amber-300 bg-gradient-to-r from-[#1E3A8A] to-[#172554] p-4 text-white shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-amber-300" />
            <div>
              <p className="text-xs text-blue-200">পরিবারের মোট হিসাব</p>
              <p className="text-sm font-bold">
                মোট সদস্য: {toBengaliDigits(members.length)} জন
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs text-blue-200">সর্বমোট ফি</p>
            <p className="text-2xl font-bold text-amber-300">
              {formatBdt(totalFee, true)}
            </p>
          </div>
        </div>
      </div>

      {/* Payment Section */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <h2 className="flex items-center gap-2 text-base font-bold text-[#1E3A8A]">
          <CreditCard className="h-5 w-5 text-[#B91C1C]" />
          <span>পেমেন্ট তথ্য</span>
        </h2>

        {totalFee === 0 ? (
          <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-semibold text-emerald-800">
            আপনার পরিবারের সকল সদস্য ফ্রি ক্যাটাগরির অন্তর্ভুক্ত। কোনো ফি পরিশোধের প্রয়োজন নেই।
          </div>
        ) : (
          <div className="mt-3 space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  { code: "BKASH_PRA", label: "বিকাশ (PRA)" },
                  { code: "NAGAD", label: "নগদ" },
                  { code: "ROCKET", label: "রকেট" },
                  { code: "CASH", label: "পরে বুথে নগদ" },
                ] as const
              ).map((m) => {
                const active = paymentMethod === m.code;
                return (
                  <button
                    key={m.code}
                    type="button"
                    onClick={() => setPaymentMethod(m.code)}
                    className={`min-h-[46px] rounded-xl border px-3 text-xs font-bold transition-colors sm:text-sm ${
                      active
                        ? "border-[#1E3A8A] bg-[#1E3A8A] text-white"
                        : "border-slate-300 bg-[#FFFDF7] text-slate-800 hover:border-[#1E3A8A]/50"
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            {paymentMethod === "BKASH_PRA" && (
              <div className="rounded-xl border border-pink-200 bg-pink-50/70 p-3.5">
                <p className="text-xs font-bold text-pink-900">
                  কমিটির বিকাশ PRA নম্বর (Send Money / Payment):
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-lg font-bold text-pink-800">
                    {settings.bkash_pra_number}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyBkash}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-pink-300 bg-white px-3.5 text-xs font-bold text-pink-800 hover:bg-pink-100"
                  >
                    {copiedBkash ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-600" />
                        <span>কপি হয়েছে</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        <span>নম্বর কপি করুন</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="mt-2 text-xs text-pink-800">
                  টাকা পাঠানোর পর নিচে প্রেরকের নম্বর ও ট্রানজেকশন আইডি (TrxID) লিখুন। কমিটি যাচাইয়ের পর পেমেন্ট নিশ্চিত হবে।
                </p>
              </div>
            )}

            {paymentMethod === "NAGAD" && settings.nagad_number && (
              <div className="rounded-xl border border-orange-200 bg-orange-50 p-3.5 text-xs text-orange-950">
                কমিটির নগদ নম্বর:{" "}
                <strong className="font-mono text-sm">
                  {settings.nagad_number}
                </strong>
              </div>
            )}

            {paymentMethod === "CASH" ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950">
                আপনি চাইলে এখন নিবন্ধন সম্পন্ন করে পরবর্তীতে কমিটির অনুমোদিত বুথে বা প্রতিনিধির কাছে নগদ অর্থ পরিশোধ করতে পারবেন। পরিশোধ না হওয়া পর্যন্ত পেমেন্ট অবস্থা &ldquo;অপরিশোধিত&rdquo; হিসেবে থাকবে।
              </div>
            ) : (
              <div className="space-y-3.5">
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="payment-sender-phone"
                      className="text-sm font-bold text-slate-800"
                    >
                      প্রেরকের মোবাইল নম্বর{" "}
                      <span className="text-[#B91C1C]">*</span>
                    </label>
                    {isValidBdPhone(primaryNormalizedPhone) && (
                      <button
                        type="button"
                        onClick={() => setSenderPhone(primaryNormalizedPhone)}
                        className="min-h-[44px] px-2 text-xs font-semibold text-[#1E3A8A] underline"
                      >
                        ১ম সদস্যের নম্বর দিন
                      </button>
                    )}
                  </div>
                  <input
                    id="payment-sender-phone"
                    type="tel"
                    inputMode="tel"
                    value={senderPhone}
                    onChange={(e) => setSenderPhone(e.target.value)}
                    placeholder="যে নম্বর থেকে টাকা পাঠিয়েছেন"
                    className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
                  />
                  {fieldErrors.payment_sender_phone && (
                    <p className="mt-1 text-xs font-medium text-[#B91C1C]">
                      {fieldErrors.payment_sender_phone}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="payment-trx-id"
                    className="mb-1.5 block text-sm font-bold text-slate-800"
                  >
                    ট্রানজেকশন আইডি (TrxID){" "}
                    <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="payment-trx-id"
                    type="text"
                    value={trxId}
                    onChange={(e) => setTrxId(e.target.value)}
                    placeholder="যেমন: 9K7A2B4C1D"
                    className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-base uppercase text-slate-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
                  />
                  {fieldErrors.payment_trx_id && (
                    <p className="mt-1 text-xs font-medium text-[#B91C1C]">
                      {fieldErrors.payment_trx_id}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="payment-amount"
                    className="mb-1.5 block text-sm font-bold text-slate-800"
                  >
                    প্রদত্ত টাকার পরিমাণ (৳){" "}
                    <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="payment-amount"
                    type="text"
                    inputMode="numeric"
                    value={amountInput}
                    onChange={(e) => {
                      setAmountEditedManually(true);
                      setAmountInput(
                        normalizeDigits(e.target.value).replace(/[^0-9]/g, "")
                      );
                    }}
                    className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
                  />
                  {fieldErrors.payment_amount && (
                    <p className="mt-1 text-xs font-medium text-[#B91C1C]">
                      {fieldErrors.payment_amount}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="payment-date"
                      className="mb-1.5 block text-xs font-bold text-slate-700"
                    >
                      পেমেন্টের তারিখ (ঐচ্ছিক)
                    </label>
                    <input
                      id="payment-date"
                      type="date"
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="payment-reference"
                      className="mb-1.5 block text-xs font-bold text-slate-700"
                    >
                      পেমেন্ট রেফারেন্স (ঐচ্ছিক)
                    </label>
                    <input
                      id="payment-reference"
                      type="text"
                      value={paymentReference}
                      onChange={(e) => setPaymentReference(e.target.value)}
                      placeholder="যেমন: রেফারেন্স নোট"
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="payment-screenshot"
                    className="mb-1.5 block text-xs font-bold text-slate-700"
                  >
                    পেমেন্ট স্ক্রিনশট আপলোড (ঐচ্ছিক — সহায়ক প্রমাণ)
                  </label>
                  <input
                    id="payment-screenshot"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingScreenshot}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setUploadingScreenshot(true);
                      try {
                        const fd = new FormData();
                        fd.append("file", f);
                        const res = await fetch("/api/v1/payments/screenshot", {
                          method: "POST",
                          body: fd,
                        });
                        const data = await res.json();
                        if (res.ok && data?.url) {
                          setScreenshotUrl(data.url);
                        } else {
                          setFormError(data?.message_bn || "স্ক্রিনশট আপলোড হয়নি।");
                        }
                      } finally {
                        setUploadingScreenshot(false);
                      }
                    }}
                    className="block w-full rounded-xl border border-slate-300 bg-white p-2 text-xs text-slate-700"
                  />
                  {uploadingScreenshot && (
                    <p className="mt-1 text-xs text-slate-500">স্ক্রিনশট আপলোড হচ্ছে...</p>
                  )}
                  {screenshotUrl && (
                    <p className="mt-1 text-xs font-semibold text-emerald-700">
                      ✓ স্ক্রিনশট সংযুক্ত হয়েছে (কমিটি ম্যানুয়ালি যাচাই করবেন)
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      <button
        type="submit"
        className="inline-flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-[#B91C1C] px-6 text-base font-bold text-white shadow-md transition-colors hover:bg-[#991B1B]"
      >
        তথ্য পর্যালোচনা করুন ও পরবর্তী ধাপ
      </button>
    </form>
  );
}
