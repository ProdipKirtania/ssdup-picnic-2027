import { z } from "zod";
import {
  isValidBdPhone,
  isValidTicketNumber,
  normalizeBdPhone,
  normalizeDigits,
  normalizeTicketNumber,
} from "@/lib/bengali";

export const foodPreferenceSchema = z.enum(["আমিষ", "নিরামিষ"]);

export const tShirtSizeSchema = z.enum(["S", "M", "L", "XL", "XXL", "NONE"]);

export const paymentMethodSchema = z.enum([
  "CASH",
  "BKASH",
  "BKASH_PRA",
  "NAGAD",
  "ROCKET",
  "BANK",
  "OTHER",
  "SPONSORED",
]);

export const registrationMemberSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "অংশগ্রহণকারীর নাম কমপক্ষে ২ অক্ষরের হতে হবে")
    .max(100, "নাম ১০০ অক্ষরের মধ্যে হতে হবে"),
  age: z
    .union([z.number().int().min(0, "বয়স ০ বা তার বেশি হতে হবে").max(120, "সঠিক বয়স লিখুন"), z.null()])
    .optional(),
  age_category_code: z
    .string()
    .trim()
    .min(1, "বয়স ক্যাটাগরি নির্বাচন করুন"),
  food_preference: foodPreferenceSchema,
  phone: z
    .string()
    .transform((val) => normalizeBdPhone(val))
    .refine((val) => isValidBdPhone(val), {
      message: "সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (যেমন: ০১৭XXXXXXXX)",
    }),
  address: z
    .string()
    .trim()
    .min(3, "ঠিকানা কমপক্ষে ৩ অক্ষরের হতে হবে")
    .max(300, "ঠিকানা ৩০০ অক্ষরের মধ্যে হতে হবে"),
  tshirt_size: tShirtSizeSchema.default("NONE"),
  special_needs: z.string().trim().max(250).optional().default(""),
  remarks: z.string().trim().max(250).optional().default(""),
  photo_url: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .refine(
      (val) => {
        if (!val) return true;
        return (
          val.startsWith("/api/v1/participants/photos/") ||
          val.startsWith("https://")
        );
      },
      { message: "অবৈধ ছবি URL।" }
    ),
});

export const registrationPaymentSchema = z
  .object({
    method: paymentMethodSchema,
    amount: z
      .number()
      .int("টাকার পরিমাণ পূর্ণসংখ্যায় হতে হবে")
      .min(0, "টাকার পরিমাণ ঋণাত্মক হতে পারবে না"),
    sender_phone: z
      .string()
      .optional()
      .transform((val) => (val ? normalizeBdPhone(val) : "")),
    trx_id: z
      .string()
      .optional()
      .transform((val) => (val ? normalizeDigits(val).trim().toUpperCase() : "")),
    payment_date: z.string().trim().max(20).optional().default(""),
    payment_reference: z.string().trim().max(120).optional().default(""),
    screenshot_url: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .optional()
      .refine(
        (val) => {
          if (!val) return true;
          return (
            val.startsWith("/api/v1/payments/screenshots/") ||
            val.startsWith("https://")
          );
        },
        { message: "অবৈধ পেমেন্ট স্ক্রিনশট URL।" }
      ),
  })
  .superRefine((data, ctx) => {
    const isDigital =
      data.method === "BKASH" ||
      data.method === "BKASH_PRA" ||
      data.method === "NAGAD" ||
      data.method === "ROCKET" ||
      data.method === "BANK" ||
      data.method === "OTHER";
    if (isDigital && data.amount > 0) {
      if (!data.sender_phone || !isValidBdPhone(data.sender_phone)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["sender_phone"],
          message: "যে নম্বর থেকে টাকা পাঠানো হয়েছে সেই ১১ সংখ্যার নম্বর দিন",
        });
      }
      if (!data.trx_id || data.trx_id.length < 4) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["trx_id"],
          message: "সঠিক ট্রানজেকশন আইডি (TrxID) লিখুন",
        });
      }
    }
  });

export const onlineRegistrationMemberSchema = registrationMemberSchema.extend({
  age: z
    .number({
      required_error: "অংশগ্রহণকারীর বয়স (বছর) লিখুন",
      invalid_type_error: "সঠিক পূর্ণসংখ্যায় বয়স লিখুন",
    })
    .int("বয়স পূর্ণসংখ্যায় হতে হবে")
    .min(0, "বয়স ০ বা তার বেশি হতে হবে")
    .max(120, "সঠিক বয়স লিখুন (০–১২০)"),
});

export const registrationSubmitSchema = z.object({
  event_slug: z.string().trim().optional().default("ananda-bhromon-2027"),
  client_request_id: z.string().trim().min(8, "Invalid request ID").max(120),
  building_id: z.string().trim().nullable().optional().default(null),
  custom_building_name: z.string().trim().max(120).optional().default(""),
  members: z
    .array(onlineRegistrationMemberSchema)
    .min(1, "কমপক্ষে একজন অংশগ্রহণকারীর তথ্য দিন")
    .max(20, "একবারে সর্বোচ্চ ২০ জন সদস্য নিবন্ধন করা যাবে"),
  payment: registrationPaymentSchema,
  allow_duplicate_phone: z.boolean().optional().default(false),
});

export const payLaterSubmitSchema = z.object({
  booking_ref: z.string().trim().min(3, "Booking ID অথবা ৩ ডিজিটের টিকিট নম্বর দিন").max(40),
  mobile: z
    .string()
    .trim()
    .min(1, "নিবন্ধিত মোবাইল নম্বর দিন")
    .transform((val) => normalizeBdPhone(val))
    .refine((val) => isValidBdPhone(val), {
      message: "সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (017XXXXXXXX)",
    }),
  method: z.enum(["BKASH", "BKASH_PRA", "NAGAD"]),
  amount: z.number().int("টাকার পরিমাণ পূর্ণসংখ্যায় হতে হবে").positive("সঠিক টাকার পরিমাণ দিন"),
  sender_phone: z
    .string()
    .transform((val) => normalizeBdPhone(val))
    .refine((val) => isValidBdPhone(val), {
      message: "যে নম্বর থেকে টাকা পাঠানো হয়েছে সেই ১১ সংখ্যার নম্বর দিন",
    }),
  trx_id: z
    .string()
    .transform((val) => normalizeDigits(val).trim().toUpperCase())
    .refine((val) => val.length >= 4, {
      message: "সঠিক ট্রানজেকশন আইডি (TrxID) লিখুন",
    }),
  payment_date: z.string().trim().max(20).optional().default(""),
  payment_reference: z.string().trim().max(120).optional().default(""),
  screenshot_url: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .refine(
      (val) => {
        if (!val) return true;
        return (
          val.startsWith("/api/v1/payments/screenshots/") ||
          val.startsWith("https://")
        );
      },
      { message: "অবৈধ পেমেন্ট স্ক্রিনশট URL।" }
    ),
});

export const ticketSearchSchema = z.object({
  ticket_id: z
    .string()
    .trim()
    .min(1, "৩ ডিজিটের টিকিট নম্বর দিন (যেমন: 001)")
    .transform((val) => normalizeTicketNumber(val))
    .refine((val) => isValidTicketNumber(val), {
      message: "সঠিক ৩ ডিজিটের টিকিট নম্বর লিখুন (001 থেকে 500, যেমন: 001)",
    }),
  mobile: z
    .string()
    .trim()
    .min(1, "নিবন্ধিত মোবাইল নম্বর দিন")
    .transform((val) => normalizeBdPhone(val))
    .refine((val) => isValidBdPhone(val), {
      message: "সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)",
    }),
});

export const lookupQuerySchema = z
  .object({
    tracking_code: z.string().trim().max(30).optional().default(""),
    phone: z
      .string()
      .optional()
      .default("")
      .transform((val) => (val.trim() ? normalizeBdPhone(val) : "")),
  })
  .superRefine((data, ctx) => {
    if (!data.tracking_code || !data.phone) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["tracking_code"],
        message: "ট্র্যাকিং কোড এবং নিবন্ধিত মোবাইল নম্বর—উভয়টিই প্রদান করুন",
      });
      return;
    }
    if (data.tracking_code.length < 4) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["tracking_code"],
        message: "সঠিক ট্র্যাকিং কোড লিখুন (যেমন: ANV27-XXXXXX)",
      });
    }
    if (!isValidBdPhone(data.phone)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["phone"],
        message: "সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন",
      });
    }
  });
