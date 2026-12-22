export type CommitteeLayoutType =
  | "GRID_MEMBERS"
  | "DEPARTMENTS"
  | "FEATURED_ADVISOR";

export type DepartmentMemberRole = "HEAD" | "ASSISTANT_HEAD" | "MEMBER";

export type DepartmentIconKey =
  | "ticket"
  | "utensils"
  | "trophy"
  | "trees"
  | "music"
  | "bus"
  | "gift"
  | "megaphone"
  | "shield"
  | "wallet"
  | "users";

export interface CommitteeGroup {
  id: string;
  event_id: string;
  code: string;
  name_bn: string;
  subtitle_bn: string;
  layout_type: CommitteeLayoutType;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CommitteeMember {
  id: string;
  event_id: string;
  group_id: string | null;
  name_bn: string;
  designation_bn: string;
  phone?: string | null;
  biography_bn: string;
  responsibilities_bn: string;
  photo_url: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CommitteeDepartment {
  id: string;
  event_id: string;
  group_id: string;
  name_bn: string;
  icon_key: DepartmentIconKey;
  description_bn: string;
  responsibilities_bn: string;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CommitteeDepartmentAssignment {
  id: string;
  event_id: string;
  department_id: string;
  member_id: string;
  member_role: DepartmentMemberRole;
  role_label_bn: string;
  display_order: number;
  created_at: string;
}

export interface HydratedDepartmentMember {
  assignment_id: string;
  member_role: DepartmentMemberRole;
  role_label_bn: string;
  display_order: number;
  member: CommitteeMember;
}

export interface HydratedCommitteeDepartment extends CommitteeDepartment {
  members: HydratedDepartmentMember[];
}

export interface HydratedCommitteeGroup extends CommitteeGroup {
  members: CommitteeMember[];
  departments: HydratedCommitteeDepartment[];
}

export interface PublicCommitteeShowcaseData {
  groups: HydratedCommitteeGroup[];
  member_departments: Record<
    string,
    Array<{
      department_id: string;
      department_name_bn: string;
      member_role: DepartmentMemberRole;
      role_label_bn: string;
    }>
  >;
  source: "supabase" | "mock";
}

export interface AdminCommitteeData {
  groups: CommitteeGroup[];
  members: CommitteeMember[];
  departments: CommitteeDepartment[];
  assignments: CommitteeDepartmentAssignment[];
  source: "supabase" | "mock";
}
