"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Home,
  Loader2,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Ticket,
  User,
  Users,
} from "lucide-react";
import { BuildingSelect } from "@/components/BuildingSelect";
import { DigitalTicketCard } from "@/components/DigitalTicketCard";
import { PersonalizedGreetingCard } from "@/components/PersonalizedGreetingCard";
import {
  type MemberDraft,
  ParticipantCard,
} from "@/components/register/ParticipantCard";
import { RegistrationStepper } from "@/components/register/RegistrationStepper";
import {
  formatBdt,
  formatDhakaDateTimeBn,
  getBookingStatusLabelBn,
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
  PaymentMethod,
  PaymentMethodMasterRecord,
  PublicEventSettings,
  RegistrationResponse,
} from "@/types/picnic";

type RegistrationTypeMode = "INDIVIDUAL" | "FAMILY";
type ResidentialMode = "RESIDENT" | "NON_RESIDENT";
type WizardStep = 1 | 2 | 3 | 4;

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
  paymentMethods?: PaymentMethodMasterRecord[];
}

const DRAFT_STORAGE_KEY = "ssdup_picnic_reg_draft_v2";
const NON_RESIDENT_LABEL = "বাইরের / অনাবাসিক অতিথি";

function makeClientId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function createEmptyMember(): MemberDraft {
  return {
    localId: makeClientId(),
    name: "",
    ageInput: "",
    age_category_code: "",
    food_preference: "আমিষ",
    usePrimaryPhone: true,
    phone: "",
    usePrimaryAddress: true,
    address: "",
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
  paymentMethods = [],
}: RegistrationFormProps) {
  // Wizard navigation state
  const [wizardStep, setWizardStep] = useState<WizardStep>(1);
  const [maxVisitedStep, setMaxVisitedStep] = useState<WizardStep>(1);
  const [screenMode, setScreenMode] = useState<"wizard" | "success">("wizard");

  // Step 1: Registration Type
  const [registrationType, setRegistrationType] =
    useState<RegistrationTypeMode>("INDIVIDUAL");
  const [pendingSwitchIndividual, setPendingSwitchIndividual] = useState(false);

  // Step 2: Residential & Contact
  const [residentialMode, setResidentialMode] = useState<ResidentialMode>(
    buildings.length > 0 ? "RESIDENT" : "NON_RESIDENT"
  );
  const [selectedBuildingId, setSelectedBuildingId] = useState("");
  const [customBuildingName, setCustomBuildingName] = useState("");
  const [primaryPhone, setPrimaryPhone] = useState("");
  const [primaryAddress, setPrimaryAddress] = useState("");

  // Step 3: Participants
  const [members, setMembers] = useState<MemberDraft[]>(() => [
    createEmptyMember(),
  ]);
  const [expandedMemberIndex, setExpandedMemberIndex] = useState<number>(0);

  const activePaymentMethods = useMemo<PaymentMethodMasterRecord[]>(() => {
    if (paymentMethods.length > 0) {
      return paymentMethods.filter((pm) => pm.is_active);
    }
    return [
      {
        id: "pm-bkash",
        event_id: "",
        code: "BKASH",
        name_bn: "বিকাশ",
        payment_type: "MFS",
        provider_name: "bKash",
        receiving_account_number: settings.bkash_pra_number || "01728837907",
        account_holder_name: "জনি পাল, কোষাধ্যক্ষ",
        account_type: "Personal",
        instructions_bn:
          "উপরের নম্বরে বিকাশের মাধ্যমে টাকা পাঠানোর পর Transaction ID (TrxID) অবশ্যই প্রদান করুন। TrxID ছাড়া বিকাশ পেমেন্ট জমা দেওয়া যাবে না।",
        is_active: true,
        display_order: 2,
        created_at: "",
        updated_at: "",
      },
      {
        id: "pm-cash",
        event_id: "",
        code: "CASH",
        name_bn: "ক্যাশ",
        payment_type: "CASH",
        provider_name: "Cash Collection",
        receiving_account_number: "",
        account_holder_name: "",
        account_type: "",
        instructions_bn:
          "অনুমোদিত কমিটি বুথ অথবা কোষাধ্যক্ষের কাছে নগদ পরিশোধ করুন।",
        is_active: true,
        display_order: 1,
        created_at: "",
        updated_at: "",
      },
    ];
  }, [paymentMethods, settings.bkash_pra_number]);

  const firstDigitalCode =
    (activePaymentMethods.find((m) => m.payment_type !== "CASH")?.code as
      | PaymentMethod
      | undefined) || "CASH";

  // Step 4: Payment & Review
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>(firstDigitalCode);
  const [senderPhone, setSenderPhone] = useState("");
  const [trxId, setTrxId] = useState("");
  const [paymentDate, setPaymentDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [paymentReference, setPaymentReference] = useState("");
  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [uploadingScreenshot, setUploadingScreenshot] = useState(false);
  const [amountInput, setAmountInput] = useState("");
  const [amountEditedManually, setAmountEditedManually] = useState(false);

  // Draft, Idempotency & Notifications
  const [clientRequestId, setClientRequestId] = useState<string>("");
  const [hasSavedDraft, setHasSavedDraft] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [duplicatePhoneFound, setDuplicatePhoneFound] = useState(false);
  const [confirmDuplicateSubmit, setConfirmDuplicateSubmit] = useState(false);
  const [copiedBkash, setCopiedBkash] = useState(false);
  const [copiedTracking, setCopiedTracking] = useState(false);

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

  const selectedBuildingObj = useMemo(
    () => buildings.find((b) => b.id === selectedBuildingId) || null,
    [buildings, selectedBuildingId]
  );

  const selectedBuildingDisplay = useMemo(() => {
    if (residentialMode === "NON_RESIDENT") {
      return NON_RESIDENT_LABEL;
    }
    if (!selectedBuildingObj) return "";
    if (selectedBuildingObj.is_other) {
      const custom = customBuildingName.trim();
      return custom
        ? `${selectedBuildingObj.name_bn} — ${custom}`
        : selectedBuildingObj.name_bn;
    }
    return selectedBuildingObj.name_bn;
  }, [residentialMode, selectedBuildingObj, customBuildingName]);

  // Restore saved draft on mount
  useEffect(() => {
    setClientRequestId(makeClientId());
    try {
      const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          registrationType?: RegistrationTypeMode;
          residentialMode?: ResidentialMode;
          selectedBuildingId?: string;
          customBuildingName?: string;
          primaryPhone?: string;
          primaryAddress?: string;
          members?: MemberDraft[];
          paymentMethod?: PaymentMethod;
          senderPhone?: string;
          trxId?: string;
        };
        const hasUsefulData = Boolean(
          parsed.primaryPhone?.trim() ||
            parsed.primaryAddress?.trim() ||
            parsed.selectedBuildingId ||
            (Array.isArray(parsed.members) &&
              parsed.members.some((m) => m.name?.trim() || m.ageInput?.trim()))
        );
        if (hasUsefulData) {
          if (parsed.registrationType) setRegistrationType(parsed.registrationType);
          if (parsed.residentialMode) setResidentialMode(parsed.residentialMode);
          if (parsed.selectedBuildingId)
            setSelectedBuildingId(parsed.selectedBuildingId);
          if (parsed.customBuildingName)
            setCustomBuildingName(parsed.customBuildingName);
          if (parsed.primaryPhone) setPrimaryPhone(parsed.primaryPhone);
          if (parsed.primaryAddress) setPrimaryAddress(parsed.primaryAddress);
          if (Array.isArray(parsed.members) && parsed.members.length > 0) {
            setMembers(
              parsed.members.map((m) => ({
                ...createEmptyMember(),
                ...m,
              }))
            );
          }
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

  // Auto-save draft
  useEffect(() => {
    if (!draftLoaded || screenMode === "success") return;
    try {
      localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          registrationType,
          residentialMode,
          selectedBuildingId,
          customBuildingName,
          primaryPhone,
          primaryAddress,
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
    registrationType,
    residentialMode,
    selectedBuildingId,
    customBuildingName,
    primaryPhone,
    primaryAddress,
    members,
    paymentMethod,
    senderPhone,
    trxId,
    draftLoaded,
    screenMode,
  ]);

  // Keep payment amount synced to calculated total unless user manually changed it
  useEffect(() => {
    if (!amountEditedManually) {
      setAmountInput(String(totalFee));
    }
  }, [totalFee, amountEditedManually]);

  // Live duplicate-phone lookup on primary contact
  const normalizedPrimaryPhone = normalizeBdPhone(primaryPhone);
  useEffect(() => {
    if (!isValidBdPhone(normalizedPrimaryPhone)) {
      setDuplicatePhoneFound(false);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/v1/registrations/check-duplicate?phone=${encodeURIComponent(
            normalizedPrimaryPhone
          )}`
        );
        if (!res.ok) return;
        const data = (await res.json()) as { hasDuplicate?: boolean };
        if (!cancelled) {
          setDuplicatePhoneFound(Boolean(data.hasDuplicate));
        }
      } catch {
        // Non-blocking warning
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [normalizedPrimaryPhone]);

  function getResolvedMemberPhone(index: number, member: MemberDraft): string {
    if (index === 0 || member.usePrimaryPhone) {
      return normalizeBdPhone(primaryPhone);
    }
    return normalizeBdPhone(member.phone);
  }

  function getResolvedMemberAddress(index: number, member: MemberDraft): string {
    if (index === 0 || member.usePrimaryAddress) {
      return primaryAddress.trim();
    }
    return member.address.trim();
  }

  function updateMember(index: number, patch: Partial<MemberDraft>) {
    setMembers((prev) =>
      prev.map((member, i) => (i === index ? { ...member, ...patch } : member))
    );
  }

  function handleAgeInputChange(index: number, raw: string) {
    const normalized = normalizeDigits(raw).replace(/[^0-9]/g, "");
    if (!normalized) {
      updateMember(index, { ageInput: "", age_category_code: "" });
      return;
    }
    const parsedAge = Number.parseInt(normalized, 10);
    // Strict approved boundaries: 0–3, 4–8, 9+
    const resolution = resolveAgeCategory(parsedAge, feeTiers, true);

    if (resolution.matchedTier) {
      updateMember(index, {
        ageInput: normalized,
        age_category_code: resolution.matchedTier.code,
      });
    } else {
      updateMember(index, {
        ageInput: normalized,
        age_category_code: "",
      });
    }
  }

  function handleAddFamilyMember() {
    setMembers((prev) => {
      const next = [...prev, createEmptyMember()];
      setExpandedMemberIndex(next.length - 1);
      return next;
    });
  }

  function handleRemoveMember(index: number) {
    if (members.length <= 1 || index === 0) return;
    setMembers((prev) => {
      const filtered = prev.filter((_, i) => i !== index);
      if (expandedMemberIndex >= filtered.length) {
        setExpandedMemberIndex(Math.max(0, filtered.length - 1));
      } else if (expandedMemberIndex === index) {
        setExpandedMemberIndex(0);
      }
      return filtered;
    });
  }

  function handleSelectRegistrationType(mode: RegistrationTypeMode) {
    setPendingSwitchIndividual(false);
    if (mode === "INDIVIDUAL") {
      if (members.length > 1) {
        setPendingSwitchIndividual(true);
        return;
      }
      setRegistrationType("INDIVIDUAL");
      setExpandedMemberIndex(0);
      return;
    }
    setRegistrationType("FAMILY");
    if (members.length === 1) {
      setMembers((prev) => [...prev, createEmptyMember()]);
      setExpandedMemberIndex(0);
    }
  }

  function confirmSwitchToSingle() {
    setMembers((prev) => [prev[0]]);
    setRegistrationType("INDIVIDUAL");
    setPendingSwitchIndividual(false);
    setExpandedMemberIndex(0);
  }

  function handleClearDraft() {
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Ignore
    }
    setRegistrationType("INDIVIDUAL");
    setResidentialMode(buildings.length > 0 ? "RESIDENT" : "NON_RESIDENT");
    setSelectedBuildingId("");
    setCustomBuildingName("");
    setPrimaryPhone("");
    setPrimaryAddress("");
    setMembers([createEmptyMember()]);
    setExpandedMemberIndex(0);
    setPaymentMethod("BKASH_PRA");
    setSenderPhone("");
    setTrxId("");
    setAmountEditedManually(false);
    setHasSavedDraft(false);
    setFieldErrors({});
    setFormError(null);
    setWizardStep(1);
    setMaxVisitedStep(1);
  }

  function validateStep2(): boolean {
    const errors: Record<string, string> = {};

    if (residentialMode === "RESIDENT" && buildings.length > 0) {
      if (!selectedBuildingObj) {
        errors.building_id = "বিল্ডিং / বাসার নাম নির্বাচন করুন।";
      } else if (
        selectedBuildingObj.is_other &&
        customBuildingName.trim().length < 2
      ) {
        errors.custom_building_name =
          '"অন্যান্য" নির্বাচন করলে বিল্ডিং / বাসার নাম লিখুন।';
      }
    }

    if (!isValidBdPhone(primaryPhone)) {
      errors.primary_phone =
        "সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।";
    }

    const cleanAddr = primaryAddress.trim();
    if (residentialMode === "NON_RESIDENT") {
      if (cleanAddr.length < 5) {
        errors.primary_address =
          "বাইরের অতিথির ক্ষেত্রে বাড়ির পূর্ণ ঠিকানা (বাসা/এলাকা/জেলা) লিখুন।";
      }
    } else if (cleanAddr.length < 3) {
      errors.primary_address = "বাসার ঠিকানা বা ফ্ল্যাট/রোড নম্বর লিখুন।";
    }

    setFieldErrors((prev) => ({
      ...prev,
      building_id: errors.building_id || "",
      custom_building_name: errors.custom_building_name || "",
      primary_phone: errors.primary_phone || "",
      primary_address: errors.primary_address || "",
    }));

    if (Object.keys(errors).length > 0) {
      setFormError("অনুগ্রহ করে আবাসিক ও যোগাযোগের লাল চিহ্নিত ঘরগুলো পূরণ করুন।");
      return false;
    }
    setFormError(null);
    return true;
  }

  function validateStep3(): boolean {
    const errors: Record<string, string> = {};
    let firstBadIdx: number | null = null;

    members.forEach((m, idx) => {
      let memberBad = false;
      if (m.name.trim().length < 2) {
        errors[`member_${idx}_name`] =
          "অংশগ্রহণকারীর পূর্ণ নাম লিখুন (কমপক্ষে ২ অক্ষর)।";
        memberBad = true;
      }

      if (!m.ageInput.trim()) {
        errors[`member_${idx}_age`] =
          "অংশগ্রহণকারীর বয়স (পূর্ণ বছর) লেখা বাধ্যতামূলক।";
        memberBad = true;
      } else {
        const ageNum = Number.parseInt(normalizeDigits(m.ageInput), 10);
        if (Number.isNaN(ageNum) || ageNum < 0 || ageNum > 120) {
          errors[`member_${idx}_age`] = "সঠিক বয়স লিখুন (০ থেকে ১২০)।";
          memberBad = true;
        } else {
          const expected = resolveAgeCategory(ageNum, feeTiers, true);
          if (
            !expected.matchedTier ||
            expected.matchedTier.code !== m.age_category_code
          ) {
            errors[`member_${idx}_category`] =
              "প্রদত্ত বয়স ও নির্বাচিত ফি ক্যাটাগরি মিলছে না।";
            memberBad = true;
          }
        }
      }

      if (!m.age_category_code || !tierMap.has(m.age_category_code)) {
        errors[`member_${idx}_category`] =
          "বয়স অনুযায়ী সঠিক ফি ক্যাটাগরি নির্বাচন করুন।";
        memberBad = true;
      }

      if (idx > 0 && !m.usePrimaryPhone && !isValidBdPhone(m.phone)) {
        errors[`member_${idx}_phone`] =
          "সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন অথবা প্রধান নম্বর ব্যবহার করুন।";
        memberBad = true;
      }

      if (idx > 0 && !m.usePrimaryAddress && m.address.trim().length < 3) {
        errors[`member_${idx}_address`] =
          "সদস্যের ঠিকানা লিখুন অথবা পরিবারের মূল ঠিকানা ব্যবহার করুন।";
        memberBad = true;
      }

      if (memberBad && firstBadIdx === null) {
        firstBadIdx = idx;
      }
    });

    setFieldErrors((prev) => ({ ...prev, ...errors }));
    if (Object.keys(errors).length > 0) {
      if (firstBadIdx !== null) {
        setExpandedMemberIndex(firstBadIdx);
      }
      setFormError("অংশগ্রহণকারীর তথ্য অসম্পূর্ণ বা ভুল রয়েছে। অনুগ্রহ করে ঠিক করুন।");
      return false;
    }

    setFormError(null);
    return true;
  }

  function validateStep4(): boolean {
    const errors: Record<string, string> = {};
    const isDigital =
      totalFee > 0 && paymentMethod !== "CASH" && paymentMethod !== "SPONSORED";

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

    setFieldErrors((prev) => ({
      ...prev,
      payment_sender_phone: errors.payment_sender_phone || "",
      payment_trx_id: errors.payment_trx_id || "",
      payment_amount: errors.payment_amount || "",
    }));

    if (Object.keys(errors).length > 0) {
      setFormError("অনুগ্রহ করে পেমেন্টের লাল চিহ্নিত ঘরগুলো সঠিকভাবে পূরণ করুন।");
      return false;
    }
    setFormError(null);
    return true;
  }

  function goToStep(target: WizardStep) {
    setFormError(null);
    setWizardStep(target);
    setMaxVisitedStep((prev) => (target > prev ? target : prev));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleNextStep() {
    if (wizardStep === 1) {
      goToStep(2);
      return;
    }
    if (wizardStep === 2) {
      if (!validateStep2()) return;
      goToStep(3);
      return;
    }
    if (wizardStep === 3) {
      if (!validateStep3()) return;
      goToStep(4);
    }
  }

  async function handleFinalSubmit(forceAllowDuplicate = false) {
    if (submitting) return;
    if (!validateStep2() || !validateStep3() || !validateStep4()) {
      return;
    }

    setSubmitting(true);
    setFormError(null);

    const parsedAmount =
      totalFee === 0 || paymentMethod === "CASH"
        ? 0
        : Number.parseInt(normalizeDigits(amountInput) || "0", 10);

    const normalizedBuildingId =
      residentialMode === "RESIDENT" && selectedBuildingId
        ? selectedBuildingId
        : null;
    const normalizedCustomBuilding =
      residentialMode === "NON_RESIDENT"
        ? NON_RESIDENT_LABEL
        : customBuildingName.trim();

    try {
      const response = await fetch("/api/v1/registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event_slug: eventSlug,
          client_request_id: clientRequestId || makeClientId(),
          allow_duplicate_phone: forceAllowDuplicate || confirmDuplicateSubmit,
          building_id: normalizedBuildingId,
          custom_building_name: normalizedCustomBuilding,
          members: members.map((m, idx) => ({
            name: m.name.trim(),
            age: Number.parseInt(normalizeDigits(m.ageInput), 10),
            age_category_code: m.age_category_code,
            food_preference: m.food_preference,
            phone: getResolvedMemberPhone(idx, m),
            address: getResolvedMemberAddress(idx, m),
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
      setScreenMode("success");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setFormError("ইন্টারনেট সংযোগে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।");
    } finally {
      setSubmitting(false);
    }
  }

  const selectedPaymentMaster = useMemo(
    () =>
      activePaymentMethods.find((m) => {
        const pmCode = m.code.toUpperCase();
        const curCode = paymentMethod.toUpperCase();
        return (
          pmCode === curCode ||
          (curCode === "BKASH_PRA" && pmCode === "BKASH")
        );
      }) || null,
    [activePaymentMethods, paymentMethod]
  );

  async function handleCopyAccount(acct: string) {
    try {
      await navigator.clipboard.writeText(acct.replace(/[^0-9]/g, ""));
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
    setScreenMode("wizard");
  }

  if (!registrationOpen || remainingOnlineSerials <= 0) {
    return (
      <div className="rounded-2xl border border-red-200 bg-white p-6 text-center shadow-xs">
        <AlertTriangle className="mx-auto h-10 w-10 text-[#B91C1C]" />
        <h2 className="mt-3 text-xl font-bold text-[#286B50]">
          অনলাইন নিবন্ধন বর্তমানে বন্ধ রয়েছে
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          অনুগ্রহ করে বিস্তারিত জানতে আয়োজক কমিটির হেল্পলাইনে যোগাযোগ করুন।
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#286B50] px-5 text-sm font-bold text-white"
        >
          মূল পাতায় ফিরে যান
        </Link>
      </div>
    );
  }

  // SUCCESS SCREEN
  if (screenMode === "success" && confirmation) {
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
          (p) =>
            p.ticket_code || `SSDUP-${String(p.ticket_serial).padStart(4, "0")}`
        )
      : [];

    return (
      <div className="space-y-5">
        <PersonalizedGreetingCard
          state={
            isConfirmedAssigned
              ? "REGISTRATION_CONFIRMED"
              : "REGISTRATION_PENDING"
          }
          isFamily={confirmation.participants.length > 1}
          ticketIds={assignedTicketIds}
          referenceCode={confirmation.tracking_code}
          eventDateBn={eventDate}
          venueBn={venue}
        />

        <div className="rounded-2xl border border-[#286B50]/25 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col items-center text-center">
            <div
              className={`flex h-14 w-14 items-center justify-center rounded-full ${
                isConfirmedAssigned
                  ? "bg-[#DFF0E3] text-[#286B50]"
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
                : confirmation.payment_status === "PENDING_VERIFICATION"
                  ? "পেমেন্টের তথ্য জমা হয়েছে — যাচাই অপেক্ষমাণ"
                  : "টিকিট বুক করা হয়েছে (৪৮ ঘণ্টার মধ্যে পেমেন্ট সম্পন্ন করুন)"}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {eventTitle} • {eventDate}
            </p>

            {!isPaidOrFree && (
              <div className="mt-3 w-full rounded-xl border border-amber-300 bg-[#FFF8E9] px-4 py-3 text-xs font-semibold text-amber-950 sm:text-sm">
                {confirmation.payment_status === "PENDING_VERIFICATION" ? (
                  <p>
                    আপনার পেমেন্টের তথ্য জমা হয়েছে। কোষাধ্যক্ষের যাচাই সম্পন্ন হলে পেমেন্ট নিশ্চিত হবে।
                  </p>
                ) : (
                  <p>
                    আপনার টিকিট বুক করা হয়েছে। বুকিং নিশ্চিত রাখতে আগামী ৪৮ ঘণ্টার মধ্যে পেমেন্ট সম্পন্ন করুন।
                  </p>
                )}
                {confirmation.payment_deadline_at && (
                  <p className="mt-1 font-bold text-[#286B50]">
                    পেমেন্টের শেষ সময়:{" "}
                    {formatDhakaDateTimeBn(confirmation.payment_deadline_at)}
                  </p>
                )}
              </div>
            )}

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
              <div className="mt-5 w-full rounded-2xl border-2 border-dashed border-amber-400 bg-[#FFF8E9] p-4">
                <p className="text-xs font-bold text-amber-900">
                  রেজিস্ট্রেশন রেফারেন্স (পেমেন্ট যাচাই শেষে Ticket ID সক্রিয় হবে)
                </p>
                <div className="mt-1.5 flex items-center justify-center gap-2">
                  <span className="font-mono text-xl font-bold tracking-wider text-[#286B50]">
                    {confirmation.tracking_code}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyTracking(confirmation.tracking_code)}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-amber-300 bg-white px-3 text-xs font-bold text-[#286B50]"
                  >
                    {copiedTracking ? (
                      <>
                        <Check className="h-4 w-4 text-[#286B50]" />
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

            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {confirmation.building_name_bn && (
                <span className="rounded-full bg-[#DFF0E3] px-3.5 py-1.5 text-xs font-bold text-[#286B50]">
                  আবাসিক/ভবন: {confirmation.building_name_bn}
                </span>
              )}
              <span className="rounded-full bg-slate-100 px-3.5 py-1.5 text-xs font-bold text-slate-800">
                বুকিং অবস্থা:{" "}
                {getBookingStatusLabelBn(
                  confirmation.booking_status ||
                    (isConfirmedAssigned ? "CONFIRMED" : "BOOKED")
                )}
              </span>
              <span className="rounded-full bg-slate-100 px-3.5 py-1.5 text-xs font-bold text-slate-800">
                নিবন্ধন অবস্থা:{" "}
                {getRegistrationStatusLabelBn(confirmation.registration_status)}
              </span>
              <span className="rounded-full bg-[#FFF8E9] px-3.5 py-1.5 text-xs font-bold text-[#9A6300] ring-1 ring-[#F5C65D]">
                পেমেন্ট অবস্থা:{" "}
                {getPaymentStatusLabelBn(confirmation.payment_status)}
              </span>
              <span className="rounded-full bg-[#286B50]/10 px-3.5 py-1.5 text-xs font-bold text-[#286B50]">
                মোট ফি: {formatBdt(confirmation.total_amount, true)}
              </span>
            </div>
          </div>

          {/* Participant Ticket Table */}
          <div className="mt-6 border-t border-slate-100 pt-5">
            <h3 className="flex items-center gap-2 text-base font-bold text-[#286B50]">
              <Ticket className="h-5 w-5 text-[#B27B12]" />
              <span>অংশগ্রহণকারী ও টিকিট সারসংক্ষেপ</span>
            </h3>

            <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[520px] text-left text-xs sm:text-sm">
                <thead className="bg-[#DFF0E3]/65 text-[#286B50]">
                  <tr>
                    <th className="px-3 py-2.5 font-bold">অংশগ্রহণকারী</th>
                    <th className="px-3 py-2.5 font-bold">Ticket ID</th>
                    <th className="px-3 py-2.5 font-bold">QR Code</th>
                    <th className="px-3 py-2.5 font-bold">অবস্থা</th>
                    <th className="px-3 py-2.5 text-right font-bold">অ্যাকশন</th>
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
                        <td className="px-3 py-2.5 font-bold text-[#26352D]">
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
                                ? "bg-[#DFF0E3] text-[#286B50]"
                                : "bg-amber-100 text-amber-900"
                            }`}
                          >
                            {itemConfirmed ? "বরাদ্দকৃত" : "অপেক্ষমাণ"}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {itemConfirmed && p.qr_token ? (
                            <div className="inline-flex flex-wrap justify-end gap-1.5">
                              <Link
                                href={buildTicketPublicPath(p.qr_token)}
                                className="rounded-lg bg-[#286B50] px-2.5 py-1 text-[11px] font-bold text-white"
                              >
                                View Ticket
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
                                className="rounded-lg border border-[#286B50] bg-white px-2.5 py-1 text-[11px] font-bold text-[#286B50]"
                              >
                                Download PDF
                              </button>
                            </div>
                          ) : (
                            <Link
                              href="/my-ticket"
                              className="text-[11px] font-bold text-[#286B50] underline"
                            >
                              স্ট্যাটাস চেক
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
                        phone: draftMember
                          ? getResolvedMemberPhone(idx, draftMember)
                          : undefined,
                        address: draftMember
                          ? getResolvedMemberAddress(idx, draftMember)
                          : undefined,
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
              <span>টিকিট স্ট্যাটাস যাচাই করুন</span>
            </Link>
            {isConfirmedAssigned && (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#286B50]/30 bg-white px-4 text-sm font-bold text-[#286B50] hover:bg-[#DFF0E3]/60"
              >
                <span>প্রিন্ট টিকিট</span>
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

  // WIZARD SCREEN (4 LOGICAL STEPS)
  const expectedPaymentStatusNote =
    totalFee === 0
      ? "ফ্রি নিবন্ধন — সাবমিট করার সাথে সাথেই টিকিট নিশ্চিত হবে"
      : paymentMethod === "CASH"
        ? "অপরিশোধিত (বুথে নগদ পরিশোধের পর টিকিট চূড়ান্ত হবে)"
        : "পেমেন্ট যাচাই অপেক্ষমাণ (কমিটি TrxID যাচাইয়ের পর টিকিট সক্রিয় হবে)";

  return (
    <div className="space-y-5">
      {/* Draft Banner */}
      {hasSavedDraft && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F5C65D] bg-[#FFF8E9] p-3.5 text-xs text-amber-950">
          <span>আপনার পূর্বের অসমাপ্ত খসড়া (Draft) সংরক্ষিত আছে।</span>
          <button
            type="button"
            onClick={handleClearDraft}
            className="min-h-[40px] rounded-xl border border-[#286B50]/30 bg-white px-3 text-xs font-bold text-[#286B50] hover:bg-[#DFF0E3]/40"
          >
            খসড়া মুছে নতুন করে শুরু করুন
          </button>
        </div>
      )}

      {/* Stepper */}
      <RegistrationStepper
        currentStep={wizardStep}
        maxVisitedStep={maxVisitedStep}
        onSelectStep={goToStep}
      />

      {formError && (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-3.5 text-sm font-semibold text-red-900"
        >
          <p>{formError}</p>
          {confirmDuplicateSubmit && wizardStep === 4 && (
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

      {/* STEP 1: REGISTRATION TYPE */}
      {wizardStep === 1 && (
        <section className="rounded-2xl border border-[#286B50]/20 bg-white p-5 shadow-xs sm:p-6">
          <h2 className="text-lg font-bold text-[#286B50] sm:text-xl">
            ধাপ ১: নিবন্ধনের ধরন নির্বাচন করুন
          </h2>
          <p className="mt-1 text-xs text-slate-600 sm:text-sm">
            আপনি কি শুধু নিজের জন্য নাকি পরিবারের একাধিক সদস্যের জন্য একসাথে নিবন্ধন করবেন?
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => handleSelectRegistrationType("INDIVIDUAL")}
              aria-pressed={registrationType === "INDIVIDUAL"}
              className={`flex min-h-[112px] flex-col items-start justify-between rounded-2xl border-2 p-4 text-left transition ${
                registrationType === "INDIVIDUAL"
                  ? "border-[#286B50] bg-[#DFF0E3]/65 shadow-xs"
                  : "border-slate-200 bg-[#FFF8E9]/40 hover:border-[#78A98B]"
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#286B50] text-white">
                  <User className="h-5 w-5" />
                </span>
                {registrationType === "INDIVIDUAL" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#286B50] px-2.5 py-0.5 text-[11px] font-bold text-white">
                    <Check className="h-3 w-3 text-[#F5C65D]" />
                    নির্বাচিত
                  </span>
                )}
              </div>
              <div className="mt-3">
                <p className="text-base font-bold text-[#26352D]">
                  ব্যক্তিগত নিবন্ধন (১ জন)
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  শুধুমাত্র একজন অংশগ্রহণকারীর জন্য দ্রুত টিকিট নিবন্ধন।
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleSelectRegistrationType("FAMILY")}
              aria-pressed={registrationType === "FAMILY"}
              className={`flex min-h-[112px] flex-col items-start justify-between rounded-2xl border-2 p-4 text-left transition ${
                registrationType === "FAMILY"
                  ? "border-[#286B50] bg-[#DFF0E3]/65 shadow-xs"
                  : "border-slate-200 bg-[#FFF8E9]/40 hover:border-[#78A98B]"
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#286B50] text-white">
                  <Users className="h-5 w-5" />
                </span>
                {registrationType === "FAMILY" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#286B50] px-2.5 py-0.5 text-[11px] font-bold text-white">
                    <Check className="h-3 w-3 text-[#F5C65D]" />
                    নির্বাচিত
                  </span>
                )}
              </div>
              <div className="mt-3">
                <p className="text-base font-bold text-[#26352D]">
                  পারিবারিক নিবন্ধন (একাধিক সদস্য)
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  পরিবারের সকল সদস্যকে এক অর্ডারে যুক্ত করে আলাদা Ticket ID পান।
                </p>
              </div>
            </button>
          </div>

          {pendingSwitchIndividual && (
            <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
              <p className="font-bold">
                আপনার তালিকায় বর্তমানে {toBengaliDigits(members.length)} জন সদস্য রয়েছেন। ব্যক্তিগত নিবন্ধনে ফিরে গেলে অতিরিক্ত সদস্যদের তথ্য বাদ যাবে। নিশ্চিত কি?
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={confirmSwitchToSingle}
                  className="min-h-[40px] rounded-xl bg-[#B91C1C] px-3.5 text-xs font-bold text-white"
                >
                  হ্যাঁ, ১ জন রাখুন
                </button>
                <button
                  type="button"
                  onClick={() => setPendingSwitchIndividual(false)}
                  className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-700"
                >
                  বাতিল করুন
                </button>
              </div>
            </div>
          )}

          <div className="mt-5 rounded-xl border border-[#DFF0E3] bg-[#FFF8E9] p-3.5 text-xs text-[#26352D]">
            <p className="font-bold text-[#286B50]">অনুমোদিত টিকিট ফি হার:</p>
            <p className="mt-1">
              • ০–৩ বছর (অনূর্ধ্ব ৩): <strong>ফ্রি</strong> &nbsp;|&nbsp; • ৪–৮ বছর:{" "}
              <strong>৳১,০০০</strong> &nbsp;|&nbsp; • ৯+ বছর: <strong>৳১,৫০০</strong>
            </p>
          </div>

          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={handleNextStep}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#286B50] px-6 text-sm font-bold text-white shadow-sm hover:bg-[#1E533E] sm:w-auto"
            >
              <span>পরবর্তী ধাপ: বাসা ও যোগাযোগ</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* STEP 2: RESIDENTIAL & CONTACT INFORMATION */}
      {wizardStep === 2 && (
        <section className="rounded-2xl border border-[#286B50]/20 bg-white p-5 shadow-xs sm:p-6">
          <h2 className="text-lg font-bold text-[#286B50] sm:text-xl">
            ধাপ ২: আবাসিক ও যোগাযোগের তথ্য
          </h2>
          <p className="mt-1 text-xs text-slate-600 sm:text-sm">
            {registrationType === "FAMILY"
              ? "পরিবারের প্রধান মোবাইল নম্বর ও ঠিকানা একবার দিন — সকল সদস্যের জন্য তা স্বয়ংক্রিয়ভাবে ব্যবহৃত হবে।"
              : "টিকিট ও জরুরি যোগাযোগের জন্য আপনার আবাসিক তথ্য, মোবাইল নম্বর ও ঠিকানা লিখুন।"}
          </p>

          <div className="mt-5 space-y-5">
            {/* Resident vs Non-Resident Toggle */}
            {buildings.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-bold text-[#26352D]">
                  আবাসিক অবস্থান নির্বাচন করুন <span className="text-[#B91C1C]">*</span>
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      setResidentialMode("RESIDENT");
                      setFieldErrors((p) => ({
                        ...p,
                        building_id: "",
                        custom_building_name: "",
                      }));
                    }}
                    aria-pressed={residentialMode === "RESIDENT"}
                    className={`flex min-h-[56px] items-center gap-3 rounded-xl border-2 px-3.5 py-2.5 text-left transition ${
                      residentialMode === "RESIDENT"
                        ? "border-[#286B50] bg-[#DFF0E3]/65 text-[#286B50]"
                        : "border-slate-200 bg-white text-slate-700 hover:border-[#78A98B]"
                    }`}
                  >
                    <Building2 className="h-5 w-5 shrink-0" />
                    <div>
                      <p className="text-sm font-bold">তালিকাভুক্ত ভবনের বাসিন্দা</p>
                      <p className="text-[11px] text-slate-600">
                        সবুজবাগ এলাকার তালিকাভুক্ত বিল্ডিং
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setResidentialMode("NON_RESIDENT");
                      setSelectedBuildingId("");
                      setCustomBuildingName("");
                      setFieldErrors((p) => ({
                        ...p,
                        building_id: "",
                        custom_building_name: "",
                      }));
                    }}
                    aria-pressed={residentialMode === "NON_RESIDENT"}
                    className={`flex min-h-[56px] items-center gap-3 rounded-xl border-2 px-3.5 py-2.5 text-left transition ${
                      residentialMode === "NON_RESIDENT"
                        ? "border-[#286B50] bg-[#DFF0E3]/65 text-[#286B50]"
                        : "border-slate-200 bg-white text-slate-700 hover:border-[#78A98B]"
                    }`}
                  >
                    <Home className="h-5 w-5 shrink-0" />
                    <div>
                      <p className="text-sm font-bold">বাইরের / অনাবাসিক অতিথি</p>
                      <p className="text-[11px] text-slate-600">
                        তালিকাভুক্ত বিল্ডিংয়ের বাইরের বাসা
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            )}

            {/* Conditional Building Dropdown */}
            {residentialMode === "RESIDENT" && buildings.length > 0 && (
              <div className="rounded-xl border border-[#DFF0E3] bg-[#FFF8E9]/50 p-3.5">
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
                    setFieldErrors((prev) => ({
                      ...prev,
                      custom_building_name: "",
                    }));
                  }}
                  buildingError={fieldErrors.building_id}
                  customNameError={fieldErrors.custom_building_name}
                />
              </div>
            )}

            {residentialMode === "NON_RESIDENT" && (
              <div className="rounded-xl border border-[#F5C65D] bg-[#FFF8E9] p-3.5 text-xs text-[#26352D]">
                অনাবাসিক অতিথি হিসেবে নিবন্ধনের জন্য কোনো বিল্ডিং ড্রপডাউন নির্বাচন করতে হবে না — নিচে আপনার <strong>বাড়ির পূর্ণ ঠিকানা</strong> লিখুন।
              </div>
            )}

            {/* Primary Contact Mobile */}
            <div>
              <label
                htmlFor="primary-contact-phone"
                className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-[#26352D]"
              >
                <Phone className="h-4 w-4 text-[#286B50]" />
                <span>
                  {registrationType === "FAMILY"
                    ? "পরিবারের প্রধান যোগাযোগ মোবাইল নম্বর *"
                    : "যোগাযোগের মোবাইল নম্বর *"}
                </span>
              </label>
              <input
                id="primary-contact-phone"
                type="tel"
                inputMode="tel"
                value={primaryPhone}
                onChange={(e) => {
                  setPrimaryPhone(e.target.value);
                  setFieldErrors((p) => ({ ...p, primary_phone: "" }));
                }}
                placeholder="017XXXXXXXX (১১ ডিজিটের মোবাইল নম্বর)"
                className="min-h-[48px] w-full rounded-xl border border-[#78A98B] bg-white px-3.5 text-base text-[#26352D] focus:border-[#286B50] focus:outline-none focus:ring-2 focus:ring-[#286B50]/20"
              />
              {fieldErrors.primary_phone && (
                <p className="mt-1 text-xs font-semibold text-[#B91C1C]">
                  {fieldErrors.primary_phone}
                </p>
              )}
              {duplicatePhoneFound && (
                <div
                  role="status"
                  className="mt-2 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
                  <p>
                    <strong>সতর্কতা:</strong> এই মোবাইল নম্বর (
                    <span className="font-mono">{normalizedPrimaryPhone}</span>)
                    দিয়ে ইতিপূর্বে একটি নিবন্ধন পাওয়া গেছে। অসাবধানতাবশত একই নিবন্ধন দুবার করবেন না।
                  </p>
                </div>
              )}
            </div>

            {/* Primary Address / Barir Address */}
            <div>
              <label
                htmlFor="primary-address"
                className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-[#26352D]"
              >
                <MapPin className="h-4 w-4 text-[#286B50]" />
                <span>
                  {residentialMode === "NON_RESIDENT"
                    ? "বাড়ির পূর্ণ ঠিকানা (বাসা/হোল্ডিং, রোড, এলাকা, জেলা) *"
                    : "বাসার ঠিকানা / ফ্ল্যাট ও রোড নম্বর *"}
                </span>
              </label>
              <textarea
                id="primary-address"
                rows={2}
                value={primaryAddress}
                onChange={(e) => {
                  setPrimaryAddress(e.target.value);
                  setFieldErrors((p) => ({ ...p, primary_address: "" }));
                }}
                placeholder={
                  residentialMode === "NON_RESIDENT"
                    ? "যেমন: বাসা-২৪, রোড-০৩, খিলগাঁও / মিরপুর, ঢাকা"
                    : "যেমন: ফ্ল্যাট ৩বি, রোড-০৫, সবুজবাগ, ঢাকা"
                }
                className="w-full rounded-xl border border-[#78A98B] bg-white px-3.5 py-2.5 text-base text-[#26352D] focus:border-[#286B50] focus:outline-none focus:ring-2 focus:ring-[#286B50]/20"
              />
              {fieldErrors.primary_address && (
                <p className="mt-1 text-xs font-semibold text-[#B91C1C]">
                  {fieldErrors.primary_address}
                </p>
              )}
            </div>
          </div>

          <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-between">
            <button
              type="button"
              onClick={() => goToStep(1)}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>পেছনে যান</span>
            </button>
            <button
              type="button"
              onClick={handleNextStep}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#286B50] px-6 text-sm font-bold text-white shadow-sm hover:bg-[#1E533E]"
            >
              <span>পরবর্তী ধাপ: অংশগ্রহণকারীর তথ্য</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* STEP 3: PARTICIPANT INFORMATION */}
      {wizardStep === 3 && (
        <div className="space-y-4">
          {/* Live Counter & Fee Banner */}
          <div className="rounded-2xl border border-[#286B50]/30 bg-gradient-to-r from-[#286B50] to-[#1D4E3B] p-4 text-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
                  <Users className="h-5 w-5 text-[#F5C65D]" />
                </span>
                <div>
                  <p className="text-xs text-[#DFF0E3]">
                    ধাপ ৩: অংশগ্রহণকারীদের তথ্য
                  </p>
                  <p className="text-sm font-bold sm:text-base">
                    মোট অংশগ্রহণকারী: {toBengaliDigits(members.length)} জন
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs text-[#DFF0E3]">সর্বমোট হিসাবকৃত ফি</p>
                <p className="text-2xl font-bold text-[#F5C65D]">
                  {formatBdt(totalFee, true)}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3.5">
            {members.map((member, index) => (
              <ParticipantCard
                key={member.localId}
                index={index}
                member={member}
                isPrimaryMember={index === 0}
                primaryPhone={primaryPhone}
                primaryAddress={primaryAddress}
                canRemove={registrationType === "FAMILY" && index > 0 && members.length > 1}
                isExpanded={
                  registrationType === "INDIVIDUAL" ||
                  members.length === 1 ||
                  expandedMemberIndex === index
                }
                feeTiers={feeTiers}
                clientRequestId={clientRequestId}
                errors={fieldErrors}
                onToggleExpand={() =>
                  setExpandedMemberIndex((cur) => (cur === index ? -1 : index))
                }
                onRemove={() => handleRemoveMember(index)}
                onChange={(patch) => updateMember(index, patch)}
                onAgeChange={(raw) => handleAgeInputChange(index, raw)}
              />
            ))}
          </div>

          {registrationType === "FAMILY" && (
            <button
              type="button"
              onClick={handleAddFamilyMember}
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#286B50]/50 bg-[#DFF0E3]/45 px-4 text-sm font-bold text-[#286B50] transition hover:border-[#286B50] hover:bg-[#DFF0E3]/80"
            >
              <Plus className="h-5 w-5" />
              <span>নতুন পরিবারের সদস্য যোগ করুন</span>
            </button>
          )}

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-between">
            <button
              type="button"
              onClick={() => goToStep(2)}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>পেছনে যান</span>
            </button>
            <button
              type="button"
              onClick={handleNextStep}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#286B50] px-6 text-sm font-bold text-white shadow-sm hover:bg-[#1E533E]"
            >
              <span>পরবর্তী ধাপ: পর্যালোচনা ও পেমেন্ট</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: REVIEW SUMMARY & PAYMENT */}
      {wizardStep === 4 && (
        <div className="space-y-5">
          {/* Review Summary Card with Per-Section Edit Buttons */}
          <section className="rounded-2xl border border-[#286B50]/25 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DFF0E3] pb-3">
              <div>
                <h2 className="text-lg font-bold text-[#286B50] sm:text-xl">
                  ধাপ ৪: তথ্য পর্যালোচনা ও পেমেন্ট
                </h2>
                <p className="text-xs text-slate-600">
                  জমা দেওয়ার আগে সকল তথ্য যাচাই করুন — প্রয়োজনে প্রতিটি অংশের পাশের &ldquo;সম্পাদনা&rdquo; বাটনে ক্লিক করুন।
                </p>
              </div>
              <span className="rounded-full bg-[#DFF0E3] px-3 py-1 text-xs font-bold text-[#286B50]">
                মোট সদস্য: {toBengaliDigits(members.length)} জন
              </span>
            </div>

            {/* Section A: Registration Type & Contact Summary */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-[#FFF8E9]/55 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#286B50]">নিবন্ধনের ধরন</p>
                  <button
                    type="button"
                    onClick={() => goToStep(1)}
                    className="inline-flex min-h-[32px] items-center gap-1 text-xs font-bold text-[#286B50] hover:underline"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>সম্পাদনা</span>
                  </button>
                </div>
                <p className="mt-1 text-sm font-bold text-[#26352D]">
                  {registrationType === "FAMILY"
                    ? "পারিবারিক নিবন্ধন"
                    : "ব্যক্তিগত / একক নিবন্ধন"}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-[#FFF8E9]/55 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#286B50]">আবাসিক ও যোগাযোগ</p>
                  <button
                    type="button"
                    onClick={() => goToStep(2)}
                    className="inline-flex min-h-[32px] items-center gap-1 text-xs font-bold text-[#286B50] hover:underline"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>সম্পাদনা</span>
                  </button>
                </div>
                <p className="mt-1 text-xs font-semibold text-[#26352D]">
                  {selectedBuildingDisplay} •{" "}
                  <span className="font-mono">{normalizedPrimaryPhone}</span>
                </p>
                <p className="mt-0.5 text-xs text-slate-600">{primaryAddress}</p>
              </div>
            </div>

            {/* Section B: Participants & Individual Fees Summary */}
            <div className="mt-4 rounded-xl border border-slate-200 p-3.5">
              <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <p className="text-xs font-bold text-[#286B50]">
                  অংশগ্রহণকারীদের তালিকা ও ব্যক্তিগত ফি
                </p>
                <button
                  type="button"
                  onClick={() => goToStep(3)}
                  className="inline-flex min-h-[32px] items-center gap-1 text-xs font-bold text-[#286B50] hover:underline"
                >
                  <Pencil className="h-3 w-3" />
                  <span>সদস্য সম্পাদনা</span>
                </button>
              </div>

              <div className="divide-y divide-slate-100">
                {members.map((m, idx) => {
                  const tier = tierMap.get(m.age_category_code);
                  return (
                    <div
                      key={m.localId}
                      className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#26352D]">
                          {toBengaliDigits(idx + 1)}. {m.name}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600">
                          বয়স: {toBengaliDigits(m.ageInput)} বছর ({tier?.label_bn}) • খাবার:{" "}
                          {m.food_preference}
                          {m.photo_url ? " • ছবি সংযুক্ত" : ""}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          ফোন: {getResolvedMemberPhone(idx, m)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="rounded-lg bg-[#DFF0E3] px-2.5 py-1 text-xs font-bold text-[#286B50]">
                          {formatBdt(tier?.fee_amount ?? 0, true)}
                        </span>
                        <button
                          type="button"
                          aria-label={`সদস্য ${toBengaliDigits(idx + 1)} সম্পাদনা করুন`}
                          onClick={() => {
                            setExpandedMemberIndex(idx);
                            goToStep(3);
                          }}
                          className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3">
                <span className="text-sm font-bold text-[#26352D]">
                  মোট নিবন্ধন ফি ({toBengaliDigits(members.length)} জন):
                </span>
                <span className="text-xl font-bold text-[#286B50]">
                  {formatBdt(totalFee, true)}
                </span>
              </div>
            </div>
          </section>

          {/* Payment Input Card */}
          <section className="rounded-2xl border border-[#286B50]/25 bg-white p-5 shadow-xs sm:p-6">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#286B50] sm:text-lg">
              <CreditCard className="h-5 w-5 text-[#B27B12]" />
              <span>পেমেন্ট তথ্য ও নির্দেশনা</span>
            </h2>

            <div className="mt-2.5 rounded-xl border border-[#F5C65D] bg-[#FFF8E9] px-3.5 py-2.5 text-xs font-semibold text-[#1B3A2B]">
              বর্তমান সম্ভাব্য পেমেন্ট অবস্থা: {expectedPaymentStatusNote}
            </div>

            {totalFee === 0 ? (
              <div className="mt-4 rounded-xl border border-[#78A98B] bg-[#DFF0E3]/60 p-4 text-sm font-bold text-[#286B50]">
                আপনার পরিবারের সকল সদস্য ফ্রি ক্যাটাগরির (০–৩ বছর) অন্তর্ভুক্ত। কোনো ফি পরিশোধের প্রয়োজন নেই।
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {activePaymentMethods.map((pm) => {
                    const pmCode = pm.code as PaymentMethod;
                    const active =
                      paymentMethod === pmCode ||
                      (paymentMethod === "BKASH_PRA" && pmCode === "BKASH");
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPaymentMethod(pmCode)}
                        aria-pressed={active}
                        className={`min-h-[48px] rounded-xl border px-3 py-2 text-xs font-bold transition sm:text-sm ${
                          active
                            ? "border-[#286B50] bg-[#286B50] text-white"
                            : "border-slate-300 bg-[#FFF8E9]/50 text-[#26352D] hover:border-[#286B50]"
                        }`}
                      >
                        {pmCode === "CASH" ? "পরে পরিশোধ / বুথে ক্যাশ (৪৮ ঘণ্টা)" : pm.name_bn}
                      </button>
                    );
                  })}
                </div>

                {selectedPaymentMaster && selectedPaymentMaster.payment_type === "MFS" && (
                  <div className="rounded-xl border border-[#286B50]/25 bg-[#DFF0E3]/40 p-4">
                    <p className="text-xs font-bold text-[#286B50]">
                      {selectedPaymentMaster.name_bn} পেমেন্ট নির্দেশনা
                      {selectedPaymentMaster.account_type
                        ? ` (${selectedPaymentMaster.account_type})`
                        : ""}
                      :
                    </p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs text-slate-600">প্রাপক নম্বর:</p>
                        <p className="font-mono text-lg font-extrabold text-[#286B50]">
                          {selectedPaymentMaster.receiving_account_number}
                        </p>
                        {selectedPaymentMaster.account_holder_name && (
                          <p className="text-xs font-bold text-[#1B3A2B]">
                            হিসাবের নাম: {selectedPaymentMaster.account_holder_name}
                          </p>
                        )}
                      </div>
                      {selectedPaymentMaster.receiving_account_number && (
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyAccount(
                              selectedPaymentMaster.receiving_account_number
                            )
                          }
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#286B50]/30 bg-white px-3.5 text-xs font-bold text-[#286B50] hover:bg-[#FFF8E9]"
                        >
                          {copiedBkash ? (
                            <>
                              <Check className="h-4 w-4 text-[#286B50]" />
                              <span>কপি হয়েছে</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-4 w-4" />
                              <span>নম্বর কপি করুন</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                    {selectedPaymentMaster.instructions_bn && (
                      <p className="mt-2 text-xs leading-relaxed text-[#26352D]">
                        {selectedPaymentMaster.instructions_bn}
                      </p>
                    )}
                  </div>
                )}

                {paymentMethod === "CASH" ? (
                  <div className="rounded-xl border border-amber-300 bg-[#FFF8E9] p-3.5 text-xs leading-relaxed text-amber-950">
                    পেমেন্ট ছাড়া বুকিং: আপনার টিকিট আগামী <strong>৪৮ ঘণ্টা</strong> সংরক্ষিত (BOOKED / UNPAID) থাকবে। নির্ধারিত সময়ের মধ্যে টিকিট চেক পেজ থেকে বিকাশ/নগদ TrxID জমা দিতে পারবেন অথবা কমিটির বুথে নগদ পরিশোধ করতে পারবেন।
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label
                          htmlFor="payment-sender-phone"
                          className="text-sm font-bold text-[#26352D]"
                        >
                          প্রেরকের মোবাইল নম্বর{" "}
                          <span className="text-[#B91C1C]">*</span>
                        </label>
                        {isValidBdPhone(normalizedPrimaryPhone) && (
                          <button
                            type="button"
                            onClick={() => setSenderPhone(normalizedPrimaryPhone)}
                            className="min-h-[36px] px-2 text-xs font-bold text-[#286B50] underline"
                          >
                            প্রধান মোবাইল নম্বর দিন
                          </button>
                        )}
                      </div>
                      <input
                        id="payment-sender-phone"
                        type="tel"
                        inputMode="tel"
                        value={senderPhone}
                        onChange={(e) => setSenderPhone(e.target.value)}
                        placeholder="যে নম্বর থেকে টাকা পাঠিয়েছেন (017XXXXXXXX)"
                        className="min-h-[48px] w-full rounded-xl border border-[#78A98B] bg-white px-3.5 text-base text-[#26352D] focus:border-[#286B50] focus:outline-none"
                      />
                      {fieldErrors.payment_sender_phone && (
                        <p className="mt-1 text-xs font-semibold text-[#B91C1C]">
                          {fieldErrors.payment_sender_phone}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="payment-trx-id"
                          className="mb-1.5 block text-sm font-bold text-[#26352D]"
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
                          className="min-h-[48px] w-full rounded-xl border border-[#78A98B] bg-white px-3.5 font-mono text-base uppercase text-[#26352D] focus:border-[#286B50] focus:outline-none"
                        />
                        {fieldErrors.payment_trx_id && (
                          <p className="mt-1 text-xs font-semibold text-[#B91C1C]">
                            {fieldErrors.payment_trx_id}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="payment-amount"
                          className="mb-1.5 block text-sm font-bold text-[#26352D]"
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
                          className="min-h-[48px] w-full rounded-xl border border-[#78A98B] bg-white px-3.5 text-base text-[#26352D] focus:border-[#286B50] focus:outline-none"
                        />
                        {fieldErrors.payment_amount && (
                          <p className="mt-1 text-xs font-semibold text-[#B91C1C]">
                            {fieldErrors.payment_amount}
                          </p>
                        )}
                      </div>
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
                          className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-[#26352D]"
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
                          placeholder="যেমন: পরিবারের রেফারেন্স"
                          className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-[#26352D]"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="payment-screenshot"
                        className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700"
                      >
                        <Camera className="h-3.5 w-3.5 text-[#286B50]" />
                        <span>পেমেন্ট স্ক্রিনশট আপলোড (ঐচ্ছিক)</span>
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
                              setFormError(
                                data?.message_bn || "স্ক্রিনশট আপলোড হয়নি।"
                              );
                            }
                          } finally {
                            setUploadingScreenshot(false);
                          }
                        }}
                        className="block w-full rounded-xl border border-slate-300 bg-white p-2 text-xs text-slate-700"
                      />
                      {uploadingScreenshot && (
                        <p className="mt-1 text-xs text-slate-500">
                          স্ক্রিনশট আপলোড হচ্ছে...
                        </p>
                      )}
                      {screenshotUrl && (
                        <p className="mt-1 text-xs font-semibold text-[#286B50]">
                          ✓ স্ক্রিনশট সংযুক্ত হয়েছে (কমিটি যাচাই করবেন)
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => goToStep(3)}
                disabled={submitting}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>পেছনে যান</span>
              </button>

              <button
                type="button"
                onClick={() => handleFinalSubmit(false)}
                disabled={submitting || uploadingScreenshot}
                className="inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#286B50] px-6 text-base font-bold text-white shadow-sm transition hover:bg-[#1E533E] disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>জমা হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-5 w-5 text-[#F5C65D]" />
                    <span>নিশ্চিত করে নিবন্ধন জমা দিন</span>
                  </>
                )}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
