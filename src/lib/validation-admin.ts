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

export const adminLoginSchema = z
  .object({
    identifier: z.string().trim().optional(),
    email: z.string().trim().optional(),
    password: z.string().min(4, "পাসওয়ার্ড দিন"),
  })
  .superRefine((data, ctx) => {
    const raw = (data.identifier || data.email || "").trim();
    if (!raw) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["identifier"],
        message: "সঠিক ইমেইল অথবা মোবাইল নম্বর লিখুন",
      });
      return;
    }
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw);
    const normalizedPhone = normalizeBdPhone(raw);
    const isPhone = isValidBdPhone(normalizedPhone);
    if (!isEmail && !isPhone) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["identifier"],
        message: "সঠিক ইমেইল অথবা ১১ ডিজিটের মোবাইল নম্বর (01XXXXXXXXX) লিখুন",
      });
    }
  })
  .transform((data) => ({
    identifier: (data.identifier || data.email || "").trim(),
    password: data.password,
  }));

export const assistedRegistrationSchema = z
  .object({
    client_request_id: z.string().trim().max(120).optional(),
    channel: z.enum([
      "COMMITTEE_BOOTH",
      "PAPERBOOK",
      "ONLINE",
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
      payment_date: z.string().trim().max(20).optional().default(""),
      payment_reference: z.string().trim().max(120).optional().default(""),
      screenshot_url: z
        .string()
        .trim()
        .max(500)
        .nullable()
        .optional()
        .refine(
          (val) =>
            !val ||
            val.startsWith("/api/v1/payments/screenshots/") ||
            val.startsWith("https://"),
          { message: "অবৈধ স্ক্রিনশট URL।" }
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
      data.payment.method === "BKASH" ||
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

export const paymentVerificationChecklistSchema = z.object({
  trx_matched: z.boolean(),
  sender_checked: z.boolean(),
  receiver_verified: z.boolean(),
  amount_matched: z.boolean(),
  not_previously_used: z.boolean(),
  successfully_received: z.boolean(),
});

export const verifyPaymentSchema = z
  .object({
    decision: z.enum(["VERIFIED", "REJECTED"]),
    reason: z.string().trim().max(250).optional().default(""),
    checklist: paymentVerificationChecklistSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.decision === "REJECTED" && data.reason.length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reason"],
        message: "বাতিলের কারণ কমপক্ষে ৩ অক্ষরে লিখুন।",
      });
    }
    if (data.decision === "VERIFIED" && data.checklist) {
      const allChecked = Object.values(data.checklist).every(Boolean);
      if (!allChecked) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["checklist"],
          message: "অনুমোদনের পূর্বে ৬টি যাচাই চেকবক্সই নিশ্চিত করুন।",
        });
      }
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
    payment_date: z.string().trim().max(20).optional().default(""),
    payment_reference: z.string().trim().max(120).optional().default(""),
    screenshot_url: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .optional()
      .refine(
        (val) =>
          !val ||
          val.startsWith("/api/v1/payments/screenshots/") ||
          val.startsWith("https://"),
        { message: "অবৈধ স্ক্রিনশট URL।" }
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

export const ticketReactivateSchema = z.object({
  reason: z.string().trim().min(3, "পুনরায় সক্রিয় করার কারণ কমপক্ষে ৩ অক্ষরে লিখুন").max(250),
  idempotency_key: z.string().trim().max(120).optional(),
});

export const ticketCancelSchema = z.object({
  reason: z.string().trim().min(3, "টিকিট বাতিলের কারণ কমপক্ষে ৩ অক্ষরে লিখুন").max(250),
});

export const cashHandoverCreateSchema = z.object({
  to_name_bn: z
    .string()
    .trim()
    .min(2, "কোষাধ্যক্ষ বা গ্রহণকারীর নাম লিখুন")
    .max(100),
  amount: z.number().int().min(1, "জমার পরিমাণ ১ টাকার বেশি হতে হবে"),
  variance_reason: z.string().trim().max(250).optional().default(""),
  period_start: z.string().trim().max(20).optional().default(""),
  period_end: z.string().trim().max(20).optional().default(""),
  supporting_doc_url: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .refine(
      (val) =>
        !val ||
        val.startsWith("/api/v1/payments/screenshots/") ||
        val.startsWith("https://"),
      { message: "অবৈধ ডকুমেন্ট URL।" }
    ),
  notes: z.string().trim().max(250).optional().default(""),
});

export const cashHandoverDecisionSchema = z.object({
  decision: z.enum(["CONFIRMED", "REJECTED"]),
  notes: z.string().trim().max(250).optional().default(""),
});

export const cashAdjustmentCreateSchema = z.object({
  collector_user_id: z.string().trim().min(1, "সংগ্রহকারী নির্বাচন করুন"),
  collector_name_bn: z.string().trim().max(100).optional().default(""),
  amount: z
    .number()
    .int()
    .refine((v) => v !== 0, "সমন্বয়ের পরিমাণ শূন্য হতে পারবে না"),
  notes: z.string().trim().min(3, "সমন্বয়ের কারণ কমপক্ষে ৩ অক্ষরে লিখুন").max(250),
});

export const donationCreateSchema = z.object({
  donor_name: z.string().trim().min(2, "দাতা বা প্রতিষ্ঠানের নাম লিখুন").max(120),
  phone: z
    .string()
    .optional()
    .transform((val) => (val ? normalizeBdPhone(val) : "")),
  address: z.string().trim().max(200).optional().default(""),
  donation_date: z.string().trim().max(20).optional().default(""),
  category: z.enum(["DONATION", "SPONSORSHIP"]).default("DONATION"),
  method: z.enum(["CASH", "BKASH_PRA", "NAGAD", "ROCKET", "BANK", "OTHER"]),
  amount: z.number().int().min(1, "টাকার পরিমাণ কমপক্ষে ১ টাকা হতে হবে"),
  reference: z.string().trim().max(100).optional().default(""),
  supporting_doc_url: z.string().trim().max(500).nullable().optional().default(null),
  notes: z.string().trim().max(250).optional().default(""),
});

export const donationVerifySchema = z
  .object({
    decision: z.enum(["VERIFIED", "REJECTED"]),
    reason: z.string().trim().max(250).optional().default(""),
  })
  .superRefine((d, ctx) => {
    if (d.decision === "REJECTED" && d.reason.length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reason"],
        message: "বাতিলের কারণ কমপক্ষে ৩ অক্ষরে লিখুন",
      });
    }
  });

export const sponsorshipCreateSchema = z.object({
  sponsor_name: z.string().trim().min(2, "স্পন্সর বা প্রতিষ্ঠানের নাম লিখুন").max(140),
  contact_person: z.string().trim().max(100).optional().default(""),
  mobile: z
    .string()
    .optional()
    .transform((val) => (val ? normalizeBdPhone(val) : "")),
  sponsorship_category: z.string().trim().min(2).max(60).default("OTHER"),
  committed_amount: z.number().int().min(1, "প্রতিশ্রুত পরিমাণ কমপক্ষে ১ টাকা হতে হবে"),
  sponsorship_date: z.string().trim().max(20).optional().default(""),
  agreement_doc_url: z.string().trim().max(500).nullable().optional().default(null),
  remarks: z.string().trim().max(250).optional().default(""),
});

export const sponsorshipPaymentCreateSchema = z.object({
  amount: z.number().int().min(1, "প্রাপ্ত পরিমাণ কমপক্ষে ১ টাকা হতে হবে"),
  method: z.enum(["CASH", "BKASH_PRA", "NAGAD", "ROCKET", "BANK", "OTHER"]),
  trx_reference: z.string().trim().max(100).optional().default(""),
  payment_date: z.string().trim().max(20).optional().default(""),
  supporting_doc_url: z.string().trim().max(500).nullable().optional().default(null),
  notes: z.string().trim().max(250).optional().default(""),
});

export const expenseCategoryUpsertSchema = z.object({
  id: z.string().trim().optional(),
  code: z
    .string()
    .trim()
    .min(2, "ক্যাটাগরি কোড লিখুন")
    .max(40)
    .transform((s) => s.toUpperCase().replace(/[^A-Z0-9_]/g, "_")),
  parent_id: z.string().trim().nullable().optional().default(null),
  name_bn: z.string().trim().min(2, "ক্যাটাগরির বাংলা নাম লিখুন").max(100),
  is_active: z.boolean().optional().default(true),
  sort_order: z.number().int().min(1).max(999).optional().default(10),
});

export const expenseCreateSchema = z.object({
  category: z.string().trim().min(2, "খরচের ক্যাটাগরি নির্বাচন করুন").max(50),
  category_id: z.string().trim().nullable().optional().default(null),
  subcategory_name: z.string().trim().max(100).optional().default(""),
  title_bn: z.string().trim().min(2, "খরচের বিবরণ লিখুন").max(160),
  amount: z.number().int().min(1, "খরচের পরিমাণ কমপক্ষে ১ টাকা হতে হবে"),
  expense_date: z.string().trim().max(20).optional().default(""),
  payment_method: z
    .enum(["CASH", "BKASH_PRA", "NAGAD", "ROCKET", "BANK", "OTHER"])
    .optional()
    .default("CASH"),
  paid_by: z.string().trim().min(2, "পরিশোধকারীর নাম লিখুন").max(100),
  paid_to_vendor: z.string().trim().max(120).optional().default(""),
  voucher_no: z.string().trim().max(60).optional().default(""),
  reference_no: z.string().trim().max(80).optional().default(""),
  bill_attachment_url: z.string().trim().max(500).nullable().optional().default(null),
  notes: z.string().trim().max(250).optional().default(""),
});

export const expenseDecisionSchema = z
  .object({
    decision: z.enum(["APPROVED", "REJECTED", "PAID"]),
    reason: z.string().trim().max(250).optional().default(""),
  })
  .superRefine((d, ctx) => {
    if (d.decision === "REJECTED" && d.reason.length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reason"],
        message: "খরচ বাতিলের কারণ কমপক্ষে ৩ অক্ষরে লিখুন",
      });
    }
  });

export const otherIncomeCreateSchema = z.object({
  title_bn: z.string().trim().min(2, "আয়ের উৎস/বিবরণ লিখুন").max(140),
  source_reference: z.string().trim().max(100).optional().default(""),
  amount: z.number().int().min(1, "আয়ের পরিমাণ কমপক্ষে ১ টাকা হতে হবে"),
  method: z.enum(["CASH", "BKASH_PRA", "NAGAD", "ROCKET", "BANK", "OTHER"]),
  trx_reference: z.string().trim().max(100).optional().default(""),
  received_date: z.string().trim().max(20).optional().default(""),
  notes: z.string().trim().max(250).optional().default(""),
});

export const financialSettingsUpdateSchema = z.object({
  enabled_methods: z.array(z.string().trim().min(1)).optional(),
  bkash_accounts: z
    .array(z.object({ label: z.string().trim(), number: z.string().trim() }))
    .optional(),
  nagad_accounts: z
    .array(z.object({ label: z.string().trim(), number: z.string().trim() }))
    .optional(),
  bank_accounts: z
    .array(
      z.object({
        bank_name: z.string().trim(),
        account_name: z.string().trim(),
        account_no: z.string().trim(),
        branch: z.string().trim(),
      })
    )
    .optional(),
  receipt_prefix: z.string().trim().min(2).max(12).optional(),
  voucher_prefix: z.string().trim().min(2).max(12).optional(),
  allow_self_expense_approval: z.boolean().optional(),
  allow_self_handover_confirm: z.boolean().optional(),
  reporting_start_date: z.string().trim().max(20).optional(),
  reporting_end_date: z.string().trim().max(20).optional(),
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

export const rbacRoleCodeSchema = z.enum([
  "SUPER_ADMIN",
  "COMMITTEE",
  "VOLUNTEER",
  "HISHAB",
  "TICKET_ASSISTANT",
]);

export const rbacPermissionModeSchema = z.enum(["ROLE_DEFAULT", "CUSTOM"]);

export const rolePermissionsUpdateSchema = z.object({
  role_code: z.enum(["COMMITTEE", "VOLUNTEER", "HISHAB", "TICKET_ASSISTANT"]),
  permissions: z.array(z.string().trim().min(1)).max(50),
});

export const rbacCreateUserSchema = z
  .object({
    full_name_bn: z.string().trim().min(2, "পূর্ণ নাম লিখুন").max(100),
    email: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? v.toLowerCase() : "")),
    phone: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? normalizeBdPhone(v) : "")),
    password: z
      .string()
      .min(6, "পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে")
      .max(100),
    role_code: rbacRoleCodeSchema,
    permission_mode: rbacPermissionModeSchema.optional().default("ROLE_DEFAULT"),
    permissions: z.array(z.string().trim().min(1)).optional().default([]),
    is_active: z.boolean().optional().default(true),
  })
  .superRefine((data, ctx) => {
    if (!data.email && !data.phone) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["phone"],
        message: "মোবাইল নম্বর অথবা ইমেইল — অন্তত একটি অবশ্যই দিন",
      });
    }
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["email"],
        message: "সঠিক ইমেইল ঠিকানা লিখুন",
      });
    }
    if (data.phone && !isValidBdPhone(data.phone)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["phone"],
        message: "সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (01XXXXXXXXX)",
      });
    }
  });

export const rbacUpdateUserSchema = z
  .object({
    full_name_bn: z.string().trim().min(2, "পূর্ণ নাম লিখুন").max(100).optional(),
    email: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v === undefined ? undefined : v ? v.toLowerCase() : "")),
    phone: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v === undefined ? undefined : v ? normalizeBdPhone(v) : "")),
    role_code: rbacRoleCodeSchema.optional(),
    permission_mode: rbacPermissionModeSchema.optional(),
    permissions: z.array(z.string().trim().min(1)).optional(),
    is_active: z.boolean().optional(),
    new_password: z
      .string()
      .min(6, "নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে")
      .max(100)
      .optional()
      .or(z.literal("")),
  })
  .superRefine((data, ctx) => {
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["email"],
        message: "সঠিক ইমেইল ঠিকানা লিখুন",
      });
    }
    if (data.phone && !isValidBdPhone(data.phone)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["phone"],
        message: "সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (01XXXXXXXXX)",
      });
    }
  });

export const changeOwnPasswordSchema = z.object({
  current_password: z.string().min(4, "বর্তমান পাসওয়ার্ড দিন"),
  new_password: z
    .string()
    .min(6, "নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে")
    .max(100),
});

export const paymentMethodMasterCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "পেমেন্ট কোড দিন (যেমন: BKASH, NAGAD)")
    .max(30)
    .transform((v) => v.toUpperCase().replace(/[^A-Z0-9_]/g, "_")),
  name_bn: z.string().trim().min(2, "পেমেন্ট মাধ্যমের নাম দিন").max(60),
  payment_type: z.enum(["CASH", "MFS", "BANK", "OTHER"]),
  provider_name: z.string().trim().min(2, "প্রদানকারীর নাম দিন").max(60),
  receiving_account_number: z.string().trim().max(60).optional().default(""),
  account_holder_name: z.string().trim().max(100).optional().default(""),
  account_type: z.string().trim().max(40).optional().default(""),
  instructions_bn: z.string().trim().max(500).optional().default(""),
  is_active: z.boolean().optional().default(true),
  display_order: z.number().int().min(1).max(100).optional().default(10),
});

export const paymentMethodMasterUpdateSchema = z.object({
  id: z.string().trim().min(1),
  name_bn: z.string().trim().min(2).max(60).optional(),
  payment_type: z.enum(["CASH", "MFS", "BANK", "OTHER"]).optional(),
  provider_name: z.string().trim().min(2).max(60).optional(),
  receiving_account_number: z.string().trim().max(60).optional(),
  account_holder_name: z.string().trim().max(100).optional(),
  account_type: z.string().trim().max(40).optional(),
  instructions_bn: z.string().trim().max(500).optional(),
  is_active: z.boolean().optional(),
  display_order: z.number().int().min(1).max(100).optional(),
});
