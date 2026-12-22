"use client";

import { useEffect, useState } from "react";
import {
  Award,
  Bus,
  ChevronDown,
  Gift,
  Megaphone,
  Music,
  Phone,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trees,
  Trophy,
  Users,
  Utensils,
  Wallet,
  X,
} from "lucide-react";
import { MemberAvatar } from "@/components/MemberAvatar";
import { toBengaliDigits } from "@/lib/bengali";
import type {
  CommitteeMember,
  DepartmentIconKey,
  HydratedCommitteeDepartment,
  PublicCommitteeShowcaseData,
} from "@/types/committee";

function DepartmentIcon({
  iconKey,
  className = "h-5 w-5",
}: {
  iconKey: DepartmentIconKey;
  className?: string;
}) {
  const map = {
    ticket: Ticket,
    utensils: Utensils,
    trophy: Trophy,
    trees: Trees,
    music: Music,
    bus: Bus,
    gift: Gift,
    megaphone: Megaphone,
    shield: ShieldCheck,
    wallet: Wallet,
    users: Users,
  };
  const Icon = map[iconKey] || Users;
  return <Icon className={className} />;
}

function formatDialHref(phone: string): string {
  return `tel:${phone.replace(/[\s-]+/g, "")}`;
}

export function CommitteeShowcase({
  data,
}: {
  data: PublicCommitteeShowcaseData;
}) {
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    () =>
      Object.fromEntries(data.groups.map((g) => [g.id, true]))
  );
  const [selectedMember, setSelectedMember] = useState<CommitteeMember | null>(
    null
  );
  const [selectedDept, setSelectedDept] =
    useState<HydratedCommitteeDepartment | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (selectedMember) {
          setSelectedMember(null);
        } else if (selectedDept) {
          setSelectedDept(null);
        }
      }
    }
    if (selectedMember || selectedDept) {
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }
  }, [selectedMember, selectedDept]);

  function toggleGroup(groupId: string) {
    setExpandedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  }

  if (!data.groups || data.groups.length === 0) {
    return null;
  }

  return (
    <section id="committee" aria-labelledby="committee-heading">
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DFF0E3] px-3 py-1 text-xs font-bold text-[#286B50]">
            <Users className="h-3.5 w-3.5" />
            <span>উৎসব আয়োজক পর্ষদ</span>
          </span>
          <h2
            id="committee-heading"
            className="mt-2 text-2xl font-bold text-[#286B50] sm:text-3xl"
          >
            কমিটি ও সাংগঠনিক কাঠামো
          </h2>
          <p className="mt-1 text-sm text-[#26352D]/80">
            যাঁদের আন্তরিক শ্রম ও নেতৃত্বে সাজানো হচ্ছে সার্বজনীন আনন্দ ভ্রমণ ২০২৭
          </p>
        </div>
      </div>

      {/* Hierarchy Stack with Connecting Visual Stems */}
      <div className="relative space-y-6">
        {data.groups.map((group, groupIdx) => {
          const isExpanded = expandedGroups[group.id] ?? true;
          const isExecutiveLead = group.code === "LEVEL_1" || groupIdx === 0;
          const isAdvisor =
            !isExecutiveLead && group.layout_type === "FEATURED_ADVISOR";
          const isDepartments = group.layout_type === "DEPARTMENTS";
          const hasMoreBelow = groupIdx < data.groups.length - 1;

          return (
            <div key={group.id} className="relative">
              {/* Vertical Connector Line to Next Level */}
              {hasMoreBelow && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-6 left-7 top-14 w-0.5 bg-gradient-to-b from-[#78A98B] to-[#DFF0E3] sm:left-9"
                />
              )}

              <div
                data-testid={`committee-level-${groupIdx + 1}`}
                className={`relative overflow-hidden rounded-3xl transition-shadow ${
                  isExecutiveLead
                    ? "border-2 border-[#286B50] bg-gradient-to-br from-[#FFF8E9] via-white to-[#DFF0E3]/65 shadow-lg ring-2 ring-[#F5C65D]/45"
                    : "border border-[#78A98B]/35 bg-white shadow-sm"
                }`}
              >
                {/* Level Header (Expand/Collapse Trigger) */}
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={isExpanded}
                  className={`flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors sm:px-6 ${
                    isExecutiveLead
                      ? "bg-[#286B50] text-white hover:bg-[#225B44]"
                      : "hover:bg-[#DFF0E3]/30"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl text-sm font-bold shadow-xs ${
                        isExecutiveLead
                          ? "bg-[#F5C65D] text-[#1B4936]"
                          : "bg-[#286B50] text-[#F5C65D]"
                      }`}
                    >
                      {toBengaliDigits(groupIdx + 1)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3
                          className={`font-bold ${
                            isExecutiveLead
                              ? "text-lg text-white sm:text-xl"
                              : "text-base text-[#286B50] sm:text-lg"
                          }`}
                        >
                          {group.name_bn}
                        </h3>
                        {isExecutiveLead && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#F5C65D] px-2.5 py-0.5 text-[11px] font-extrabold text-[#1B4936]">
                            <Award className="h-3 w-3" />
                            <span>মূল নির্বাহী পর্ষদ</span>
                          </span>
                        )}
                      </div>
                      {group.subtitle_bn && (
                        <p
                          className={`truncate text-xs sm:text-sm ${
                            isExecutiveLead
                              ? "text-[#DFF0E3]"
                              : "text-[#26352D]/70"
                          }`}
                        >
                          {group.subtitle_bn}
                        </p>
                      )}
                    </div>
                  </div>

                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                      isExecutiveLead
                        ? "bg-white/15 text-[#F5C65D]"
                        : "bg-[#DFF0E3] text-[#286B50]"
                    }`}
                  >
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${
                        isExpanded ? "rotate-180" : ""
                      }`}
                    />
                  </span>
                </button>

                {/* Level Body */}
                {isExpanded && (
                  <div className="border-t border-[#78A98B]/20 px-4 py-5 sm:px-6">
                    {/* FEATURED ADVISOR / সার্বিক দিক নির্দেশনা (Level 4) */}
                    {isAdvisor ? (
                      group.members.length === 0 ? (
                        <p className="rounded-2xl border border-dashed border-[#F5C65D] bg-white/80 py-6 text-center text-sm text-[#26352D]/70">
                          উপদেষ্টামণ্ডলীর সদস্য শীঘ্রই যুক্ত হবে।
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                          {group.members.map((member, mIdx) => {
                            const isLead = mIdx === 0;
                            return (
                              <div
                                key={member.id}
                                role="button"
                                tabIndex={0}
                                onClick={() => setSelectedMember(member)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    setSelectedMember(member);
                                  }
                                }}
                                className={`group flex min-h-[120px] w-full cursor-pointer flex-col items-center gap-4 rounded-3xl border-2 border-[#F5C65D]/70 bg-white/95 p-5 text-center shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#286B50] hover:shadow-md ${
                                  isLead
                                    ? "sm:col-span-2 lg:col-span-3 sm:flex-row sm:text-left"
                                    : ""
                                }`}
                              >
                                <MemberAvatar
                                  src={member.photo_url}
                                  alt={member.name_bn}
                                  sizeClass={
                                    isLead
                                      ? "h-28 w-28 sm:h-32 sm:w-32 ring-4 ring-[#F5C65D]/40"
                                      : "h-20 w-20 sm:h-24 sm:w-24 ring-2 ring-[#F5C65D]/40"
                                  }
                                />
                                <div className="min-w-0 flex-1">
                                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F5C65D] px-3 py-0.5 text-xs font-bold text-[#26352D]">
                                    <Award className="h-3.5 w-3.5" />
                                    <span>{member.designation_bn}</span>
                                  </span>
                                  <h4
                                    className={`mt-2 font-bold text-[#286B50] group-hover:underline ${
                                      isLead
                                        ? "text-xl sm:text-2xl"
                                        : "text-base sm:text-lg"
                                    }`}
                                  >
                                    {member.name_bn}
                                  </h4>
                                  {member.responsibilities_bn && (
                                    <p
                                      className={`mt-1.5 leading-relaxed text-[#26352D]/80 ${
                                        isLead
                                          ? "text-sm"
                                          : "line-clamp-2 text-xs"
                                      }`}
                                    >
                                      {member.responsibilities_bn}
                                    </p>
                                  )}
                                  <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                                    {member.phone && (
                                      <a
                                        href={formatDialHref(member.phone)}
                                        onClick={(e) => e.stopPropagation()}
                                        aria-label={`${member.name_bn}-কে কল করুন`}
                                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#286B50] px-3.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#1E533E]"
                                      >
                                        <Phone className="h-3.5 w-3.5 text-[#F5C65D]" />
                                        <span className="font-mono">{member.phone}</span>
                                      </a>
                                    )}
                                    <span className="inline-block text-xs font-bold text-[#286B50]">
                                      বিস্তারিত প্রোফাইল দেখুন →
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )
                    ) : isDepartments ? (
                      /* 10 DEPARTMENTS GRID (Level 2) */
                      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                        {group.departments.map((dept) => (
                          <div
                            key={dept.id}
                            data-testid="department-card"
                            className="flex min-h-[140px] flex-col justify-between rounded-2xl border border-[#78A98B]/35 bg-[#FFF8E9]/60 p-4 text-left transition-all hover:border-[#286B50] hover:shadow-md"
                          >
                            <div>
                              <button
                                type="button"
                                onClick={() => setSelectedDept(dept)}
                                className="group w-full text-left focus:outline-none"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#286B50] text-[#F5C65D] transition-colors group-hover:bg-[#1E533E]">
                                    <DepartmentIcon iconKey={dept.icon_key} />
                                  </span>
                                  <span
                                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                      dept.members.length > 0
                                        ? "bg-[#DFF0E3] text-[#286B50]"
                                        : "bg-white text-[#26352D]/70 ring-1 ring-[#78A98B]/40"
                                    }`}
                                  >
                                    {dept.members.length > 0
                                      ? `${toBengaliDigits(dept.members.length)} জন সদস্য`
                                      : "সদস্য যুক্ত হবে"}
                                  </span>
                                </div>
                                <h4 className="mt-3 text-sm font-bold leading-snug text-[#286B50] group-hover:underline sm:text-base">
                                  {dept.name_bn}
                                </h4>
                                <p className="mt-1 line-clamp-2 text-xs text-[#26352D]/75">
                                  {dept.description_bn}
                                </p>
                              </button>

                              {/* Directly Visible Department Members (Click photo/name for Detail Profile) */}
                              {dept.members.length > 0 && (
                                <div className="mt-3 space-y-1.5 border-t border-[#78A98B]/20 pt-2.5">
                                  {dept.members.map((dm) => (
                                    <div
                                      key={dm.assignment_id}
                                      className="flex items-center justify-between gap-1.5 rounded-xl border border-[#78A98B]/25 bg-white/95 p-1.5 shadow-2xs transition-colors hover:border-[#286B50] hover:bg-[#DFF0E3]/45"
                                    >
                                      <button
                                        type="button"
                                        onClick={() => setSelectedMember(dm.member)}
                                        data-testid="dept-member-trigger"
                                        aria-label={`${dm.member.name_bn}-এর বিস্তারিত প্রোফাইল দেখুন`}
                                        className="group/member flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 text-left"
                                      >
                                        <MemberAvatar
                                          src={dm.member.photo_url}
                                          alt={dm.member.name_bn}
                                          sizeClass="h-10 w-10 ring-2 ring-[#DFF0E3] group-hover/member:ring-[#286B50]"
                                        />
                                        <div className="min-w-0 flex-1">
                                          <p className="truncate text-xs font-bold text-[#26352D] group-hover/member:text-[#286B50] sm:text-sm">
                                            {dm.member.name_bn}
                                          </p>
                                          <p className="truncate text-[11px] font-medium text-[#286B50]/85">
                                            {dm.role_label_bn}
                                            {dm.member.designation_bn
                                              ? ` • ${dm.member.designation_bn}`
                                              : ""}
                                          </p>
                                        </div>
                                      </button>

                                      {dm.member.phone && (
                                        <a
                                          href={formatDialHref(dm.member.phone)}
                                          aria-label={`${dm.member.name_bn}-কে কল করুন (${dm.member.phone})`}
                                          title={`কল করুন: ${dm.member.phone}`}
                                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#DFF0E3] text-[#286B50] transition-colors hover:bg-[#286B50] hover:text-white"
                                        >
                                          <Phone className="h-4 w-4" />
                                        </a>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => setSelectedDept(dept)}
                              className="mt-3 flex min-h-[40px] w-full items-center justify-between border-t border-[#78A98B]/20 pt-2 text-[11px] font-bold text-[#286B50] hover:underline"
                            >
                              <span>দায়িত্ব ও বিস্তারিত দেখুন</span>
                              <span aria-hidden="true">→</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : group.members.length === 0 ? (
                      <p className="rounded-2xl border border-dashed border-[#78A98B]/50 bg-[#FFF8E9]/60 py-6 text-center text-sm font-medium text-[#26352D]/70">
                        এই পর্যায়ের সদস্যবৃন্দ শীঘ্রই যুক্ত করা হবে।
                      </p>
                    ) : (
                      /* MEMBERS GRID (Level 1 Highlighted + Uniform Levels 3, 4, 5) */
                      <div
                        className={`grid grid-cols-2 gap-3 sm:grid-cols-3 ${
                          group.members.length >= 5
                            ? "lg:grid-cols-5"
                            : group.members.length === 4
                              ? "lg:grid-cols-4"
                              : "lg:grid-cols-3"
                        }`}
                      >
                        {group.members.map((member) => (
                          <div
                            key={member.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => setSelectedMember(member)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                setSelectedMember(member);
                              }
                            }}
                            data-testid="committee-member-card"
                            className={`group flex cursor-pointer flex-col items-center justify-between rounded-2xl p-3.5 text-center transition-all hover:-translate-y-0.5 hover:shadow-md ${
                              isExecutiveLead
                                ? "min-h-[195px] border-2 border-[#F5C65D]/80 bg-white shadow-sm hover:border-[#286B50]"
                                : "min-h-[170px] border border-[#78A98B]/30 bg-[#FFF8E9]/50 hover:border-[#286B50] hover:bg-[#DFF0E3]/45"
                            }`}
                          >
                            <div className="flex flex-col items-center">
                              <MemberAvatar
                                src={member.photo_url}
                                alt={member.name_bn}
                                sizeClass={
                                  isExecutiveLead
                                    ? "h-24 w-24 sm:h-28 sm:w-28 ring-4 ring-[#F5C65D]/45"
                                    : "h-20 w-20 sm:h-24 sm:w-24"
                                }
                              />
                              <h4
                                className={`mt-3 font-bold leading-snug group-hover:text-[#286B50] ${
                                  isExecutiveLead
                                    ? "text-base text-[#286B50] sm:text-lg"
                                    : "text-sm text-[#26352D] sm:text-base"
                                }`}
                              >
                                {member.name_bn}
                              </h4>
                              <p
                                className={`mt-1 text-xs font-semibold leading-snug ${
                                  isExecutiveLead
                                    ? "rounded-full bg-[#286B50] px-2.5 py-0.5 text-[#F5C65D]"
                                    : "text-[#286B50]"
                                }`}
                              >
                                {member.designation_bn}
                              </p>
                            </div>
                            {member.phone && (
                              <a
                                href={formatDialHref(member.phone)}
                                onClick={(e) => e.stopPropagation()}
                                aria-label={`${member.name_bn}-কে কল করুন (${member.phone})`}
                                className="mt-2.5 inline-flex min-h-[38px] max-w-full items-center justify-center gap-1 rounded-full border border-[#286B50]/30 bg-[#DFF0E3] px-2.5 py-1 text-[11px] font-bold text-[#1B4936] transition-colors hover:bg-[#286B50] hover:text-white"
                              >
                                <Phone className="h-3 w-3 shrink-0" />
                                <span className="truncate font-mono">{member.phone}</span>
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* DEPARTMENT DETAIL MODAL */}
      {selectedDept && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="dept-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setSelectedDept(null)}
        >
          <div
            className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#78A98B]/40 bg-[#FFF8E9] p-5 shadow-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#78A98B]/25 pb-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#286B50] text-[#F5C65D]">
                  <DepartmentIcon iconKey={selectedDept.icon_key} />
                </span>
                <div>
                  <h3
                    id="dept-modal-title"
                    className="text-lg font-bold text-[#286B50]"
                  >
                    {selectedDept.name_bn}
                  </h3>
                  <p className="text-xs text-[#26352D]/75">
                    {selectedDept.description_bn}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDept(null)}
                aria-label="বন্ধ করুন"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[#286B50] shadow-xs hover:bg-[#DFF0E3]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 rounded-2xl border border-[#78A98B]/30 bg-white p-4">
              <p className="text-xs font-bold text-[#286B50]">
                বিভাগীয় দায়িত্বসমূহ
              </p>
              <p className="mt-1 text-sm leading-relaxed text-[#26352D]">
                {selectedDept.responsibilities_bn || selectedDept.description_bn}
              </p>
            </div>

            <div className="mt-4">
              <h4 className="mb-2.5 text-sm font-bold text-[#286B50]">
                দায়িত্বপ্রাপ্ত সদস্যবৃন্দ
              </h4>

              {selectedDept.members.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#78A98B] bg-[#DFF0E3]/50 p-5 text-center text-sm font-semibold text-[#286B50]">
                  দায়িত্বপ্রাপ্ত সদস্য যুক্ত হবে
                </div>
              ) : (
                <div className="space-y-2.5">
                  {selectedDept.members.map((dm) => (
                    <div
                      key={dm.assignment_id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setSelectedDept(null);
                        setSelectedMember(dm.member);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedDept(null);
                          setSelectedMember(dm.member);
                        }
                      }}
                      className="flex min-h-[68px] w-full cursor-pointer items-center gap-3 rounded-2xl border border-[#78A98B]/30 bg-white p-3 text-left shadow-xs transition-colors hover:border-[#286B50] hover:bg-[#DFF0E3]/40"
                    >
                      <MemberAvatar
                        src={dm.member.photo_url}
                        alt={dm.member.name_bn}
                        sizeClass="h-14 w-14"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-[#26352D]">
                            {dm.member.name_bn}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              dm.member_role === "HEAD"
                                ? "bg-[#F5C65D] text-[#26352D]"
                                : dm.member_role === "ASSISTANT_HEAD"
                                  ? "bg-[#286B50] text-white"
                                  : "bg-[#DFF0E3] text-[#286B50]"
                            }`}
                          >
                            {dm.role_label_bn}
                          </span>
                        </div>
                        <p className="truncate text-xs text-[#286B50]">
                          {dm.member.designation_bn}
                        </p>
                      </div>
                      {dm.member.phone && (
                        <a
                          href={formatDialHref(dm.member.phone)}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`${dm.member.name_bn}-কে কল করুন`}
                          className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl bg-[#286B50] px-3 text-xs font-bold text-white hover:bg-[#1E533E]"
                        >
                          <Phone className="h-3.5 w-3.5 text-[#F5C65D]" />
                          <span className="hidden sm:inline font-mono">{dm.member.phone}</span>
                          <span className="sm:hidden">কল</span>
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MEMBER PROFILE MODAL */}
      {selectedMember && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="member-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setSelectedMember(null)}
        >
          <div
            className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-3xl border-2 border-[#F5C65D] bg-[#FFF8E9] p-5 shadow-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedMember(null)}
                aria-label="প্রোফাইল বন্ধ করুন"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#286B50] shadow-xs hover:bg-[#DFF0E3]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-col items-center text-center">
              <MemberAvatar
                src={selectedMember.photo_url}
                alt={selectedMember.name_bn}
                sizeClass="h-32 w-32 ring-4 ring-[#F5C65D]/60"
                priority
              />
              <h3
                id="member-modal-title"
                className="mt-4 text-xl font-bold text-[#286B50]"
              >
                {selectedMember.name_bn}
              </h3>
              <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#DFF0E3] px-3.5 py-1 text-xs font-bold text-[#286B50]">
                <Sparkles className="h-3.5 w-3.5 text-[#286B50]" />
                <span>{selectedMember.designation_bn}</span>
              </span>
              {selectedMember.phone && (
                <a
                  href={formatDialHref(selectedMember.phone)}
                  className="mt-3 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-[#286B50] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#1E533E]"
                >
                  <Phone className="h-4 w-4 text-[#F5C65D]" />
                  <span>কল করুন: <span className="font-mono">{selectedMember.phone}</span></span>
                </a>
              )}
            </div>

            {selectedMember.responsibilities_bn && (
              <div className="mt-4 rounded-2xl border border-[#78A98B]/30 bg-white p-4">
                <p className="text-xs font-bold text-[#286B50]">দায়িত্ব</p>
                <p className="mt-1 text-sm leading-relaxed text-[#26352D]">
                  {selectedMember.responsibilities_bn}
                </p>
              </div>
            )}

            {selectedMember.biography_bn && (
              <div className="mt-3 rounded-2xl border border-[#78A98B]/30 bg-white p-4">
                <p className="text-xs font-bold text-[#286B50]">সংক্ষিপ্ত পরিচিতি</p>
                <p className="mt-1 text-sm leading-relaxed text-[#26352D]">
                  {selectedMember.biography_bn}
                </p>
              </div>
            )}

            {(data.member_departments[selectedMember.id]?.length ?? 0) > 0 && (
              <div className="mt-3 rounded-2xl border border-[#78A98B]/30 bg-white p-4">
                <p className="text-xs font-bold text-[#286B50]">
                  সংশ্লিষ্ট বিভাগসমূহ
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {data.member_departments[selectedMember.id].map((md) => (
                    <span
                      key={`${md.department_id}-${md.member_role}`}
                      className="rounded-full bg-[#DFF0E3] px-2.5 py-1 text-xs font-semibold text-[#286B50]"
                    >
                      {md.department_name_bn} ({md.role_label_bn})
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
