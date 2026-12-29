"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  CreditCard,
  Edit3,
  Loader2,
  Plus,
  Power,
  ShieldCheck,
} from "lucide-react";
import type { PaymentMethodMasterRecord } from "@/types/picnic";

interface PaymentMethodMasterTabProps {
  isSuperAdmin: boolean;
}

export function PaymentMethodMasterTab({
  isSuperAdmin,
}: PaymentMethodMasterTabProps) {
  const [methods, setMethods] = useState<PaymentMethodMasterRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [nameBn, setNameBn] = useState("");
  const [paymentType, setPaymentType] = useState<"CASH" | "MFS" | "BANK" | "OTHER">("MFS");
  const [providerName, setProviderName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountHolder, setAccountHolder] = useState("");
  const [accountType, setAccountType] = useState("Personal");
  const [instructionsBn, setInstructionsBn] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [displayOrder, setDisplayOrder] = useState("4");

  const loadMethods = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/payment-methods?all=1");
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "পেমেন্ট মাধ্যম লোড করা যায়নি।");
        return;
      }
      setMethods(json.payment_methods || []);
    } catch {
      setError("নেটওয়ার্ক ত্রুটি হয়েছে।");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMethods();
  }, [loadMethods]);

  function startEdit(pm: PaymentMethodMasterRecord) {
    setEditingId(pm.id);
    setCode(pm.code);
    setNameBn(pm.name_bn);
    setPaymentType(pm.payment_type);
    setProviderName(pm.provider_name);
    setAccountNumber(pm.receiving_account_number);
    setAccountHolder(pm.account_holder_name);
    setAccountType(pm.account_type || "Personal");
    setInstructionsBn(pm.instructions_bn);
    setIsActive(pm.is_active);
    setDisplayOrder(String(pm.display_order));
    setError(null);
    setSuccess(null);
  }

  function resetForm() {
    setEditingId(null);
    setCode("");
    setNameBn("");
    setPaymentType("MFS");
    setProviderName("");
    setAccountNumber("");
    setAccountHolder("");
    setAccountType("Personal");
    setInstructionsBn("");
    setIsActive(true);
    setDisplayOrder(String(methods.length + 1));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setBusy(true);
    setError(null);
    setSuccess(null);

    try {
      const payload = editingId
        ? {
            id: editingId,
            name_bn: nameBn,
            payment_type: paymentType,
            provider_name: providerName,
            receiving_account_number: accountNumber,
            account_holder_name: accountHolder,
            account_type: accountType,
            instructions_bn: instructionsBn,
            is_active: isActive,
            display_order: Number.parseInt(displayOrder || "1", 10) || 1,
          }
        : {
            code,
            name_bn: nameBn,
            payment_type: paymentType,
            provider_name: providerName,
            receiving_account_number: accountNumber,
            account_holder_name: accountHolder,
            account_type: accountType,
            instructions_bn: instructionsBn,
            is_active: isActive,
            display_order: Number.parseInt(displayOrder || "10", 10) || 10,
          };

      const res = await fetch("/api/v1/admin/payment-methods", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "সংরক্ষণ করা যায়নি।");
        return;
      }
      setSuccess(
        editingId
          ? "পেমেন্ট মাধ্যম সফলভাবে হালনাগাদ হয়েছে।"
          : "নতুন পেমেন্ট মাধ্যম যুক্ত হয়েছে।"
      );
      resetForm();
      await loadMethods();
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive(pm: PaymentMethodMasterRecord) {
    if (!isSuperAdmin) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/v1/admin/payment-methods", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: pm.id,
          is_active: !pm.is_active,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "অবস্থা পরিবর্তন করা যায়নি।");
        return;
      }
      setSuccess(
        `${pm.name_bn} এখন ${!pm.is_active ? "সক্রিয়" : "নিষ্ক্রিয়"} করা হয়েছে।`
      );
      await loadMethods();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#286B50]/20 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-[#286B50]">
              <CreditCard className="h-5 w-5" />
              <span>পেমেন্ট মাধ্যম মাস্টার ডেটা (Payment Method Management)</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              পাবলিক নিবন্ধন, কমিটি বুথ এবং পে-লেটার স্ক্রিনে কেবল এখান থেকে সক্রিয়কৃত মাধ্যমগুলোই প্রদর্শিত হবে। পুরনো লেনদেনের ইতিহাস রক্ষার্থে কোনো মাধ্যম ডিলিট করা যায় না (Soft Deactivate)।
            </p>
          </div>
          {!isSuperAdmin && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>কেবল সুপার অ্যাডমিন পরিবর্তন করতে পারবেন</span>
            </span>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-red-300 bg-red-50 p-3 text-xs font-bold text-red-900"
          >
            {error}
          </div>
        )}
        {success && (
          <div className="mt-3 flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs font-bold text-emerald-900">
            <CheckCircle2 className="h-4 w-4" />
            <span>{success}</span>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-8 text-xs text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            <span>পেমেন্ট মাধ্যম লোড হচ্ছে...</span>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            {methods.map((pm) => (
              <div
                key={pm.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 ${
                  pm.is_active
                    ? "border-[#286B50]/35 bg-[#DFF0E3]/25"
                    : "border-slate-200 bg-slate-50"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-white px-2 py-0.5 font-mono text-xs font-bold text-[#286B50] ring-1 ring-[#286B50]/20">
                      {pm.code}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        pm.is_active
                          ? "bg-emerald-100 text-emerald-900"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {pm.is_active ? "সক্রিয় (Active)" : "নিষ্ক্রিয় (Inactive)"}
                    </span>
                  </div>

                  <h3 className="mt-2 text-base font-bold text-[#26352D]">
                    {pm.name_bn}{" "}
                    <span className="text-xs font-normal text-slate-500">
                      ({pm.provider_name})
                    </span>
                  </h3>

                  {pm.receiving_account_number ? (
                    <p className="mt-1.5 font-mono text-sm font-bold text-[#286B50]">
                      {pm.receiving_account_number}
                      {pm.account_type ? ` (${pm.account_type})` : ""}
                    </p>
                  ) : (
                    <p className="mt-1.5 text-xs italic text-slate-500">
                      {pm.payment_type === "CASH"
                        ? "প্রত্যক্ষ নগদ সংগ্রহ"
                        : "প্রাপক নম্বর সেট করা হয়নি"}
                    </p>
                  )}

                  {pm.account_holder_name && (
                    <p className="text-xs font-semibold text-slate-700">
                      {pm.account_holder_name}
                    </p>
                  )}
                  {pm.instructions_bn && (
                    <p className="mt-2 text-[11px] leading-relaxed text-slate-600">
                      {pm.instructions_bn}
                    </p>
                  )}
                </div>

                {isSuperAdmin && (
                  <div className="mt-3 flex gap-2 border-t border-black/5 pt-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => startEdit(pm)}
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl border border-[#286B50]/30 bg-white px-2.5 text-xs font-bold text-[#286B50] hover:bg-[#DFF0E3]/40"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>সম্পাদনা</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleActive(pm)}
                      className={`inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl px-3 text-xs font-bold ${
                        pm.is_active
                          ? "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                          : "bg-[#286B50] text-white hover:bg-[#1E533E]"
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      <span>{pm.is_active ? "বন্ধ করুন" : "চালু করুন"}</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {isSuperAdmin && (
        <form
          onSubmit={handleSave}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#1E3A8A]">
              <Plus className="h-4 w-4" />
              <span>
                {editingId
                  ? `পেমেন্ট মাধ্যম সম্পাদনা (${code})`
                  : "নতুন পেমেন্ট মাধ্যম যুক্ত করুন"}
              </span>
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-bold text-slate-600 underline"
              >
                বাতিল করে নতুন ফর্ম খুলুন
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input
              type="text"
              required
              disabled={Boolean(editingId)}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="কোড (যেমন: NAGAD)"
              className="min-h-[42px] rounded-xl border border-slate-300 px-3 font-mono text-sm uppercase disabled:bg-slate-100"
            />
            <input
              type="text"
              required
              value={nameBn}
              onChange={(e) => setNameBn(e.target.value)}
              placeholder="বাংলা নাম (যেমন: নগদ)"
              className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
            />
            <select
              value={paymentType}
              onChange={(e) =>
                setPaymentType(
                  e.target.value as "CASH" | "MFS" | "BANK" | "OTHER"
                )
              }
              className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="MFS">MFS (বিকাশ/নগদ/রকেট)</option>
              <option value="CASH">Cash (নগদ সংগ্রহ)</option>
              <option value="BANK">Bank Transfer</option>
              <option value="OTHER">অন্যান্য</option>
            </select>
            <input
              type="text"
              required
              value={providerName}
              onChange={(e) => setProviderName(e.target.value)}
              placeholder="প্রোভাইডার (bKash / Nagad)"
              className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input
              type="text"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder="প্রাপক নম্বর (যেমন: 01728837907)"
              className="min-h-[42px] rounded-xl border border-slate-300 px-3 font-mono text-sm"
            />
            <input
              type="text"
              value={accountHolder}
              onChange={(e) => setAccountHolder(e.target.value)}
              placeholder="হিসাবধারীর নাম"
              className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
            />
            <input
              type="text"
              value={accountType}
              onChange={(e) => setAccountType(e.target.value)}
              placeholder="অ্যাকাউন্ট ধরন (Personal/Merchant)"
              className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
            />
            <input
              type="number"
              value={displayOrder}
              onChange={(e) => setDisplayOrder(e.target.value)}
              placeholder="ক্রম (Order)"
              className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>

          <textarea
            rows={2}
            value={instructionsBn}
            onChange={(e) => setInstructionsBn(e.target.value)}
            placeholder="পেমেন্ট নির্দেশনা (বাংলায়)"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-[#26352D]">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 accent-[#286B50]"
              />
              <span>নিবন্ধন ও পেমেন্ট ফর্মে সক্রিয় (Active) রাখুন</span>
            </label>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#286B50] px-5 text-xs font-bold text-white hover:bg-[#1E533E] disabled:opacity-60"
            >
              {busy
                ? "সংরক্ষণ হচ্ছে..."
                : editingId
                  ? "পরিবর্তন সংরক্ষণ করুন"
                  : "নতুন মাধ্যম যুক্ত করুন"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
