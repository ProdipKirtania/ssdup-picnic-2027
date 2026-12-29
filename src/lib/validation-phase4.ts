import { z } from "zod";

export const checkInTypeSchema = z.enum([
  "GATE_ARRIVAL",
  "BUS_GOING",
  "BUS_RETURN",
  "FOOD_BREAKFAST",
  "FOOD_LUNCH",
  "FOOD_SNACKS",
]);

export const transportBusCreateSchema = z.object({
  bus_number: z.string().trim().min(1, "বাস নম্বর লিখুন").max(40),
  bus_name_bn: z.string().trim().max(120).optional().default(""),
  capacity: z
    .number()
    .int("আসন সংখ্যা পূর্ণসংখ্যা হতে হবে")
    .min(1, "কমপক্ষে ১টি আসন থাকতে হবে")
    .max(200),
  driver_name: z.string().trim().max(120).optional().default(""),
  driver_phone: z.string().trim().max(30).optional().default(""),
  captain_name: z.string().trim().max(120).optional().default(""),
  captain_phone: z.string().trim().max(30).optional().default(""),
  pickup_point_bn: z.string().trim().max(180).optional().default(""),
  reporting_time_bn: z.string().trim().max(80).optional().default(""),
  notes: z.string().trim().max(300).optional().default(""),
  is_active: z.boolean().optional().default(true),
  display_order: z.number().int().min(1).max(100).optional().default(1),
});

export const transportBusUpdateSchema = z.object({
  id: z.string().trim().min(1),
  bus_number: z.string().trim().min(1).max(40).optional(),
  bus_name_bn: z.string().trim().max(120).optional(),
  capacity: z.number().int().min(1).max(200).optional(),
  driver_name: z.string().trim().max(120).optional(),
  driver_phone: z.string().trim().max(30).optional(),
  captain_name: z.string().trim().max(120).optional(),
  captain_phone: z.string().trim().max(30).optional(),
  pickup_point_bn: z.string().trim().max(180).optional(),
  reporting_time_bn: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(300).optional(),
  is_active: z.boolean().optional(),
  display_order: z.number().int().min(1).max(100).optional(),
});

export const busAllocateSchema = z.object({
  bus_id: z.string().trim().min(1, "বাস নির্বাচন করুন"),
  family_id: z.string().trim().min(1),
  participant_ids: z.array(z.string().trim().min(1)).optional(),
  needs_special_assistance: z.boolean().optional().default(false),
  assistance_note: z.string().trim().max(200).optional().default(""),
});

export const busUnassignSchema = z.object({
  family_id: z.string().trim().optional(),
  participant_id: z.string().trim().optional(),
});

export const offlineSyncOpSchema = z.object({
  client_op_id: z.string().trim().min(6).max(140),
  participant_id: z.string().trim().min(1),
  check_type: checkInTypeSchema,
  bus_id: z.string().trim().nullable().optional().default(null),
  device_timestamp: z.string().trim().min(8).max(80),
});

export const checkinSyncBatchSchema = z.object({
  operations: z.array(offlineSyncOpSchema).min(1).max(200),
});

export const reportKeySchema = z.enum([
  "families",
  "participants",
  "age_breakdown",
  "food_breakdown",
  "tshirt_breakdown",
  "payments",
  "dues",
  "collector_ledger",
  "cash_handovers",
  "donations",
  "expenses",
  "ticket_financials",
  "online_vs_paperbook",
  "sponsorships",
  "consolidated_income",
  "financial_statement",
  "bus_manifest",
  "attendance",
  "food_distribution",
  "raffle_winners",
  "paper_book",
]);
