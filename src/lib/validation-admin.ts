import { z } from "zod";
import { isValidBdPhone, normalizeBdPhone, normalizeDigits } from "@/lib/bengali";
import {
  paymentMethodSchema,
  registrationMemberSchema,
} from "@/lib/validation";

export const buildingCreateSchema = z.object({
  name_bn: z
    .string()
    .trim()
    .min(2, "বিল্ডিংয়ের নাম কমপক্ষে ২ অক্ষরের হতে হবে")
    .max(100, "বিল্ডিংয়ের নাম ১০০ অক্ষরের মধ্যে হতে হবে"),
  display_order: z.number().int().min(1).max(200).optional().default(50),
  is_active: z.boolean().optional().default(true),
});

export const buildingUpdateSchema = z.object({
  id: z.string().trim().min(1),
  name_bn: z
    .string()
    .trim()
    .min(2, "বিল্ডিংয়ের নাম কমপক্ষে ২ অক্ষরের হতে হবে")
    .max(100)
    .optional(),
  display_order: z.number().int().min(1).max(200).optional(),
  is_active: z.boolean().optional(),
});

export const adminLoginSchema = z.object({
  email: z.string().trim().email("সঠিক ইমেইল লিখুন"),
  password: z.string().min(4, "পাসওয়ার্ড দিন"),
});

export const assistedRegistrationSchema = z
  .object({
    channel: z.enum([
      "BOOTH_DIGITAL",
      "WALK_IN",
      "OFFLINE_BOOK",
      "OFFLINE_PREPRINTED",
    ]),
    building_id: z.string().trim().nullable().optional().default(null),
    custom_building_name: z.string().trim().max(120).optional().default(""),
    members: z
      .array(registrationMemberSchema)
      .min(1, "কমপক্ষে একজন সদস্যের তথ্য দিন")
      .max(20, "সর্বোচ্চ ২০ জন সদস্য একবারে নিবন্ধন করা যাবে"),
    preferred_ticket_seqs: z
      .array(z.number().int().min(1).max(500))
      .optional(),
    paper_serials: z
      .array(z.number().int().min(1).max(1000))
      .optional(),
    payment: z.object({
      method: paymentMethodSchema,
      amount: z.number().int().min(0, "টাকার পরিমাণ ঋণাত্মক হতে পারবে না"),
      sender_phone: z
        .string()
        .optional()
        .transform((val) => (val ? normalizeBdPhone(val) : "")),
      trx_id: z
        .string()
        .optional()
        .transform((val) =>
          val ? normalizeDigits(val).trim().toUpperCase() : ""
        ),
      notes: z.string().trim().max(250).optional().default(""),
    }),
  })
  .superRefine((data, ctx) => {
    const seqList = data.preferred_ticket_seqs ?? data.paper_serials;
    if (seqList && seqList.length > 0) {
      if (seqList.length !== data.members.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["preferred_ticket_seqs"],
          message:
            "নির্দিষ্ট টিকিট নম্বর দিলে প্রতিটি সদস্যের জন্য আলাদা নম্বর (১–৫০০) দিন।",
        });
      } else {
        const unique = new Set(seqList);
        if (unique.size !== seqList.length) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["preferred_ticket_seqs"],
            message: "একই টিকিট নম্বর একাধিক সদস্যের জন্য ব্যবহার করা যাবে না।",
          });
        }
      }
    }

    const isDigital =
      data.payment.method === "BKASH_PRA" ||
      data.payment.method === "NAGAD" ||
      data.payment.method === "ROCKET" ||
      data.payment.method === "BANK" ||
      data.payment.method === "OTHER";

    if (isDigital && data.payment.amount > 0) {
      if (!data.payment.trx_id || data.payment.trx_id.length < 4) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["payment", "trx_id"],
          message: "ডিজিটাল পেমেন্টের জন্য সঠিক TrxID দিন।",
        });
      }
      if (
        data.payment.sender_phone &&
        !isValidBdPhone(data.payment.sender_phone)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["payment", "sender_phone"],
          message: "প্রেরকের ১১ সংখ্যার মোবাইল নম্বর দিন।",
        });
      }
    }
  });

export const verifyPaymentSchema = z
  .object({
    decision: z.enum(["VERIFIED", "REJECTED"]),
    reason: z.string().trim().max(250).optional().default(""),
  })
  .superRefine((data, ctx) => {
    if (data.decision === "REJECTED" && data.reason.length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reason"],
        message: "বাতিলের কারণ কমপক্ষে ৩ অক্ষরে লিখুন।",
      });
    }
  });

export const recordPaymentSchema = z
  .object({
    registration_id: z.string().trim().min(1),
    method: paymentMethodSchema,
    amount: z.number().int().min(1, "টাকার পরিমাণ কমপক্ষে ১ টাকা হতে হবে"),
    sender_phone: z
      .string()
      .optional()
      .transform((val) => (val ? normalizeBdPhone(val) : "")),
    trx_id: z
      .string()
      .optional()
      .transform((val) =>
        val ? normalizeDigits(val).trim().toUpperCase() : ""
      ),
    notes: z.string().trim().max(250).optional().default(""),
  })
  .superRefine((data, ctx) => {
    const isDigital =
      data.method === "BKASH_PRA" ||
      data.method === "NAGAD" ||
      data.method === "ROCKET" ||
      data.method === "BANK" ||
      data.method === "OTHER";
    if (isDigital && (!data.trx_id || data.trx_id.length < 4)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["trx_id"],
        message: "ডিজিটাল পেমেন্টের জন্য সঠিক TrxID দিন।",
      });
    }
  });

export const registrationStatusUpdateSchema = z
  .object({
    status: z.enum(["CONFIRMED", "REJECTED", "VOID"]),
    reason: z.string().trim().max(250).optional().default(""),
  })
  .superRefine((data, ctx) => {
    if (
      (data.status === "REJECTED" || data.status === "VOID") &&
      data.reason.length < 3
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reason"],
        message: "বাতিল বা ভয়েড করার কারণ উল্লেখ করুন।",
      });
    }
  });

export const voidReasonSchema = z.object({
  reason: z.string().trim().min(3, "কারণ কমপক্ষে ৩ অক্ষরে লিখুন").max(250),
});

export const cashHandoverCreateSchema = z.object({
  to_name_bn: z
    .string()
    .trim()
    .min(2, "কোষাধ্যক্ষ বা গ্রহণকারীর নাম লিখুন")
    .max(100),
  amount: z.number().int().min(1, "জমার পরিমাণ ১ টাকার বেশি হতে হবে"),
  notes: z.string().trim().max(250).optional().default(""),
});

export const cashHandoverDecisionSchema = z.object({
  decision: z.enum(["CONFIRMED", "REJECTED"]),
  notes: z.string().trim().max(250).optional().default(""),
});

export const donationCreateSchema = z.object({
  donor_name: z.string().trim().min(2, "দাতা বা স্পন্সরের নাম লিখুন").max(120),
  phone: z
    .string()
    .optional()
    .transform((val) => (val ? normalizeBdPhone(val) : "")),
  category: z.enum(["DONATION", "SPONSORSHIP"]),
  method: z.enum(["CASH", "BKASH_PRA", "NAGAD", "ROCKET", "BANK", "OTHER"]),
  amount: z.number().int().min(1, "টাকার পরিমাণ কমপক্ষে ১ টাকা হতে হবে"),
  reference: z.string().trim().max(100).optional().default(""),
  notes: z.string().trim().max(250).optional().default(""),
});

export const expenseCreateSchema = z.object({
  category: z.enum([
    "TRANSPORT",
    "FOOD",
    "PRINTING",
    "VENUE",
    "SOUND_STAGE",
    "RAFFLE",
    "MISC",
  ]),
  title_bn: z.string().trim().min(2, "খরচের বিবরণ লিখুন").max(160),
  amount: z.number().int().min(1, "খরচের পরিমাণ কমপক্ষে ১ টাকা হতে হবে"),
  paid_by: z.string().trim().min(2, "পরিশোধকারীর নাম লিখুন").max(100),
  voucher_no: z.string().trim().max(60).optional().default(""),
  notes: z.string().trim().max(250).optional().default(""),
});

export const ticketBookCreateSchema = z
  .object({
    book_code: z.string().trim().min(2, "বইয়ের কোড লিখুন (যেমন: PB-01)").max(30),
    start_serial: z.number().int().min(501).max(1000),
    end_serial: z.number().int().min(501).max(1000),
    assigned_to_name: z
      .string()
      .trim()
      .min(2, "দায়িত্বপ্রাপ্ত ব্যক্তির নাম লিখুন")
      .max(100),
    assigned_to_phone: z
      .string()
      .optional()
      .transform((val) => (val ? normalizeBdPhone(val) : "")),
    notes: z.string().trim().max(250).optional().default(""),
  })
  .superRefine((data, ctx) => {
    if (data.end_serial < data.start_serial) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["end_serial"],
        message: "শেষ সিরিয়াল অবশ্যই শুরুর সিরিয়ালের সমান বা বড় হতে হবে।",
      });
    }
  });

export const voidPaperSerialSchema = z.object({
  serial_number: z.number().int().min(501).max(1000),
  reason: z.string().trim().min(3, "ভয়েড করার কারণ লিখুন").max(250),
});
