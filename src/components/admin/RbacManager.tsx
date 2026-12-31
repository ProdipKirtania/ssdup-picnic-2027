"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckSquare,
  Edit3,
  Loader2,
  Plus,
  Save,
  Shield,
  ShieldCheck,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from "lucide-react";
import {
  CONFIGURABLE_ROLES,
  HISHAB_FORBIDDEN_PERMISSIONS,
  type PermissionCategoryGroup,
} from "@/lib/auth/permission-catalog";
import { toBengaliDigits } from "@/lib/bengali";
import type {
  AdminPermission,
  AdminUserAccountRecord,
  PermissionMode,
  RolePermissionTemplateRecord,
  UserRole,
} from "@/types/admin";

interface RbacOverviewPayload {
  roles: RolePermissionTemplateRecord[];
  users: AdminUserAccountRecord[];
  permission_tree: PermissionCategoryGroup[];
}

function PermissionCheckboxTree({
  tree,
  selected,
  disabled = false,
  blockedCodes = [],
  onChange,
}: {
  tree: PermissionCategoryGroup[];
  selected: AdminPermission[];
  disabled?: boolean;
  blockedCodes?: AdminPermission[];
  onChange: (next: AdminPermission[]) => void;
}) {
  const selectedSet = new Set(selected);
  const blockedSet = new Set(blockedCodes);

  function toggleCategory(group: PermissionCategoryGroup) {
    if (disabled) return;
    const codes = group.items.map((i) => i.code).filter((c) => !blockedSet.has(c));
    const allChecked = codes.length > 0 && codes.every((c) => selectedSet.has(c));
    const next = new Set(selectedSet);
    if (allChecked) {
      for (const c of codes) next.delete(c);
    } else {
      for (const c of codes) next.add(c);
    }
    onChange(Array.from(next));
  }

  function toggleLeaf(code: AdminPermission) {
    if (disabled || blockedSet.has(code)) return;
    const next = new Set(selectedSet);
    if (next.has(code)) {
      next.delete(code);
    } else {
      next.add(code);
    }
    onChange(Array.from(next));
  }

  return (
    <div className="space-y-3">
      {tree.map((group) => {
        const codes = group.items.map((i) => i.code);
        const checkedCount = codes.filter((c) => selectedSet.has(c)).length;
        const allChecked = checkedCount === codes.length && codes.length > 0;
        const partial = checkedCount > 0 && checkedCount < codes.length;

        return (
          <div
            key={group.key}
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
          >
            <label
              className={`flex min-h-[50px] cursor-pointer items-center justify-between gap-3 bg-slate-50 px-4 py-2.5 ${
                disabled ? "cursor-not-allowed opacity-75" : "hover:bg-blue-50/50"
              }`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={allChecked}
                  ref={(el) => {
                    if (el) el.indeterminate = partial;
                  }}
                  onChange={() => toggleCategory(group)}
                  className="h-5 w-5 rounded border-slate-300 text-[#1E3A8A] accent-[#1E3A8A]"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#1E3A8A]">
                    {group.label_bn}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {group.description_bn}
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-[#1E3A8A] ring-1 ring-slate-200">
                {toBengaliDigits(checkedCount)} / {toBengaliDigits(codes.length)}
              </span>
            </label>

            <div className="grid grid-cols-1 gap-2 border-t border-slate-100 p-3 sm:grid-cols-2">
              {group.items.map((item) => {
                const isBlocked = blockedSet.has(item.code);
                const isChecked = !isBlocked && selectedSet.has(item.code);
                return (
                  <label
                    key={item.code}
                    className={`flex min-h-[48px] items-start gap-2.5 rounded-xl border p-2.5 transition-colors ${
                      isBlocked
                        ? "cursor-not-allowed border-red-200 bg-red-50/40 opacity-65"
                        : isChecked
                          ? "cursor-pointer border-emerald-300 bg-emerald-50/50"
                          : "cursor-pointer border-slate-200 bg-white hover:bg-slate-50"
                    } ${disabled ? "cursor-not-allowed opacity-75" : ""}`}
                  >
                    <input
                      type="checkbox"
                      disabled={disabled || isBlocked}
                      checked={isChecked}
                      onChange={() => toggleLeaf(item.code)}
                      className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-300 accent-[#286B50]"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 sm:text-sm">
                        {item.label_bn}
                        {isBlocked && (
                          <span className="ml-1.5 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                            হিসাব রোলে নিষিদ্ধ
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] leading-snug text-slate-500">
                        {item.description_bn}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function RbacManager({ currentUserId }: { currentUserId: string }) {
  const [tab, setTab] = useState<"roles" | "users">("roles");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);

  const [roles, setRoles] = useState<RolePermissionTemplateRecord[]>([]);
  const [users, setUsers] = useState<AdminUserAccountRecord[]>([]);
  const [tree, setTree] = useState<PermissionCategoryGroup[]>([]);

  // Role editor state
  const [selectedRoleCode, setSelectedRoleCode] = useState<
    Exclude<UserRole, "SUPER_ADMIN">
  >("HISHAB");
  const [draftRolePerms, setDraftRolePerms] = useState<AdminPermission[]>([]);

  // User Create / Edit Modal state
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUserAccountRecord | null>(
    null
  );
  const [uName, setUName] = useState("");
  const [uPhone, setUPhone] = useState("");
  const [uEmail, setUEmail] = useState("");
  const [uPassword, setUPassword] = useState("");
  const [uRole, setURole] = useState<UserRole>("HISHAB");
  const [uMode, setUMode] = useState<PermissionMode>("ROLE_DEFAULT");
  const [uCustomPerms, setUCustomPerms] = useState<AdminPermission[]>([]);
  const [uActive, setUActive] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/admin/rbac");
      const json = (await res.json()) as RbacOverviewPayload & {
        message_bn?: string;
      };
      if (!res.ok) {
        setFeedback({
          kind: "err",
          text: json?.message_bn || "রোল ও পারমিশন তথ্য লোড করা যায়নি।",
        });
        return;
      }
      setRoles(json.roles || []);
      setUsers(json.users || []);
      setTree(json.permission_tree || []);

      const activeRole = (json.roles || []).find(
        (r) => r.role_code === selectedRoleCode
      );
      if (activeRole) {
        setDraftRolePerms(activeRole.permissions);
      }
    } catch {
      setFeedback({ kind: "err", text: "নেটওয়ার্ক ত্রুটি হয়েছে।" });
    } finally {
      setLoading(false);
    }
  }, [selectedRoleCode]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function handleSelectRole(roleCode: Exclude<UserRole, "SUPER_ADMIN">) {
    setSelectedRoleCode(roleCode);
    setFeedback(null);
    const found = roles.find((r) => r.role_code === roleCode);
    setDraftRolePerms(found ? [...found.permissions] : []);
  }

  async function handleSaveRolePermissions() {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/admin/rbac/roles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role_code: selectedRoleCode,
          permissions: draftRolePerms,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          kind: "err",
          text: json?.message_bn || "রোল পারমিশন সংরক্ষণ করা যায়নি।",
        });
        return;
      }
      setFeedback({
        kind: "ok",
        text: `${json.role.label_bn}-এর পারমিশন সংরক্ষিত হয়েছে ও তাৎক্ষণিকভাবে কার্যকর হয়েছে।`,
      });
      await loadData();
    } catch {
      setFeedback({ kind: "err", text: "নেটওয়ার্ক ত্রুটি হয়েছে।" });
    } finally {
      setBusy(false);
    }
  }

  function openNewUserModal(presetRole: UserRole = "HISHAB") {
    const roleTpl = roles.find((r) => r.role_code === presetRole);
    setEditingUser(null);
    setUName("");
    setUPhone("");
    setUEmail("");
    setUPassword("");
    setURole(presetRole);
    setUMode("ROLE_DEFAULT");
    setUCustomPerms(roleTpl ? [...roleTpl.permissions] : []);
    setUActive(true);
    setFeedback(null);
    setUserModalOpen(true);
  }

  function openEditUserModal(u: AdminUserAccountRecord) {
    setEditingUser(u);
    setUName(u.full_name_bn);
    setUPhone(u.phone || "");
    setUEmail(u.email || "");
    setUPassword("");
    setURole(u.role_code);
    setUMode(u.permission_mode);
    setUCustomPerms([...u.effective_permissions]);
    setUActive(u.is_active);
    setFeedback(null);
    setUserModalOpen(true);
  }

  async function handleSubmitUser(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const endpoint = editingUser
        ? `/api/v1/admin/rbac/users/${editingUser.id}`
        : "/api/v1/admin/rbac/users";
      const method = editingUser ? "PATCH" : "POST";

      const payload = editingUser
        ? {
            full_name_bn: uName,
            phone: uPhone,
            email: uEmail,
            role_code: uRole,
            permission_mode: uRole === "SUPER_ADMIN" ? "ROLE_DEFAULT" : uMode,
            permissions: uCustomPerms,
            is_active: uActive,
            ...(uPassword.trim() ? { new_password: uPassword } : {}),
          }
        : {
            full_name_bn: uName,
            phone: uPhone,
            email: uEmail,
            password: uPassword,
            role_code: uRole,
            permission_mode: uRole === "SUPER_ADMIN" ? "ROLE_DEFAULT" : uMode,
            permissions: uCustomPerms,
            is_active: uActive,
          };

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          kind: "err",
          text: json?.message_bn || "ইউজার সংরক্ষণ করা যায়নি।",
        });
        return;
      }

      setUserModalOpen(false);
      setFeedback({
        kind: "ok",
        text: editingUser
          ? `${json.user.full_name_bn}-এর তথ্য ও পারমিশন আপডেট হয়েছে।`
          : `নতুন ইউজার "${json.user.full_name_bn}" তৈরি হয়েছে।`,
      });
      await loadData();
    } catch {
      setFeedback({ kind: "err", text: "নেটওয়ার্ক ত্রুটি হয়েছে।" });
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleUserActive(u: AdminUserAccountRecord) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/admin/rbac/users/${u.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !u.is_active }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          kind: "err",
          text: json?.message_bn || "স্ট্যাটাস পরিবর্তন করা যায়নি।",
        });
        return;
      }
      setFeedback({
        kind: "ok",
        text: `${u.full_name_bn} এখন ${!u.is_active ? "সক্রিয়" : "নিষ্ক্রিয়"}।`,
      });
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 text-sm text-slate-600">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1E3A8A]" />
        <span>রোল ও পারমিশন ডেটা লোড হচ্ছে...</span>
      </div>
    );
  }

  const activeRoleRecord = roles.find((r) => r.role_code === selectedRoleCode);
  const permLabelMap = new Map(
    tree.flatMap((g) => g.items.map((i) => [i.code, i.label_bn] as const))
  );

  return (
    <div className="space-y-5">
      {/* Primary Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab("roles")}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 text-sm font-bold ${
              tab === "roles"
                ? "border-[#1E3A8A] bg-[#1E3A8A] text-white"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <CheckSquare className="h-4 w-4" />
            <span>রোল পারমিশন কনফিগারেশন</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("users")}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 text-sm font-bold ${
              tab === "users"
                ? "border-[#1E3A8A] bg-[#1E3A8A] text-white"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <UserCheck className="h-4 w-4" />
            <span>ইউজার অ্যাকাউন্ট ({toBengaliDigits(users.length)})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => openNewUserModal("HISHAB")}
          data-testid="create-rbac-user-btn"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#286B50] px-4 text-sm font-bold text-white shadow-xs hover:bg-[#1E533E]"
        >
          <UserPlus className="h-4 w-4 text-[#F5C65D]" />
          <span>নতুন ইউজার তৈরি করুন</span>
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
            feedback.kind === "ok"
              ? "border-emerald-300 bg-emerald-50 text-emerald-900"
              : "border-red-300 bg-red-50 text-red-900"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* TAB 1: ROLE PERMISSION MATRIX */}
      {tab === "roles" && (
        <div className="space-y-4">
          {/* Role Selector Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {CONFIGURABLE_ROLES.map((code) => {
              const r = roles.find((item) => item.role_code === code);
              const active = selectedRoleCode === code;
              const userCount = users.filter((u) => u.role_code === code).length;
              return (
                <button
                  key={code}
                  type="button"
                  data-testid={`select-role-${code}`}
                  onClick={() => handleSelectRole(code)}
                  className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-all ${
                    active
                      ? "border-2 border-[#1E3A8A] bg-blue-50/70 shadow-sm"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#1E3A8A]">
                        {r?.label_bn || code}
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700 ring-1 ring-slate-200">
                        {toBengaliDigits(r?.permissions.length ?? 0)} অনুমতি
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                      {r?.description_bn}
                    </p>
                  </div>
                  <p className="mt-2.5 text-[11px] font-semibold text-slate-500">
                    যুক্ত ইউজার: {toBengaliDigits(userCount)} জন
                  </p>
                </button>
              );
            })}
          </div>

          {/* Active Role Summary + Save Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-[#FFFDF7] p-4">
            <div className="min-w-0 flex-1">
              <h2 className="flex items-center gap-2 text-base font-bold text-[#1E3A8A]">
                <ShieldCheck className="h-5 w-5 text-[#286B50]" />
                <span>রোল: {activeRoleRecord?.label_bn}</span>
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                নির্বাচিত অনুমতি:{" "}
                <strong>{toBengaliDigits(draftRolePerms.length)}টি</strong> •
                সর্বশেষ আপডেট: {activeRoleRecord?.updated_by_name || "System"}
              </p>
              {draftRolePerms.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {draftRolePerms.slice(0, 8).map((code) => (
                    <span
                      key={code}
                      className="rounded-full bg-[#DFF0E3] px-2.5 py-0.5 text-[11px] font-semibold text-[#286B50]"
                    >
                      {permLabelMap.get(code) || code}
                    </span>
                  ))}
                  {draftRolePerms.length > 8 && (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                      +{toBengaliDigits(draftRolePerms.length - 8)} আরও
                    </span>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={busy}
              data-testid="save-role-permissions-btn"
              onClick={handleSaveRolePermissions}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#1E3A8A] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#172554] disabled:opacity-60"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4 text-amber-300" />
              )}
              <span>রোল পারমিশন সংরক্ষণ করুন</span>
            </button>
          </div>

          <PermissionCheckboxTree
            tree={tree}
            selected={draftRolePerms}
            blockedCodes={
              selectedRoleCode === "HISHAB" ? HISHAB_FORBIDDEN_PERMISSIONS : []
            }
            onChange={setDraftRolePerms}
          />
        </div>
      )}

      {/* TAB 2: USER ACCOUNTS & CUSTOM OVERRIDES */}
      {tab === "users" && (
        <div className="space-y-3">
          {users.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
              এখনো কোনো অ্যাডমিন বা স্টাফ অ্যাকাউন্ট তৈরি হয়নি।
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {users.map((u) => {
                const roleLabel =
                  roles.find((r) => r.role_code === u.role_code)?.label_bn ||
                  u.role_code;
                return (
                  <article
                    key={u.id}
                    data-testid={`rbac-user-card-${u.id}`}
                    className={`rounded-2xl border bg-white p-4 shadow-2xs ${
                      u.is_active
                        ? "border-slate-200"
                        : "border-rose-200 bg-rose-50/30 opacity-85"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-slate-900">
                            {u.full_name_bn}
                          </h3>
                          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-[#1E3A8A]">
                            {roleLabel}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                              u.is_active
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-rose-100 text-rose-800"
                            }`}
                          >
                            {u.is_active ? "সক্রিয়" : "নিষ্ক্রিয়"}
                          </span>
                        </div>

                        <div className="mt-1.5 space-y-0.5 text-xs text-slate-600">
                          {u.phone && (
                            <p>
                              মোবাইল:{" "}
                              <strong className="font-mono text-slate-800">
                                {u.phone}
                              </strong>
                            </p>
                          )}
                          {u.email && (
                            <p>
                              ইমেইল:{" "}
                              <strong className="font-mono text-slate-800">
                                {u.email}
                              </strong>
                            </p>
                          )}
                          <p>
                            পারমিশন মোড:{" "}
                            <strong className="text-[#286B50]">
                              {u.role_code === "SUPER_ADMIN"
                                ? "পূর্ণ সুপার অ্যাডমিন অধিকার"
                                : u.permission_mode === "CUSTOM"
                                  ? `কাস্টম ওভাররাইড (${toBengaliDigits(u.effective_permissions.length)}টি)`
                                  : `রোলের ডিফল্ট (${toBengaliDigits(u.effective_permissions.length)}টি)`}
                            </strong>
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditUserModal(u)}
                          className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>সম্পাদনা</span>
                        </button>
                        {u.id !== currentUserId && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleUserActive(u)}
                            className={`inline-flex min-h-[40px] items-center gap-1 rounded-xl px-3 text-xs font-bold ${
                              u.is_active
                                ? "border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                                : "border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            }`}
                          >
                            {u.is_active ? (
                              <>
                                <UserX className="h-3.5 w-3.5" />
                                <span>নিষ্ক্রিয়</span>
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5" />
                                <span>সক্রিয়</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* CREATE / EDIT USER MODAL */}
      {userModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ইউজার অ্যাকাউন্ট ব্যবস্থাপনা"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-4"
          onClick={() => setUserModalOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-[#FFFDF7] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-[#1E3A8A]" />
                <h2 className="text-base font-bold text-[#1E3A8A] sm:text-lg">
                  {editingUser
                    ? `${editingUser.full_name_bn} — অ্যাকাউন্ট সম্পাদনা`
                    : "নতুন রোল-ভিত্তিক ইউজার তৈরি"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-slate-200/60"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitUser} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    পূর্ণ নাম *
                  </label>
                  <input
                    type="text"
                    required
                    value={uName}
                    onChange={(e) => setUName(e.target.value)}
                    placeholder="যেমন: সুমন দত্ত (হিসাব)"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    মোবাইল নম্বর (লগইন আইডি)
                  </label>
                  <input
                    type="tel"
                    value={uPhone}
                    onChange={(e) => setUPhone(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 font-mono text-base"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    ইমেইল ঠিকানা (লগইন আইডি)
                  </label>
                  <input
                    type="email"
                    value={uEmail}
                    onChange={(e) => setUEmail(e.target.value)}
                    placeholder="hishab@example.com"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 font-mono text-base"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    রোল নির্বাচন *
                  </label>
                  <select
                    value={uRole}
                    disabled={editingUser?.id === currentUserId}
                    onChange={(e) => {
                      const nextRole = e.target.value as UserRole;
                      setURole(nextRole);
                      if (uMode === "ROLE_DEFAULT") {
                        const found = roles.find(
                          (r) => r.role_code === nextRole
                        );
                        setUCustomPerms(found ? [...found.permissions] : []);
                      }
                    }}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
                  >
                    {roles.map((r) => (
                      <option key={r.role_code} value={r.role_code}>
                        {r.label_bn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    {editingUser
                      ? "নতুন পাসওয়ার্ড (না বদলালে খালি রাখুন)"
                      : "প্রাথমিক পাসওয়ার্ড * (কমপক্ষে ৬ অক্ষর)"}
                  </label>
                  <input
                    type="password"
                    required={!editingUser}
                    minLength={editingUser ? undefined : 6}
                    value={uPassword}
                    onChange={(e) => setUPassword(e.target.value)}
                    placeholder="••••••"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
                  />
                </div>
              </div>

              {uRole !== "SUPER_ADMIN" && (
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-xs font-bold text-[#1E3A8A]">
                    অ্যাক্সেস পারমিশন মোড
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <label className="flex min-h-[44px] flex-1 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold">
                      <input
                        type="radio"
                        name="permMode"
                        checked={uMode === "ROLE_DEFAULT"}
                        onChange={() => setUMode("ROLE_DEFAULT")}
                        className="h-4 w-4 accent-[#1E3A8A]"
                      />
                      <span>রোলের ডিফল্ট পারমিশন অনুসরণ করবে</span>
                    </label>
                    <label className="flex min-h-[44px] flex-1 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold">
                      <input
                        type="radio"
                        name="permMode"
                        checked={uMode === "CUSTOM"}
                        onChange={() => {
                          setUMode("CUSTOM");
                          if (uCustomPerms.length === 0) {
                            const found = roles.find(
                              (r) => r.role_code === uRole
                            );
                            setUCustomPerms(found ? [...found.permissions] : []);
                          }
                        }}
                        className="h-4 w-4 accent-[#286B50]"
                      />
                      <span>কাস্টম পারমিশন ওভাররাইড (Checkbox)</span>
                    </label>
                  </div>

                  {uMode === "CUSTOM" && (
                    <div className="pt-2">
                      <PermissionCheckboxTree
                        tree={tree}
                        selected={uCustomPerms}
                        blockedCodes={
                          uRole === "HISHAB" ? HISHAB_FORBIDDEN_PERMISSIONS : []
                        }
                        onChange={setUCustomPerms}
                      />
                    </div>
                  )}
                </div>
              )}

              {editingUser?.id !== currentUserId && (
                <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={uActive}
                    onChange={(e) => setUActive(e.target.checked)}
                    className="h-5 w-5 accent-[#286B50]"
                  />
                  <span>অ্যাকাউন্ট সক্রিয় (Active) থাকবে</span>
                </label>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  data-testid="submit-rbac-user-btn"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1E3A8A] px-5 text-xs font-bold text-white disabled:opacity-60"
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  <span>
                    {editingUser ? "আপডেট সংরক্ষণ করুন" : "ইউজার তৈরি করুন"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
