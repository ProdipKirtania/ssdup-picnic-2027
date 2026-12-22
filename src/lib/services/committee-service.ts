import { hydratePublicCommitteeShowcase } from "@/lib/committee-hydrate";
import {
  createMockCommitteeDepartment,
  createMockCommitteeGroup,
  createMockCommitteeMember,
  getMockAdminCommitteeData,
  getMockPublicCommitteeShowcase,
  updateMockCommitteeDepartment,
  updateMockCommitteeGroup,
  updateMockCommitteeMember,
} from "@/lib/mock/store";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { AdminSessionUser } from "@/types/admin";
import type {
  AdminCommitteeData,
  CommitteeDepartment,
  CommitteeDepartmentAssignment,
  CommitteeGroup,
  CommitteeLayoutType,
  CommitteeMember,
  DepartmentIconKey,
  DepartmentMemberRole,
  PublicCommitteeShowcaseData,
} from "@/types/committee";

async function getActiveEventIdFromSupabase(): Promise<string> {
  const supabase = getSupabaseServerClient()!;
  const { data, error } = await supabase
    .from("events")
    .select("id")
    .eq("slug", "ananda-bhromon-2027")
    .single();
  if (error || !data) {
    throw new Error("Active event not found in Supabase");
  }
  return data.id;
}

export async function getPublicCommitteeShowcase(): Promise<PublicCommitteeShowcaseData> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return getMockPublicCommitteeShowcase();
  }

  const eventId = await getActiveEventIdFromSupabase();
  const [gRes, mRes, dRes, aRes] = await Promise.all([
    supabase
      .from("committee_groups")
      .select("*")
      .eq("event_id", eventId)
      .eq("is_active", true)
      .order("display_order", { ascending: true }),
    supabase
      .from("committee_members")
      .select("*")
      .eq("event_id", eventId)
      .eq("is_active", true)
      .order("display_order", { ascending: true }),
    supabase
      .from("committee_departments")
      .select("*")
      .eq("event_id", eventId)
      .eq("is_active", true)
      .order("display_order", { ascending: true }),
    supabase
      .from("committee_department_assignments")
      .select("*")
      .eq("event_id", eventId)
      .order("display_order", { ascending: true }),
  ]);

  if (gRes.error || mRes.error || dRes.error || aRes.error) {
    throw new Error("Failed to load committee showcase from Supabase");
  }

  return hydratePublicCommitteeShowcase(
    (gRes.data || []) as CommitteeGroup[],
    (mRes.data || []) as CommitteeMember[],
    (dRes.data || []) as CommitteeDepartment[],
    (aRes.data || []) as CommitteeDepartmentAssignment[],
    "supabase"
  );
}

export async function getAdminCommitteeData(): Promise<AdminCommitteeData> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return getMockAdminCommitteeData();
  }

  const eventId = await getActiveEventIdFromSupabase();
  const [gRes, mRes, dRes, aRes] = await Promise.all([
    supabase
      .from("committee_groups")
      .select("*")
      .eq("event_id", eventId)
      .order("display_order", { ascending: true }),
    supabase
      .from("committee_members")
      .select("*")
      .eq("event_id", eventId)
      .order("display_order", { ascending: true }),
    supabase
      .from("committee_departments")
      .select("*")
      .eq("event_id", eventId)
      .order("display_order", { ascending: true }),
    supabase
      .from("committee_department_assignments")
      .select("*")
      .eq("event_id", eventId)
      .order("display_order", { ascending: true }),
  ]);

  if (gRes.error || mRes.error || dRes.error || aRes.error) {
    throw new Error("Failed to load admin committee data from Supabase");
  }

  return {
    groups: (gRes.data || []) as CommitteeGroup[],
    members: (mRes.data || []) as CommitteeMember[],
    departments: (dRes.data || []) as CommitteeDepartment[],
    assignments: (aRes.data || []) as CommitteeDepartmentAssignment[],
    source: "supabase",
  };
}

export async function createCommitteeGroup(
  actor: AdminSessionUser,
  input: {
    name_bn: string;
    subtitle_bn?: string;
    layout_type: CommitteeLayoutType;
    display_order: number;
    is_active?: boolean;
  }
): Promise<CommitteeGroup> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return createMockCommitteeGroup(actor, input);
  }

  const eventId = await getActiveEventIdFromSupabase();
  const code = `LEVEL_${Date.now()}`;
  const { data, error } = await supabase
    .from("committee_groups")
    .insert({
      event_id: eventId,
      code,
      name_bn: input.name_bn,
      subtitle_bn: input.subtitle_bn || "",
      layout_type: input.layout_type,
      display_order: input.display_order,
      is_active: input.is_active ?? true,
    })
    .select("*")
    .single();
  if (error) throw error;

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "COMMITTEE_GROUP_CREATED",
    entity_type: "committee_groups",
    entity_id: data.id,
    details: { name_bn: input.name_bn, actor_name: actor.name_bn },
  });
  return data as CommitteeGroup;
}

export async function updateCommitteeGroup(
  actor: AdminSessionUser,
  id: string,
  patch: Partial<{
    name_bn: string;
    subtitle_bn: string;
    layout_type: CommitteeLayoutType;
    display_order: number;
    is_active: boolean;
  }>
): Promise<CommitteeGroup> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return updateMockCommitteeGroup(actor, id, patch);
  }

  const { data, error } = await supabase
    .from("committee_groups")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as CommitteeGroup;
}

export async function createCommitteeMember(
  actor: AdminSessionUser,
  input: {
    group_id: string | null;
    name_bn: string;
    designation_bn: string;
    phone?: string | null;
    biography_bn?: string;
    responsibilities_bn?: string;
    photo_url?: string | null;
    display_order: number;
    is_active?: boolean;
    departments?: Array<{
      department_id: string;
      member_role: DepartmentMemberRole;
      role_label_bn?: string;
    }>;
  }
): Promise<CommitteeMember> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return createMockCommitteeMember(actor, input);
  }

  const eventId = await getActiveEventIdFromSupabase();
  const { data, error } = await supabase
    .from("committee_members")
    .insert({
      event_id: eventId,
      group_id: input.group_id || null,
      name_bn: input.name_bn,
      designation_bn: input.designation_bn,
      phone: input.phone || "",
      biography_bn: input.biography_bn || "",
      responsibilities_bn: input.responsibilities_bn || "",
      photo_url: input.photo_url || null,
      display_order: input.display_order,
      is_active: input.is_active ?? true,
    })
    .select("*")
    .single();
  if (error) throw error;

  if (input.departments && input.departments.length > 0) {
    await supabase.from("committee_department_assignments").insert(
      input.departments.map((d, idx) => ({
        event_id: eventId,
        department_id: d.department_id,
        member_id: data.id,
        member_role: d.member_role,
        role_label_bn: d.role_label_bn || "",
        display_order: idx + 1,
      }))
    );
  }

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "COMMITTEE_MEMBER_CREATED",
    entity_type: "committee_members",
    entity_id: data.id,
    details: { name_bn: input.name_bn, actor_name: actor.name_bn },
  });
  return data as CommitteeMember;
}

export async function updateCommitteeMember(
  actor: AdminSessionUser,
  id: string,
  patch: Partial<{
    group_id: string | null;
    name_bn: string;
    designation_bn: string;
    phone: string | null;
    biography_bn: string;
    responsibilities_bn: string;
    photo_url: string | null;
    display_order: number;
    is_active: boolean;
  }>,
  departments?: Array<{
    department_id: string;
    member_role: DepartmentMemberRole;
    role_label_bn?: string;
  }>
): Promise<CommitteeMember> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return updateMockCommitteeMember(actor, id, patch, departments);
  }

  const { data, error } = await supabase
    .from("committee_members")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;

  if (departments !== undefined) {
    await supabase
      .from("committee_department_assignments")
      .delete()
      .eq("member_id", id);
    if (departments.length > 0) {
      await supabase.from("committee_department_assignments").insert(
        departments.map((d, idx) => ({
          event_id: data.event_id,
          department_id: d.department_id,
          member_id: id,
          member_role: d.member_role,
          role_label_bn: d.role_label_bn || "",
          display_order: idx + 1,
        }))
      );
    }
  }

  await supabase.from("audit_logs").insert({
    event_id: data.event_id,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "COMMITTEE_MEMBER_UPDATED",
    entity_type: "committee_members",
    entity_id: id,
    details: { name_bn: data.name_bn, actor_name: actor.name_bn },
  });
  return data as CommitteeMember;
}

export async function createCommitteeDepartment(
  actor: AdminSessionUser,
  input: {
    group_id: string;
    name_bn: string;
    icon_key: DepartmentIconKey;
    description_bn: string;
    responsibilities_bn: string;
    display_order: number;
    is_active?: boolean;
  }
): Promise<CommitteeDepartment> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return createMockCommitteeDepartment(actor, input);
  }

  const eventId = await getActiveEventIdFromSupabase();
  const { data, error } = await supabase
    .from("committee_departments")
    .insert({
      event_id: eventId,
      group_id: input.group_id,
      name_bn: input.name_bn,
      icon_key: input.icon_key,
      description_bn: input.description_bn,
      responsibilities_bn: input.responsibilities_bn,
      display_order: input.display_order,
      is_active: input.is_active ?? true,
    })
    .select("*")
    .single();
  if (error) throw error;

  await supabase.from("audit_logs").insert({
    event_id: eventId,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "COMMITTEE_DEPARTMENT_CREATED",
    entity_type: "committee_departments",
    entity_id: data.id,
    details: { name_bn: input.name_bn, actor_name: actor.name_bn },
  });
  return data as CommitteeDepartment;
}

export async function updateCommitteeDepartment(
  actor: AdminSessionUser,
  id: string,
  patch: Partial<{
    group_id: string;
    name_bn: string;
    icon_key: DepartmentIconKey;
    description_bn: string;
    responsibilities_bn: string;
    display_order: number;
    is_active: boolean;
  }>,
  assignments?: Array<{
    member_id: string;
    member_role: DepartmentMemberRole;
    role_label_bn?: string;
  }>
): Promise<CommitteeDepartment> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return updateMockCommitteeDepartment(actor, id, patch, assignments);
  }

  const { data, error } = await supabase
    .from("committee_departments")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;

  if (assignments !== undefined) {
    await supabase
      .from("committee_department_assignments")
      .delete()
      .eq("department_id", id);
    if (assignments.length > 0) {
      await supabase.from("committee_department_assignments").insert(
        assignments.map((a, idx) => ({
          event_id: data.event_id,
          department_id: id,
          member_id: a.member_id,
          member_role: a.member_role,
          role_label_bn: a.role_label_bn || "",
          display_order: idx + 1,
        }))
      );
    }
  }

  await supabase.from("audit_logs").insert({
    event_id: data.event_id,
    actor_type: actor.role,
    actor_id: actor.id,
    action: "COMMITTEE_DEPARTMENT_UPDATED",
    entity_type: "committee_departments",
    entity_id: id,
    details: { name_bn: data.name_bn, actor_name: actor.name_bn },
  });
  return data as CommitteeDepartment;
}
