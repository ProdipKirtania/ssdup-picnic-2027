import { z } from "zod";

export const publicationStatusSchema = z.enum([
  "DRAFT",
  "PENDING_APPROVAL",
  "PUBLISHED",
]);

export const foodSectionKeySchema = z.enum([
  "BREAKFAST",
  "LUNCH_AMISH",
  "LUNCH_VEG",
  "AFTERNOON_SNACKS",
]);

export const gameCategorySchema = z.enum(["CHILDREN", "ADULT", "FAMILY"]);

export const activityTypeSchema = z.enum([
  "CULTURAL",
  "PHOTO_BOOTH",
  "KIDS_CORNER",
  "OPEN_MIC",
  "LUCKY_DRAW",
  "SPECIAL_AWARD",
]);

export const activityIconKeySchema = z.enum([
  "trophy",
  "music",
  "gift",
  "zap",
  "sparkles",
  "target",
  "award",
  "dumbbell",
  "flag",
  "help",
  "heart",
  "users",
  "smile",
  "camera",
  "palette",
  "mic",
  "ticket",
]);

export const safeImageUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) => val === "" || val.startsWith("/") || /^https?:\/\//i.test(val),
    "ছবির URL অবশ্যই '/' অথবা 'https://' দিয়ে শুরু হতে হবে"
  );

// Food section approval update (e.g., approve/unapprove Vegetarian Lunch)
export const foodSectionUpdateSchema = z.object({
  id: z.string().trim().min(1),
  title_bn: z.string().trim().min(2).max(140).optional(),
  subtitle_bn: z.string().trim().max(200).optional(),
  approval_status: publicationStatusSchema.optional(),
  pending_note_bn: z.string().trim().max(400).optional(),
});

// Food menu item create / update
export const foodItemCreateSchema = z.object({
  section_key: foodSectionKeySchema,
  name_bn: z.string().trim().min(1, "খাবারের নাম লিখুন").max(160),
  description_bn: z.string().trim().max(350).optional().default(""),
  image_url: safeImageUrlSchema.nullable().optional().default(null),
  publication_status: publicationStatusSchema.default("DRAFT"),
  display_order: z.number().int().min(1).max(200).default(1),
  is_active: z.boolean().optional().default(true),
});

export const foodItemUpdateSchema = z.object({
  id: z.string().trim().min(1),
  section_key: foodSectionKeySchema.optional(),
  name_bn: z.string().trim().min(1).max(160).optional(),
  description_bn: z.string().trim().max(350).optional(),
  image_url: safeImageUrlSchema.nullable().optional(),
  publication_status: publicationStatusSchema.optional(),
  display_order: z.number().int().min(1).max(200).optional(),
  is_active: z.boolean().optional(),
});

// Picnic game create / update
export const gameCreateSchema = z.object({
  category: gameCategorySchema,
  name_bn: z.string().trim().min(2, "খেলার নাম লিখুন").max(160),
  icon_key: activityIconKeySchema.default("trophy"),
  image_url: safeImageUrlSchema.nullable().optional().default(null),
  description_bn: z.string().trim().max(400).optional().default(""),
  age_category_bn: z.string().trim().max(120).optional().default(""),
  rules_bn: z.string().trim().max(800).optional().default(""),
  participant_limit: z.number().int().min(1).max(1000).nullable().optional().default(null),
  scheduled_time_bn: z.string().trim().max(120).optional().default(""),
  prize_info_bn: z.string().trim().max(250).optional().default(""),
  publication_status: publicationStatusSchema.default("DRAFT"),
  display_order: z.number().int().min(1).max(200).default(1),
  is_active: z.boolean().optional().default(true),
});

export const gameUpdateSchema = z.object({
  id: z.string().trim().min(1),
  category: gameCategorySchema.optional(),
  name_bn: z.string().trim().min(2).max(160).optional(),
  icon_key: activityIconKeySchema.optional(),
  image_url: safeImageUrlSchema.nullable().optional(),
  description_bn: z.string().trim().max(400).optional(),
  age_category_bn: z.string().trim().max(120).optional(),
  rules_bn: z.string().trim().max(800).optional(),
  participant_limit: z.number().int().min(1).max(1000).nullable().optional(),
  scheduled_time_bn: z.string().trim().max(120).optional(),
  prize_info_bn: z.string().trim().max(250).optional(),
  publication_status: publicationStatusSchema.optional(),
  display_order: z.number().int().min(1).max(200).optional(),
  is_active: z.boolean().optional(),
});

const luckyWinnerSchema = z.object({
  id: z.string().trim().min(1),
  prize_bn: z.string().trim().min(1).max(160),
  ticket_serial: z.string().trim().min(1).max(40),
  winner_name_bn: z.string().trim().min(1).max(160),
  ticket_type_bn: z.string().trim().max(80).default("ডিজিটাল/পেপার টিকিট"),
  drawn_at: z.string().trim().max(80),
});

export const activityConfigSchema = z
  .object({
    prize_categories: z.array(z.string().trim().min(1).max(120)).optional(),
    eligible_ticket_types_bn: z.string().trim().max(300).optional(),
    prize_distribution_note_bn: z.string().trim().max(300).optional(),
    winners: z.array(luckyWinnerSchema).optional(),
  })
  .optional();

// Entertainment activity create / update
export const activityCreateSchema = z.object({
  activity_type: activityTypeSchema,
  title_bn: z.string().trim().min(2, "আয়োজনের শিরোনাম লিখুন").max(160),
  subtitle_bn: z.string().trim().max(200).optional().default(""),
  description_bn: z.string().trim().max(600).optional().default(""),
  highlights_bn: z.array(z.string().trim().min(1).max(160)).max(20).optional().default([]),
  icon_key: activityIconKeySchema.default("sparkles"),
  image_url: safeImageUrlSchema.nullable().optional().default(null),
  scheduled_time_bn: z.string().trim().max(120).optional().default(""),
  config_json: activityConfigSchema,
  is_optional: z.boolean().optional().default(false),
  publication_status: publicationStatusSchema.default("DRAFT"),
  display_order: z.number().int().min(1).max(200).default(1),
  is_active: z.boolean().optional().default(true),
});

export const activityUpdateSchema = z.object({
  id: z.string().trim().min(1),
  activity_type: activityTypeSchema.optional(),
  title_bn: z.string().trim().min(2).max(160).optional(),
  subtitle_bn: z.string().trim().max(200).optional(),
  description_bn: z.string().trim().max(600).optional(),
  highlights_bn: z.array(z.string().trim().min(1).max(160)).max(20).optional(),
  icon_key: activityIconKeySchema.optional(),
  image_url: safeImageUrlSchema.nullable().optional(),
  scheduled_time_bn: z.string().trim().max(120).optional(),
  config_json: activityConfigSchema,
  is_optional: z.boolean().optional(),
  publication_status: publicationStatusSchema.optional(),
  display_order: z.number().int().min(1).max(200).optional(),
  is_active: z.boolean().optional(),
});

// Event schedule create / update
export const scheduleCreateSchema = z.object({
  title_bn: z.string().trim().min(2, "সময়সূচির শিরোনাম লিখুন").max(200),
  start_time_label: z.string().trim().min(1, "শুরুর সময় দিন").max(60),
  end_time_label: z.string().trim().max(60).optional().default(""),
  time_range_display: z.string().trim().max(100).optional().default(""),
  description_bn: z.string().trim().max(500).optional().default(""),
  publication_status: publicationStatusSchema.default("DRAFT"),
  display_order: z.number().int().min(1).max(200).default(1),
  is_active: z.boolean().optional().default(true),
});

export const scheduleUpdateSchema = z.object({
  id: z.string().trim().min(1),
  title_bn: z.string().trim().min(2).max(200).optional(),
  start_time_label: z.string().trim().min(1).max(60).optional(),
  end_time_label: z.string().trim().max(60).optional(),
  time_range_display: z.string().trim().max(100).optional(),
  description_bn: z.string().trim().max(500).optional(),
  publication_status: publicationStatusSchema.optional(),
  display_order: z.number().int().min(1).max(200).optional(),
  is_active: z.boolean().optional(),
});

export const luckyDrawPickSchema = z.object({
  activity_id: z.string().trim().min(1),
  prize_bn: z.string().trim().min(1, "পুরস্কারের নাম দিন").max(160),
});
