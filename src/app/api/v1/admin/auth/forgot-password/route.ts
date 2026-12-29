import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isValidBdPhone, normalizeBdPhone } from "@/lib/bengali";
import { checkRateLimit } from "@/lib/rate-limit";
import { recordSystemAuditEvent } from "@/lib/services/admin-service";

const forgotPasswordSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, "নিবন্ধিত মোবাইল নম্বর অথবা ইমেইল লিখুন")
    .max(120)
    .refine(
      (val) => {
        if (val.includes("@")) {
          return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
        }
        return isValidBdPhone(val);
      },
      { message: "সঠিক ১১ সংখ্যার মোবাইল নম্বর অথবা ইমেইল দিন।" }
    ),
  note: z.string().trim().max(200).optional().default(""),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`forgot-pw:${ip}`, 5, 300_000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "RATE_LIMITED",
        message_bn: `অনেকবার অনুরোধ করা হয়েছে। ${rate.retryAfterSec} সেকেন্ড পর আবার চেষ্টা করুন।`,
      },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = forgotPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message_bn:
          parsed.error.issues[0]?.message ||
          "সঠিক মোবাইল নম্বর অথবা ইমেইল দিন।",
      },
      { status: 400 }
    );
  }

  const rawId = parsed.data.identifier;
  const normalizedId = rawId.includes("@")
    ? rawId.toLowerCase()
    : normalizeBdPhone(rawId);

  await recordSystemAuditEvent(
    { type: "PUBLIC_AUTH", id: null, name: normalizedId },
    "PASSWORD_RESET_REQUESTED",
    "users",
    null,
    {
      module: "RBAC",
      identifier: normalizedId,
      note: parsed.data.note || "",
      ip,
    }
  );

  // Generic confirmation never reveals whether the identifier belongs to a registered account
  return NextResponse.json(
    {
      ok: true,
      message_bn:
        "আপনার পাসওয়ার্ড রিসেট অনুরোধটি অডিট লগে নথিভুক্ত হয়েছে। নিরাপত্তার স্বার্থে সুপার অ্যাডমিন আপনার অ্যাকাউন্ট যাচাই করে নতুন অস্থায়ী পাসওয়ার্ড প্রদান করবেন।",
    },
    { status: 200 }
  );
}
