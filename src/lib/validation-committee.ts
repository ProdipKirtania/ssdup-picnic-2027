import { z } from "zod";
import { normalizeBdPhone } from "@/lib/bengali";

export const committeePhoneSchema = z
  .string()
  .nullable()
  .optional()
  .transform((val) => {
    const trimmed = (val ?? "").trim();
    if (!trimmed) return "";
    return normalizeBdPhone(trimmed);
  })
  .refine(
    (val) => val === "" || /^(\+?880|0)?[0-9]{7,13}$/.test(val.replace(/[\s-]/g, "")),
    "সঠিক মোবাইল নম্বর দিন (যেমন: 01711-000000)"
  );

export const safePhotoUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) => val === "" || val.startsWith("/") || /^https?:\/\//i.test(val),
    "ছবির URL অবশ্যই '/' অথবা 'https://' দিয়ে শুরু হতে হবে"
  );

export const layoutTypeSchema = z.enum([
  "GRID_MEMBERS",
  "DEPARTMENTS",
  "FEATURED_ADVISOR",
]);

export const departmentIconKeySchema = z.enum([
  "ticket",
  "utensils",
  "trophy",
  "trees",
  "music",
  "bus",
  "gift",
  "megaphone",
  "shield",
  "wallet",
  "users",
]);

export const departmentMemberRoleSchema = z.enum([
  "HEAD",
  "ASSISTANT_HEAD",
  "MEMBER",
]);

export const committeeGroupCreateSchema = z.object({
  name_bn: z.string().trim().min(2, "স্তরের নাম লিখুন").max(100),
  subtitle_bn: z.string().trim().max(200).optional().default(""),
  layout_type: layoutTypeSchema.default("GRID_MEMBERS"),
  display_order: z.number().int().min(1).max(100).default(1),
  is_active: z.boolean().optional().default(true),
});

export const committeeGroupUpdateSchema = z.object({
  id: z.string().trim().min(1),
  name_bn: z.string().trim().min(2).max(100).optional(),
  subtitle_bn: z.string().trim().max(200).optional(),
  layout_type: layoutTypeSchema.optional(),
  display_order: z.number().int().min(1).max(100).optional(),
  is_active: z.boolean().optional(),
});

const memberDeptAssignItemSchema = z.object({
  department_id: z.string().trim().min(1),
  member_role: departmentMemberRoleSchema.default("MEMBER"),
  role_label_bn: z.string().trim().max(80).optional().default(""),
});

export const committeeMemberCreateSchema = z.object({
  group_id: z.string().trim().nullable().optional().default(null),
  name_bn: z.string().trim().min(2, "সদস্যের নাম লিখুন").max(120),
  designation_bn: z.string().trim().min(2, "পদবি লিখুন").max(160),
  phone: committeePhoneSchema.default(""),
  biography_bn: z.string().trim().max(500).optional().default(""),
  responsibilities_bn: z.string().trim().max(400).optional().default(""),
  photo_url: safePhotoUrlSchema.nullable().optional().default(null),
  display_order: z.number().int().min(1).max(500).default(1),
  is_active: z.boolean().optional().default(true),
  departments: z.array(memberDeptAssignItemSchema).optional(),
});

export const committeeMemberUpdateSchema = z.object({
  id: z.string().trim().min(1),
  group_id: z.string().trim().nullable().optional(),
  name_bn: z.string().trim().min(2).max(120).optional(),
  designation_bn: z.string().trim().min(2).max(160).optional(),
  phone: committeePhoneSchema,
  biography_bn: z.string().trim().max(500).optional(),
  responsibilities_bn: z.string().trim().max(400).optional(),
  photo_url: safePhotoUrlSchema.nullable().optional(),
  display_order: z.number().int().min(1).max(500).optional(),
  is_active: z.boolean().optional(),
  departments: z.array(memberDeptAssignItemSchema).optional(),
});

const deptMemberAssignItemSchema = z.object({
  member_id: z.string().trim().min(1),
  member_role: departmentMemberRoleSchema.default("MEMBER"),
  role_label_bn: z.string().trim().max(80).optional().default(""),
});

export const committeeDepartmentCreateSchema = z.object({
  group_id: z.string().trim().min(1, "স্তর নির্বাচন করুন"),
  name_bn: z.string().trim().min(2, "বিভাগের নাম লিখুন").max(120),
  icon_key: departmentIconKeySchema.default("users"),
  description_bn: z.string().trim().max(250).optional().default(""),
  responsibilities_bn: z.string().trim().max(500).optional().default(""),
  display_order: z.number().int().min(1).max(100).default(1),
  is_active: z.boolean().optional().default(true),
});

export const committeeDepartmentUpdateSchema = z.object({
  id: z.string().trim().min(1),
  group_id: z.string().trim().min(1).optional(),
  name_bn: z.string().trim().min(2).max(120).optional(),
  icon_key: departmentIconKeySchema.optional(),
  description_bn: z.string().trim().max(250).optional(),
  responsibilities_bn: z.string().trim().max(500).optional(),
  display_order: z.number().int().min(1).max(100).optional(),
  is_active: z.boolean().optional(),
  assignments: z.array(deptMemberAssignItemSchema).optional(),
});
