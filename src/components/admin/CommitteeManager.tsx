"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Briefcase,
  Bus,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Gift,
  Layers,
  Loader2,
  Megaphone,
  Music,
  Phone,
  Plus,
  RefreshCw,
  Shield,
  Ticket,
  Trash2,
  Trees,
  Trophy,
  Upload,
  UserCheck,
  Users,
  Utensils,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { MemberAvatar } from "@/components/MemberAvatar";
import type {
  AdminCommitteeData,
  CommitteeDepartment,
  CommitteeGroup,
  CommitteeLayoutType,
  CommitteeMember,
  DepartmentIconKey,
  DepartmentMemberRole,
} from "@/types/committee";

const ICON_OPTIONS: Array<{
  key: DepartmentIconKey;
  label: string;
  Icon: LucideIcon;
}> = [
  { key: "ticket", label: "টিকেট", Icon: Ticket },
  { key: "utensils", label: "খাদ্য", Icon: Utensils },
  { key: "trophy", label: "খেলাধুলা", Icon: Trophy },
  { key: "trees", label: "ভেন্যু", Icon: Trees },
  { key: "music", label: "সাংস্কৃতিক", Icon: Music },
  { key: "bus", label: "পরিবহন", Icon: Bus },
  { key: "gift", label: "পুরস্কার", Icon: Gift },
  { key: "megaphone", label: "প্রচার", Icon: Megaphone },
  { key: "shield", label: "নিরাপত্তা", Icon: Shield },
  { key: "wallet", label: "অর্থ", Icon: Wallet },
  { key: "users", label: "দল", Icon: Users },
];

const LAYOUT_LABELS: Record<CommitteeLayoutType, string> = {
  GRID_MEMBERS: "সদস্য প্রোফাইল গ্রিড",
  DEPARTMENTS: "বিভাগীয় কার্ড গ্রিড",
  FEATURED_ADVISOR: "সার্বিক দিক নির্দেশনা ও উপদেষ্টা কার্ড",
};

const ROLE_LABELS: Record<DepartmentMemberRole, string> = {
  HEAD: "বিভাগীয় প্রধান",
  ASSISTANT_HEAD: "সহকারী প্রধান",
  MEMBER: "সদস্য",
};

function getDeptIcon(iconKey: DepartmentIconKey): LucideIcon {
  return ICON_OPTIONS.find((item) => item.key === iconKey)?.Icon ?? Users;
}

type ManagerTab = "members" | "departments" | "groups";

interface MemberDeptDraft {
  department_id: string;
  member_role: DepartmentMemberRole;
  role_label_bn: string;
}

interface DeptMemberDraft {
  member_id: string;
  member_role: DepartmentMemberRole;
  role_label_bn: string;
}

export function CommitteeManager() {
  const [data, setData] = useState<AdminCommitteeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ManagerTab>("members");
  const [groupFilter, setGroupFilter] = useState<string>("ALL");

  // Member modal state
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [memberGroupId, setMemberGroupId] = useState<string>("");
  const [memberName, setMemberName] = useState("");
  const [memberDesignation, setMemberDesignation] = useState("");
  const [memberPhone, setMemberPhone] = useState("");
  const [memberResponsibilities, setMemberResponsibilities] = useState("");
  const [memberBiography, setMemberBiography] = useState("");
  const [memberPhotoUrl, setMemberPhotoUrl] = useState("");
  const [memberLocalPreview, setMemberLocalPreview] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [memberOrder, setMemberOrder] = useState<number>(1);
  const [memberActive, setMemberActive] = useState<boolean>(true);
  const [memberDepts, setMemberDepts] = useState<MemberDeptDraft[]>([]);
  const [addDeptId, setAddDeptId] = useState<string>("");
  const [addDeptRole, setAddDeptRole] = useState<DepartmentMemberRole>("MEMBER");
  const [addDeptRoleLabel, setAddDeptRoleLabel] = useState<string>("");

  // Department modal state
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [editingDeptId, setEditingDeptId] = useState<string | null>(null);
  const [deptGroupId, setDeptGroupId] = useState<string>("");
  const [deptName, setDeptName] = useState("");
  const [deptIconKey, setDeptIconKey] = useState<DepartmentIconKey>("users");
  const [deptDescription, setDeptDescription] = useState("");
  const [deptResponsibilities, setDeptResponsibilities] = useState("");
  const [deptOrder, setDeptOrder] = useState<number>(1);
  const [deptActive, setDeptActive] = useState<boolean>(true);
  const [deptAssignments, setDeptAssignments] = useState<DeptMemberDraft[]>([]);
  const [addMemberId, setAddMemberId] = useState<string>("");
  const [addMemberRole, setAddMemberRole] = useState<DepartmentMemberRole>("MEMBER");
  const [addMemberRoleLabel, setAddMemberRoleLabel] = useState<string>("");

  // Group modal state
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [groupName, setGroupName] = useState("");
  const [groupSubtitle, setGroupSubtitle] = useState("");
  const [groupLayout, setGroupLayout] = useState<CommitteeLayoutType>("GRID_MEMBERS");
  const [groupOrder, setGroupOrder] = useState<number>(1);
  const [groupActive, setGroupActive] = useState<boolean>(true);

  const loadCommittee = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/committee");
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "কমিটির তথ্য লোড করা যায়নি।");
        return;
      }
      setData(json as AdminCommitteeData);
    } catch {
      setError("নেটওয়ার্ক ত্রুটি হয়েছে।");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCommittee();
  }, [loadCommittee]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMemberModalOpen(false);
        setDeptModalOpen(false);
        setGroupModalOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    return () => {
      if (memberLocalPreview) {
        URL.revokeObjectURL(memberLocalPreview);
      }
    };
  }, [memberLocalPreview]);

  const sortedGroups = useMemo(
    () =>
      [...(data?.groups ?? [])].sort((a, b) => a.display_order - b.display_order),
    [data?.groups]
  );

  const sortedDepartments = useMemo(
    () =>
      [...(data?.departments ?? [])].sort(
        (a, b) => a.display_order - b.display_order
      ),
    [data?.departments]
  );

  const sortedMembers = useMemo(() => {
    const members = [...(data?.members ?? [])].sort(
      (a, b) => a.display_order - b.display_order
    );
    if (groupFilter === "ALL") return members;
    if (groupFilter === "NONE") return members.filter((m) => !m.group_id);
    return members.filter((m) => m.group_id === groupFilter);
  }, [data?.members, groupFilter]);

  const groupMap = useMemo(() => {
    const map = new Map<string, CommitteeGroup>();
    for (const g of sortedGroups) map.set(g.id, g);
    return map;
  }, [sortedGroups]);

  const memberMap = useMemo(() => {
    const map = new Map<string, CommitteeMember>();
    for (const m of data?.members ?? []) map.set(m.id, m);
    return map;
  }, [data?.members]);

  const deptMap = useMemo(() => {
    const map = new Map<string, CommitteeDepartment>();
    for (const d of sortedDepartments) map.set(d.id, d);
    return map;
  }, [sortedDepartments]);

  // --- Member modal helpers ---
  function openNewMemberModal(preferredGroupId?: string) {
    setError(null);
    setNotice(null);
    setEditingMemberId(null);
    const defaultGroup =
      preferredGroupId ||
      (groupFilter !== "ALL" && groupFilter !== "NONE"
        ? groupFilter
        : sortedGroups[0]?.id ?? "");
    const existingCountInGroup = (data?.members ?? []).filter(
      (m) => m.group_id === defaultGroup
    ).length;
    setMemberGroupId(defaultGroup);
    setMemberName("");
    setMemberDesignation("");
    setMemberPhone("");
    setMemberResponsibilities("");
    setMemberBiography("");
    setMemberPhotoUrl("");
    if (memberLocalPreview) URL.revokeObjectURL(memberLocalPreview);
    setMemberLocalPreview(null);
    setMemberOrder(
      defaultGroup ? existingCountInGroup + 1 : (data?.members.length ?? 0) + 1
    );
    setMemberActive(true);
    setMemberDepts([]);
    setAddDeptId(sortedDepartments[0]?.id ?? "");
    setAddDeptRole("MEMBER");
    setAddDeptRoleLabel("");
    setMemberModalOpen(true);
  }

  function openEditMemberModal(member: CommitteeMember) {
    setError(null);
    setNotice(null);
    setEditingMemberId(member.id);
    setMemberGroupId(member.group_id ?? "");
    setMemberName(member.name_bn);
    setMemberDesignation(member.designation_bn);
    setMemberPhone(member.phone || "");
    setMemberResponsibilities(member.responsibilities_bn || "");
    setMemberBiography(member.biography_bn || "");
    setMemberPhotoUrl(member.photo_url || "");
    if (memberLocalPreview) URL.revokeObjectURL(memberLocalPreview);
    setMemberLocalPreview(null);
    setMemberOrder(member.display_order);
    setMemberActive(member.is_active);
    const existingDepts = (data?.assignments ?? [])
      .filter((a) => a.member_id === member.id)
      .map((a) => ({
        department_id: a.department_id,
        member_role: a.member_role,
        role_label_bn: a.role_label_bn || "",
      }));
    setMemberDepts(existingDepts);
    setAddDeptId(sortedDepartments[0]?.id ?? "");
    setAddDeptRole("MEMBER");
    setAddDeptRoleLabel("");
    setMemberModalOpen(true);
  }

  async function handleMemberPhotoSelect(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      setError("শুধুমাত্র JPG, PNG অথবা WebP ফরম্যাটের ছবি আপলোড করুন।");
      e.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("ছবির আকার সর্বোচ্চ ৫ MB হতে পারবে।");
      e.target.value = "";
      return;
    }

    const objUrl = URL.createObjectURL(file);
    if (memberLocalPreview) URL.revokeObjectURL(memberLocalPreview);
    setMemberLocalPreview(objUrl);
    setUploadingPhoto(true);

    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/v1/admin/committee/upload", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "ছবি আপলোড করা যায়নি।");
        return;
      }
      setMemberPhotoUrl(json.url as string);
      setNotice("ছবি আপলোড হয়েছে — প্রিভিউ দেখে 'সংরক্ষণ করুন' চাপুন।");
    } catch {
      setError("ছবি আপলোডের সময় নেটওয়ার্ক ত্রুটি হয়েছে।");
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  }

  function addDeptToMemberDraft() {
    if (!addDeptId) return;
    if (memberDepts.some((d) => d.department_id === addDeptId)) {
      setError("এই বিভাগটি ইতোমধ্যে যুক্ত করা হয়েছে।");
      return;
    }
    setError(null);
    setMemberDepts((prev) => [
      ...prev,
      {
        department_id: addDeptId,
        member_role: addDeptRole,
        role_label_bn: addDeptRoleLabel.trim(),
      },
    ]);
    setAddDeptRoleLabel("");
  }

  async function saveMemberForm(e: React.FormEvent) {
    e.preventDefault();
    if (!memberName.trim() || !memberDesignation.trim()) {
      setError("সদস্যের নাম এবং পদবি অবশ্যই লিখুন।");
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        entity: "member",
        ...(editingMemberId ? { id: editingMemberId } : {}),
        group_id: memberGroupId ? memberGroupId : null,
        name_bn: memberName.trim(),
        designation_bn: memberDesignation.trim(),
        phone: memberPhone.trim(),
        biography_bn: memberBiography.trim(),
        responsibilities_bn: memberResponsibilities.trim(),
        photo_url: memberPhotoUrl.trim() ? memberPhotoUrl.trim() : null,
        display_order: Number(memberOrder) || 1,
        is_active: memberActive,
        departments: memberDepts,
      };
      const res = await fetch("/api/v1/admin/committee", {
        method: editingMemberId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "সদস্য সংরক্ষণ করা যায়নি।");
        return;
      }
      setMemberModalOpen(false);
      setNotice(
        editingMemberId
          ? "সদস্যের তথ্য সফলভাবে হালনাগাদ হয়েছে।"
          : "নতুন সদস্য সফলভাবে যুক্ত হয়েছে।"
      );
      await loadCommittee();
    } catch {
      setError("সংরক্ষণের সময় নেটওয়ার্ক ত্রুটি হয়েছে।");
    } finally {
      setBusy(false);
    }
  }

  async function toggleMemberActive(member: CommitteeMember) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/committee", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "member",
          id: member.id,
          is_active: !member.is_active,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "অবস্থা পরিবর্তন করা যায়নি।");
        return;
      }
      setNotice("সদস্যের প্রদর্শন অবস্থা হালনাগাদ হয়েছে।");
      await loadCommittee();
    } finally {
      setBusy(false);
    }
  }

  async function moveMemberOrder(member: CommitteeMember, direction: -1 | 1) {
    const newOrder = Math.max(1, member.display_order + direction);
    if (newOrder === member.display_order) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/committee", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "member",
          id: member.id,
          display_order: newOrder,
        }),
      });
      if (res.ok) await loadCommittee();
    } finally {
      setBusy(false);
    }
  }

  // --- Department modal helpers ---
  function openNewDepartmentModal() {
    setError(null);
    setNotice(null);
    setEditingDeptId(null);
    const defaultDeptGroup =
      sortedGroups.find((g) => g.layout_type === "DEPARTMENTS")?.id ??
      sortedGroups[0]?.id ??
      "";
    setDeptGroupId(defaultDeptGroup);
    setDeptName("");
    setDeptIconKey("users");
    setDeptDescription("");
    setDeptResponsibilities("");
    setDeptOrder(sortedDepartments.length + 1);
    setDeptActive(true);
    setDeptAssignments([]);
    setAddMemberId(data?.members[0]?.id ?? "");
    setAddMemberRole("MEMBER");
    setAddMemberRoleLabel("");
    setDeptModalOpen(true);
  }

  function openEditDepartmentModal(dept: CommitteeDepartment) {
    setError(null);
    setNotice(null);
    setEditingDeptId(dept.id);
    setDeptGroupId(dept.group_id);
    setDeptName(dept.name_bn);
    setDeptIconKey(dept.icon_key);
    setDeptDescription(dept.description_bn || "");
    setDeptResponsibilities(dept.responsibilities_bn || "");
    setDeptOrder(dept.display_order);
    setDeptActive(dept.is_active);
    const existingMembers = (data?.assignments ?? [])
      .filter((a) => a.department_id === dept.id)
      .map((a) => ({
        member_id: a.member_id,
        member_role: a.member_role,
        role_label_bn: a.role_label_bn || "",
      }));
    setDeptAssignments(existingMembers);
    setAddMemberId(data?.members[0]?.id ?? "");
    setAddMemberRole("MEMBER");
    setAddMemberRoleLabel("");
    setDeptModalOpen(true);
  }

  function addMemberToDeptDraft() {
    if (!addMemberId) return;
    if (deptAssignments.some((a) => a.member_id === addMemberId)) {
      setError("এই সদস্য ইতোমধ্যে বিভাগে যুক্ত আছেন।");
      return;
    }
    setError(null);
    setDeptAssignments((prev) => [
      ...prev,
      {
        member_id: addMemberId,
        member_role: addMemberRole,
        role_label_bn: addMemberRoleLabel.trim(),
      },
    ]);
    setAddMemberRoleLabel("");
  }

  async function saveDepartmentForm(e: React.FormEvent) {
    e.preventDefault();
    if (!deptGroupId || !deptName.trim()) {
      setError("বিভাগের স্তর ও নাম অবশ্যই দিন।");
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        entity: "department",
        ...(editingDeptId ? { id: editingDeptId } : {}),
        group_id: deptGroupId,
        name_bn: deptName.trim(),
        icon_key: deptIconKey,
        description_bn: deptDescription.trim(),
        responsibilities_bn: deptResponsibilities.trim(),
        display_order: Number(deptOrder) || 1,
        is_active: deptActive,
        ...(editingDeptId ? { assignments: deptAssignments } : {}),
      };

      const res = await fetch("/api/v1/admin/committee", {
        method: editingDeptId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "বিভাগ সংরক্ষণ করা যায়নি।");
        return;
      }

      // If newly created and has member assignments drafted, immediately apply them via PATCH
      if (!editingDeptId && json.department?.id && deptAssignments.length > 0) {
        await fetch("/api/v1/admin/committee", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            entity: "department",
            id: json.department.id,
            assignments: deptAssignments,
          }),
        });
      }

      setDeptModalOpen(false);
      setNotice(
        editingDeptId
          ? "বিভাগ ও দায়িত্বপ্রাপ্ত সদস্যদের তথ্য হালনাগাদ হয়েছে।"
          : "নতুন বিভাগ সফলভাবে যুক্ত হয়েছে।"
      );
      await loadCommittee();
    } catch {
      setError("সংরক্ষণের সময় নেটওয়ার্ক ত্রুটি হয়েছে।");
    } finally {
      setBusy(false);
    }
  }

  async function toggleDepartmentActive(dept: CommitteeDepartment) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/committee", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "department",
          id: dept.id,
          is_active: !dept.is_active,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "বিভাগের অবস্থা পরিবর্তন করা যায়নি।");
        return;
      }
      setNotice("বিভাগের প্রদর্শন অবস্থা হালনাগাদ হয়েছে।");
      await loadCommittee();
    } finally {
      setBusy(false);
    }
  }

  async function moveDepartmentOrder(
    dept: CommitteeDepartment,
    direction: -1 | 1
  ) {
    const newOrder = Math.max(1, dept.display_order + direction);
    if (newOrder === dept.display_order) return;
    setBusy(true);
    try {
      const res = await fetch("/api/v1/admin/committee", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "department",
          id: dept.id,
          display_order: newOrder,
        }),
      });
      if (res.ok) await loadCommittee();
    } finally {
      setBusy(false);
    }
  }

  // --- Group modal helpers ---
  function openNewGroupModal() {
    setError(null);
    setNotice(null);
    setEditingGroupId(null);
    setGroupName("");
    setGroupSubtitle("");
    setGroupLayout("GRID_MEMBERS");
    setGroupOrder(sortedGroups.length + 1);
    setGroupActive(true);
    setGroupModalOpen(true);
  }

  function openEditGroupModal(group: CommitteeGroup) {
    setError(null);
    setNotice(null);
    setEditingGroupId(group.id);
    setGroupName(group.name_bn);
    setGroupSubtitle(group.subtitle_bn || "");
    setGroupLayout(group.layout_type);
    setGroupOrder(group.display_order);
    setGroupActive(group.is_active);
    setGroupModalOpen(true);
  }

  async function saveGroupForm(e: React.FormEvent) {
    e.preventDefault();
    if (!groupName.trim()) {
      setError("কমিটি স্তরের নাম লিখুন।");
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/committee", {
        method: editingGroupId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "group",
          ...(editingGroupId ? { id: editingGroupId } : {}),
          name_bn: groupName.trim(),
          subtitle_bn: groupSubtitle.trim(),
          layout_type: groupLayout,
          display_order: Number(groupOrder) || 1,
          is_active: groupActive,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "স্তর সংরক্ষণ করা যায়নি।");
        return;
      }
      setGroupModalOpen(false);
      setNotice(
        editingGroupId
          ? "কমিটি স্তর সফলভাবে হালনাগাদ হয়েছে।"
          : "নতুন কমিটি স্তর যুক্ত হয়েছে।"
      );
      await loadCommittee();
    } catch {
      setError("সংরক্ষণের সময় নেটওয়ার্ক ত্রুটি হয়েছে।");
    } finally {
      setBusy(false);
    }
  }

  async function toggleGroupActive(group: CommitteeGroup) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/committee", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "group",
          id: group.id,
          is_active: !group.is_active,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "স্তরের অবস্থা পরিবর্তন করা যায়নি।");
        return;
      }
      setNotice("কমিটি স্তরের দৃশ্যমানতা হালনাগাদ হয়েছে।");
      await loadCommittee();
    } finally {
      setBusy(false);
    }
  }

  if (loading && !data) {
    return (
      <div className="flex min-h-[240px] items-center justify-center rounded-2xl border border-slate-200 bg-white p-8">
        <Loader2 className="h-6 w-6 animate-spin text-[#286B50]" />
        <span className="ml-2 text-sm font-medium text-slate-600">
          কমিটির তথ্য লোড হচ্ছে...
        </span>
      </div>
    );
  }

  const effectivePhotoPreview =
    memberLocalPreview || (memberPhotoUrl.trim() ? memberPhotoUrl.trim() : null);

  return (
    <div className="space-y-5">
      {/* Status alerts */}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
        >
          {error}
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Top stats + refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#78A98B]/40 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap gap-3 text-xs sm:text-sm">
          <span className="rounded-lg bg-[#DFF0E3] px-3 py-1.5 font-semibold text-[#286B50]">
            স্তর: {data?.groups.length ?? 0}টি
          </span>
          <span className="rounded-lg bg-[#FFF8E9] px-3 py-1.5 font-semibold text-[#26352D] border border-[#F5C65D]/60">
            সদস্য: {data?.members.length ?? 0} জন
          </span>
          <span className="rounded-lg bg-slate-100 px-3 py-1.5 font-semibold text-slate-700">
            বিভাগ: {data?.departments.length ?? 0}টি
          </span>
        </div>
        <button
          type="button"
          onClick={loadCommittee}
          disabled={loading || busy}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          রিফ্রেশ
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("members")}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
            activeTab === "members"
              ? "bg-[#286B50] text-white shadow-sm"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <UserCheck className="h-4 w-4" />
          সদস্যবৃন্দ ও ছবি
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("departments")}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
            activeTab === "departments"
              ? "bg-[#286B50] text-white shadow-sm"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Briefcase className="h-4 w-4" />
          বিভাগীয় ব্যবস্থাপনা
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("groups")}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
            activeTab === "groups"
              ? "bg-[#286B50] text-white shadow-sm"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Layers className="h-4 w-4" />
          কমিটি স্তরসমূহ
        </button>
      </div>

      {/* TAB 1: MEMBERS */}
      {activeTab === "members" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
              <label
                htmlFor="committee-group-filter"
                className="text-sm font-semibold text-slate-700"
              >
                স্তর অনুযায়ী দেখুন:
              </label>
              <select
                id="committee-group-filter"
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-800"
              >
                <option value="ALL">সকল সদস্য</option>
                {sortedGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name_bn}
                  </option>
                ))}
                <option value="NONE">শুধুমাত্র বিভাগীয় সদস্য</option>
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              {(() => {
                const advisorGroup = sortedGroups.find(
                  (g) => g.code === "LEVEL_4" || g.layout_type === "FEATURED_ADVISOR"
                );
                return advisorGroup ? (
                  <button
                    type="button"
                    onClick={() => openNewMemberModal(advisorGroup.id)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#286B50] bg-[#FFF8E9] px-4 py-2.5 text-sm font-bold text-[#286B50] shadow-sm hover:bg-[#DFF0E3]"
                  >
                    <Plus className="h-4 w-4" />
                    উপদেষ্টা / দিকনির্দেশক যুক্ত করুন
                  </button>
                ) : null;
              })()}
              <button
                type="button"
                onClick={() => openNewMemberModal()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#286B50] px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#1f553f]"
              >
                <Plus className="h-4 w-4" />
                নতুন সদস্য যুক্ত করুন
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {sortedMembers.map((member) => {
              const group = member.group_id ? groupMap.get(member.group_id) : null;
              const assignedDepts = (data?.assignments ?? []).filter(
                (a) => a.member_id === member.id
              );
              return (
                <div
                  key={member.id}
                  className={`flex flex-col justify-between gap-4 rounded-2xl border bg-white p-4 shadow-sm ${
                    member.is_active
                      ? "border-[#78A98B]/40"
                      : "border-slate-200 opacity-75"
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <MemberAvatar
                      key={member.photo_url || member.id}
                      src={member.photo_url}
                      alt={member.name_bn}
                      sizeClass="h-20 w-20"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-[#DFF0E3] px-2 py-0.5 text-xs font-bold text-[#286B50]">
                          ক্রম #{member.display_order}
                        </span>
                        {group && (
                          <span className="rounded-md bg-[#FFF8E9] px-2 py-0.5 text-xs font-semibold text-[#26352D] border border-[#F5C65D]/60">
                            {group.name_bn}
                          </span>
                        )}
                        {!member.is_active && (
                          <span className="rounded-md bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700">
                            লুকানো
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-[#26352D]">
                        {member.name_bn}
                      </h3>
                      <p className="text-sm font-medium text-[#286B50]">
                        {member.designation_bn}
                      </p>
                      {member.phone && (
                        <p className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-800">
                          <Phone className="h-3 w-3" />
                          <span>{member.phone}</span>
                        </p>
                      )}
                      {assignedDepts.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {assignedDepts.map((a) => {
                            const dept = deptMap.get(a.department_id);
                            return (
                              <span
                                key={a.id}
                                className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700"
                              >
                                {dept?.name_bn || "বিভাগ"} ({a.role_label_bn || ROLE_LABELS[a.member_role]})
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="উপরে তুলুন"
                        disabled={busy || member.display_order <= 1}
                        onClick={() => moveMemberOrder(member, -1)}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="নিচে নামান"
                        disabled={busy}
                        onClick={() => moveMemberOrder(member, 1)}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => toggleMemberActive(member)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {member.is_active ? (
                          <>
                            <EyeOff className="h-4 w-4" />
                            লুকান
                          </>
                        ) : (
                          <>
                            <Eye className="h-4 w-4" />
                            প্রকাশ করুন
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditMemberModal(member)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#286B50] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1f553f]"
                      >
                        <Edit3 className="h-4 w-4" />
                        সম্পাদনা ও ছবি
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: DEPARTMENTS */}
      {activeTab === "departments" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-sm text-slate-600">
              প্রতিটি বিভাগে প্রধান, সহকারী প্রধান ও একাধিক সদস্য যুক্ত করুন। একই ব্যক্তি একাধিক বিভাগে থাকতে পারবেন।
            </p>
            <button
              type="button"
              onClick={openNewDepartmentModal}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#286B50] px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#1f553f]"
            >
              <Plus className="h-4 w-4" />
              নতুন বিভাগ যুক্ত করুন
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {sortedDepartments.map((dept) => {
              const IconComp = getDeptIcon(dept.icon_key);
              const deptMembers = (data?.assignments ?? []).filter(
                (a) => a.department_id === dept.id
              );
              return (
                <div
                  key={dept.id}
                  className={`flex flex-col justify-between gap-4 rounded-2xl border bg-white p-4 shadow-sm ${
                    dept.is_active
                      ? "border-[#78A98B]/40"
                      : "border-slate-200 opacity-75"
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#DFF0E3] text-[#286B50]">
                          <IconComp className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded bg-[#FFF8E9] px-2 py-0.5 text-xs font-bold text-[#26352D] border border-[#F5C65D]/60">
                              #{dept.display_order}
                            </span>
                            {!dept.is_active && (
                              <span className="rounded bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700">
                                লুকানো
                              </span>
                            )}
                          </div>
                          <h3 className="text-base font-bold text-[#26352D]">
                            {dept.name_bn}
                          </h3>
                        </div>
                      </div>
                    </div>

                    {dept.description_bn && (
                      <p className="text-sm text-slate-600">{dept.description_bn}</p>
                    )}

                    <div className="pt-1">
                      {deptMembers.length === 0 ? (
                        <span className="inline-block rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                          দায়িত্বপ্রাপ্ত সদস্য যুক্ত হবে
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {deptMembers.map((a) => {
                            const m = memberMap.get(a.member_id);
                            return (
                              <span
                                key={a.id}
                                className="inline-flex items-center gap-1 rounded-full bg-[#DFF0E3]/80 px-2.5 py-1 text-xs font-semibold text-[#286B50]"
                              >
                                {m?.name_bn || "সদস্য"} —{" "}
                                {a.role_label_bn || ROLE_LABELS[a.member_role]}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="বিভাগ উপরে তুলুন"
                        disabled={busy || dept.display_order <= 1}
                        onClick={() => moveDepartmentOrder(dept, -1)}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="বিভাগ নিচে নামান"
                        disabled={busy}
                        onClick={() => moveDepartmentOrder(dept, 1)}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => toggleDepartmentActive(dept)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {dept.is_active ? (
                          <>
                            <EyeOff className="h-4 w-4" />
                            লুকান
                          </>
                        ) : (
                          <>
                            <Eye className="h-4 w-4" />
                            প্রকাশ করুন
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditDepartmentModal(dept)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#286B50] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1f553f]"
                      >
                        <Edit3 className="h-4 w-4" />
                        সম্পাদনা ও সদস্য
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: GROUPS / LEVELS */}
      {activeTab === "groups" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-sm text-slate-600">
              কমিটির মূল স্তরগুলোর শিরোনাম, প্রদর্শন ক্রম এবং দৃশ্যমানতা নিয়ন্ত্রণ করুন।
            </p>
            <button
              type="button"
              onClick={openNewGroupModal}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#286B50] px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#1f553f]"
            >
              <Plus className="h-4 w-4" />
              নতুন স্তর যুক্ত করুন
            </button>
          </div>

          <div className="space-y-3">
            {sortedGroups.map((group) => {
              const memberCount = (data?.members ?? []).filter(
                (m) => m.group_id === group.id
              ).length;
              const deptCount = (data?.departments ?? []).filter(
                (d) => d.group_id === group.id
              ).length;
              return (
                <div
                  key={group.id}
                  className={`flex flex-col justify-between gap-4 rounded-2xl border bg-white p-4 shadow-sm sm:flex-row sm:items-center ${
                    group.is_active
                      ? "border-[#78A98B]/40"
                      : "border-slate-200 opacity-75"
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-[#DFF0E3] px-2.5 py-0.5 text-xs font-bold text-[#286B50]">
                        স্তর #{group.display_order}
                      </span>
                      <span className="rounded bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        {LAYOUT_LABELS[group.layout_type]}
                      </span>
                      {!group.is_active && (
                        <span className="rounded bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                          লুকানো
                        </span>
                      )}
                    </div>
                    <h3 className="text-lg font-bold text-[#26352D]">
                      {group.name_bn}
                    </h3>
                    {group.subtitle_bn && (
                      <p className="text-sm text-slate-600">{group.subtitle_bn}</p>
                    )}
                    <p className="text-xs font-medium text-slate-500">
                      যুক্ত সদস্য: {memberCount} জন • বিভাগ: {deptCount}টি
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => toggleGroupActive(group)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {group.is_active ? (
                        <>
                          <EyeOff className="h-4 w-4" />
                          লুকান
                        </>
                      ) : (
                        <>
                          <Eye className="h-4 w-4" />
                          প্রকাশ করুন
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditGroupModal(group)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#286B50] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1f553f]"
                    >
                      <Edit3 className="h-4 w-4" />
                      সম্পাদনা
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MEMBER ADD / EDIT MODAL */}
      {memberModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="member-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-6"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#78A98B]/50 bg-[#FFF8E9] p-5 shadow-2xl sm:p-6">
            <div className="flex items-center justify-between border-b border-[#78A98B]/30 pb-3">
              <h2
                id="member-modal-title"
                className="text-lg font-bold text-[#286B50]"
              >
                {editingMemberId ? "সদস্য সম্পাদনা ও ছবি আপলোড" : "নতুন সদস্য যুক্ত করুন"}
              </h2>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setMemberModalOpen(false)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={saveMemberForm} className="mt-4 space-y-4">
              {/* Photo upload & preview card */}
              <div className="flex flex-col items-center gap-4 rounded-2xl border border-[#78A98B]/40 bg-white p-4 sm:flex-row">
                <MemberAvatar
                  key={effectivePhotoPreview || "placeholder-preview"}
                  src={effectivePhotoPreview}
                  alt={memberName || "সদস্য প্রিভিউ"}
                  sizeClass="h-28 w-28"
                  priority
                />
                <div className="flex-1 space-y-2.5 text-center sm:text-left">
                  <p className="text-sm font-bold text-[#26352D]">
                    প্রোফাইল ছবি (প্রিভিউ)
                  </p>
                  <p className="text-xs text-slate-600">
                    JPG, PNG বা WebP (সর্বোচ্চ ৫ MB)। ছবি না দিলে সাধারণ অ্যাভাটার প্রদর্শিত হবে।
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                    <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-[#286B50] px-4 py-2 text-xs font-bold text-white hover:bg-[#1f553f]">
                      {uploadingPhoto ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Upload className="h-4 w-4" />
                      )}
                      {memberPhotoUrl ? "ছবি পরিবর্তন করুন" : "ছবি আপলোড করুন"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleMemberPhotoSelect}
                        disabled={uploadingPhoto}
                        className="sr-only"
                      />
                    </label>
                    {(memberPhotoUrl || memberLocalPreview) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (memberLocalPreview) URL.revokeObjectURL(memberLocalPreview);
                          setMemberLocalPreview(null);
                          setMemberPhotoUrl("");
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                      >
                        <Trash2 className="h-4 w-4" />
                        ছবি সরান
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    সদস্যের নাম *
                  </label>
                  <input
                    type="text"
                    required
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    placeholder="যেমন: প্রদীপ কির্ত্তনীয়া"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    পদবি *
                  </label>
                  <input
                    type="text"
                    required
                    value={memberDesignation}
                    onChange={(e) => setMemberDesignation(e.target.value)}
                    placeholder="যেমন: আহ্বায়ক"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  মোবাইল নম্বর (ওয়ান-ক্লিক কল বাটনের জন্য — ঐচ্ছিক)
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  value={memberPhone}
                  onChange={(e) => setMemberPhone(e.target.value)}
                  placeholder="যেমন: 01711-000000"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-base"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    মূল কমিটি স্তর
                  </label>
                  <select
                    value={memberGroupId}
                    onChange={(e) => setMemberGroupId(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  >
                    <option value="">শুধুমাত্র বিভাগীয় সদস্য (মূল স্তরে নয়)</option>
                    {sortedGroups
                      .filter((g) => g.layout_type !== "DEPARTMENTS")
                      .map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name_bn}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    প্রদর্শন ক্রম
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={memberOrder}
                    onChange={(e) => setMemberOrder(Number(e.target.value) || 1)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  দায়িত্বের বিবরণ (ঐচ্ছিক)
                </label>
                <textarea
                  rows={2}
                  value={memberResponsibilities}
                  onChange={(e) => setMemberResponsibilities(e.target.value)}
                  placeholder="দায়িত্ব ও কর্মপরিধি লিখুন"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  সংক্ষিপ্ত পরিচিতি / বায়োগ্রাফি (ঐচ্ছিক)
                </label>
                <textarea
                  rows={2}
                  value={memberBiography}
                  onChange={(e) => setMemberBiography(e.target.value)}
                  placeholder="সদস্যের সংক্ষিপ্ত পরিচিতি লিখুন"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                />
              </div>

              {/* Multi-department assignments */}
              <div className="space-y-3 rounded-2xl border border-[#78A98B]/40 bg-white p-4">
                <p className="text-xs font-bold text-[#286B50]">
                  বিভাগীয় দায়িত্বসমূহ (একজন সদস্য একাধিক বিভাগে যুক্ত হতে পারবেন)
                </p>
                {memberDepts.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {memberDepts.map((item) => {
                      const dept = deptMap.get(item.department_id);
                      return (
                        <span
                          key={item.department_id}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#DFF0E3] px-3 py-1 text-xs font-semibold text-[#286B50]"
                        >
                          <span>
                            {dept?.name_bn || item.department_id} —{" "}
                            {item.role_label_bn || ROLE_LABELS[item.member_role]}
                          </span>
                          <button
                            type="button"
                            aria-label="বিভাগ সরান"
                            onClick={() =>
                              setMemberDepts((prev) =>
                                prev.filter(
                                  (d) => d.department_id !== item.department_id
                                )
                              )
                            }
                            className="rounded-full p-0.5 hover:bg-[#286B50]/15"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <select
                    value={addDeptId}
                    onChange={(e) => setAddDeptId(e.target.value)}
                    className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  >
                    {sortedDepartments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name_bn}
                      </option>
                    ))}
                  </select>
                  <select
                    value={addDeptRole}
                    onChange={(e) =>
                      setAddDeptRole(e.target.value as DepartmentMemberRole)
                    }
                    className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  >
                    <option value="HEAD">বিভাগীয় প্রধান</option>
                    <option value="ASSISTANT_HEAD">সহকারী প্রধান</option>
                    <option value="MEMBER">সদস্য</option>
                  </select>
                  <button
                    type="button"
                    onClick={addDeptToMemberDraft}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#286B50] bg-[#DFF0E3]/60 px-3 py-2 text-xs font-bold text-[#286B50] hover:bg-[#DFF0E3]"
                  >
                    <Plus className="h-4 w-4" />
                    বিভাগ যোগ করুন
                  </button>
                </div>
              </div>

              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2">
                <input
                  type="checkbox"
                  checked={memberActive}
                  onChange={(e) => setMemberActive(e.target.checked)}
                  className="h-5 w-5 accent-[#286B50]"
                />
                <span className="text-sm font-semibold text-slate-700">
                  ল্যান্ডিং পেজে সক্রিয়ভাবে প্রদর্শন করুন
                </span>
              </label>

              <div className="flex flex-wrap justify-end gap-2 border-t border-[#78A98B]/30 pt-3">
                <button
                  type="button"
                  onClick={() => setMemberModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={busy || uploadingPhoto}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#286B50] px-5 py-2 text-sm font-bold text-white hover:bg-[#1f553f] disabled:opacity-60"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DEPARTMENT ADD / EDIT MODAL */}
      {deptModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="dept-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-6"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#78A98B]/50 bg-[#FFF8E9] p-5 shadow-2xl sm:p-6">
            <div className="flex items-center justify-between border-b border-[#78A98B]/30 pb-3">
              <h2
                id="dept-modal-title"
                className="text-lg font-bold text-[#286B50]"
              >
                {editingDeptId ? "বিভাগ সম্পাদনা ও সদস্য বণ্টন" : "নতুন বিভাগ যুক্ত করুন"}
              </h2>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setDeptModalOpen(false)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={saveDepartmentForm} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    বিভাগের নাম *
                  </label>
                  <input
                    type="text"
                    required
                    value={deptName}
                    onChange={(e) => setDeptName(e.target.value)}
                    placeholder="যেমন: খাদ্য ও আপ্যায়ন ব্যবস্থাপনা"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    প্রদর্শন ক্রম
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={deptOrder}
                    onChange={(e) => setDeptOrder(Number(e.target.value) || 1)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  কমিটি স্তর
                </label>
                <select
                  value={deptGroupId}
                  onChange={(e) => setDeptGroupId(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                >
                  {sortedGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name_bn}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  আইকন নির্বাচন করুন
                </label>
                <div className="flex flex-wrap gap-2">
                  {ICON_OPTIONS.map(({ key, label, Icon }) => {
                    const selected = deptIconKey === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setDeptIconKey(key)}
                        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                          selected
                            ? "border-[#286B50] bg-[#DFF0E3] text-[#286B50]"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  সংক্ষিপ্ত বিবরণ
                </label>
                <input
                  type="text"
                  value={deptDescription}
                  onChange={(e) => setDeptDescription(e.target.value)}
                  placeholder="কার্ডে প্রদর্শিত সংক্ষিপ্ত বিবরণ"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  বিস্তারিত দায়িত্ব
                </label>
                <textarea
                  rows={2}
                  value={deptResponsibilities}
                  onChange={(e) => setDeptResponsibilities(e.target.value)}
                  placeholder="এই বিভাগের দায়িত্বগুলো বিস্তারিত লিখুন"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                />
              </div>

              {/* Department member assignments */}
              <div className="space-y-3 rounded-2xl border border-[#78A98B]/40 bg-white p-4">
                <p className="text-xs font-bold text-[#286B50]">
                  দায়িত্বপ্রাপ্ত সদস্যগণ (একাধিক সদস্য এবং অন্য স্তরের সদস্যকেও যুক্ত করা যাবে)
                </p>

                {deptAssignments.length > 0 && (
                  <div className="space-y-2">
                    {deptAssignments.map((item) => {
                      const m = memberMap.get(item.member_id);
                      return (
                        <div
                          key={item.member_id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#FFF8E9]/60 px-3 py-2"
                        >
                          <div className="flex items-center gap-2.5">
                            <MemberAvatar
                              key={m?.photo_url || item.member_id}
                              src={m?.photo_url}
                              alt={m?.name_bn || "সদস্য"}
                              sizeClass="h-10 w-10"
                            />
                            <div>
                              <p className="text-sm font-bold text-[#26352D]">
                                {m?.name_bn || item.member_id}
                              </p>
                              <p className="text-xs font-medium text-[#286B50]">
                                {item.role_label_bn || ROLE_LABELS[item.member_role]}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setDeptAssignments((prev) =>
                                prev.filter((a) => a.member_id !== item.member_id)
                              )
                            }
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            সরান
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <select
                    value={addMemberId}
                    onChange={(e) => setAddMemberId(e.target.value)}
                    className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  >
                    {(data?.members ?? []).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name_bn} ({m.designation_bn})
                      </option>
                    ))}
                  </select>
                  <select
                    value={addMemberRole}
                    onChange={(e) =>
                      setAddMemberRole(e.target.value as DepartmentMemberRole)
                    }
                    className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  >
                    <option value="HEAD">বিভাগীয় প্রধান</option>
                    <option value="ASSISTANT_HEAD">সহকারী প্রধান</option>
                    <option value="MEMBER">সদস্য</option>
                  </select>
                  <button
                    type="button"
                    onClick={addMemberToDeptDraft}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#286B50] bg-[#DFF0E3]/60 px-3 py-2 text-xs font-bold text-[#286B50] hover:bg-[#DFF0E3]"
                  >
                    <Plus className="h-4 w-4" />
                    সদস্য যুক্ত করুন
                  </button>
                </div>
              </div>

              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2">
                <input
                  type="checkbox"
                  checked={deptActive}
                  onChange={(e) => setDeptActive(e.target.checked)}
                  className="h-5 w-5 accent-[#286B50]"
                />
                <span className="text-sm font-semibold text-slate-700">
                  ল্যান্ডিং পেজে বিভাগ কার্ডটি প্রদর্শন করুন
                </span>
              </label>

              <div className="flex flex-wrap justify-end gap-2 border-t border-[#78A98B]/30 pt-3">
                <button
                  type="button"
                  onClick={() => setDeptModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#286B50] px-5 py-2 text-sm font-bold text-white hover:bg-[#1f553f] disabled:opacity-60"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* GROUP ADD / EDIT MODAL */}
      {groupModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="group-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-6"
        >
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#78A98B]/50 bg-[#FFF8E9] p-5 shadow-2xl sm:p-6">
            <div className="flex items-center justify-between border-b border-[#78A98B]/30 pb-3">
              <h2
                id="group-modal-title"
                className="text-lg font-bold text-[#286B50]"
              >
                {editingGroupId ? "কমিটি স্তর সম্পাদনা" : "নতুন কমিটি স্তর যুক্ত করুন"}
              </h2>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setGroupModalOpen(false)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={saveGroupForm} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  স্তরের নাম *
                </label>
                <input
                  type="text"
                  required
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="যেমন: সার্বিক ব্যবস্থাপনা"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  উপ-শিরোনাম
                </label>
                <input
                  type="text"
                  value={groupSubtitle}
                  onChange={(e) => setGroupSubtitle(e.target.value)}
                  placeholder="যেমন: মূল পরিচালনা কমিটি"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    লেআউট ধরন
                  </label>
                  <select
                    value={groupLayout}
                    onChange={(e) =>
                      setGroupLayout(e.target.value as CommitteeLayoutType)
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  >
                    <option value="GRID_MEMBERS">সদস্য প্রোফাইল গ্রিড</option>
                    <option value="DEPARTMENTS">বিভাগীয় কার্ড গ্রিড</option>
                    <option value="FEATURED_ADVISOR">
                      সার্বিক দিক নির্দেশনা ও উপদেষ্টা কার্ড
                    </option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    প্রদর্শন ক্রম
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={groupOrder}
                    onChange={(e) => setGroupOrder(Number(e.target.value) || 1)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </div>
              </div>

              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2">
                <input
                  type="checkbox"
                  checked={groupActive}
                  onChange={(e) => setGroupActive(e.target.checked)}
                  className="h-5 w-5 accent-[#286B50]"
                />
                <span className="text-sm font-semibold text-slate-700">
                  ল্যান্ডিং পেজে প্রদর্শন করুন
                </span>
              </label>

              <div className="flex flex-wrap justify-end gap-2 border-t border-[#78A98B]/30 pt-3">
                <button
                  type="button"
                  onClick={() => setGroupModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#286B50] px-5 py-2 text-sm font-bold text-white hover:bg-[#1f553f] disabled:opacity-60"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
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
