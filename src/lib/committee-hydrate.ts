import type {
  CommitteeDepartment,
  CommitteeDepartmentAssignment,
  CommitteeGroup,
  CommitteeMember,
  DepartmentMemberRole,
  HydratedCommitteeDepartment,
  HydratedCommitteeGroup,
  PublicCommitteeShowcaseData,
} from "@/types/committee";

const ROLE_ORDER: Record<DepartmentMemberRole, number> = {
  HEAD: 1,
  ASSISTANT_HEAD: 2,
  MEMBER: 3,
};

export function getDepartmentRoleLabelBn(
  role: DepartmentMemberRole,
  customLabel?: string
): string {
  if (customLabel?.trim()) return customLabel.trim();
  const map: Record<DepartmentMemberRole, string> = {
    HEAD: "বিভাগীয় প্রধান",
    ASSISTANT_HEAD: "সহ-প্রধান",
    MEMBER: "সদস্য",
  };
  return map[role] ?? "সদস্য";
}

export function hydratePublicCommitteeShowcase(
  groups: CommitteeGroup[],
  members: CommitteeMember[],
  departments: CommitteeDepartment[],
  assignments: CommitteeDepartmentAssignment[],
  source: "supabase" | "mock"
): PublicCommitteeShowcaseData {
  const activeGroups = groups
    .filter((g) => g.is_active)
    .slice()
    .sort((a, b) => a.display_order - b.display_order);

  const activeMembers = members
    .filter((m) => m.is_active)
    .slice()
    .sort((a, b) => a.display_order - b.display_order);
  const memberMap = new Map(activeMembers.map((m) => [m.id, m]));

  const activeDepartments = departments
    .filter((d) => d.is_active)
    .slice()
    .sort((a, b) => a.display_order - b.display_order);
  const activeDeptMap = new Map(activeDepartments.map((d) => [d.id, d]));

  const memberDepartments: PublicCommitteeShowcaseData["member_departments"] = {};

  const hydratedDepartments: HydratedCommitteeDepartment[] =
    activeDepartments.map((dept) => {
      const deptAssignments = assignments
        .filter((a) => a.department_id === dept.id && memberMap.has(a.member_id))
        .slice()
        .sort((a, b) => {
          const roleDiff =
            (ROLE_ORDER[a.member_role] ?? 9) - (ROLE_ORDER[b.member_role] ?? 9);
          if (roleDiff !== 0) return roleDiff;
          return a.display_order - b.display_order;
        });

      const hydratedMembers = deptAssignments.map((a) => {
        const m = memberMap.get(a.member_id)!;
        if (!memberDepartments[m.id]) {
          memberDepartments[m.id] = [];
        }
        memberDepartments[m.id].push({
          department_id: dept.id,
          department_name_bn: dept.name_bn,
          member_role: a.member_role,
          role_label_bn: getDepartmentRoleLabelBn(a.member_role, a.role_label_bn),
        });
        return {
          assignment_id: a.id,
          member_role: a.member_role,
          role_label_bn: getDepartmentRoleLabelBn(a.member_role, a.role_label_bn),
          display_order: a.display_order,
          member: m,
        };
      });

      return {
        ...dept,
        members: hydratedMembers,
      };
    });

  // Ensure any assignments pointing to valid active depts/members are reflected
  for (const a of assignments) {
    if (!activeDeptMap.has(a.department_id) || !memberMap.has(a.member_id)) {
      continue;
    }
  }

  const hydratedGroups: HydratedCommitteeGroup[] = activeGroups.map((group) => ({
    ...group,
    members: activeMembers.filter((m) => m.group_id === group.id),
    departments: hydratedDepartments.filter((d) => d.group_id === group.id),
  }));

  return {
    groups: hydratedGroups,
    member_departments: memberDepartments,
    source,
  };
}
