import { NextRequest, NextResponse } from "next/server";
import { resolveAgeCategory } from "@/lib/fee";
import { MockStoreError } from "@/lib/mock/store";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  checkDuplicatePhone,
  getPublicEventSummary,
  submitFamilyRegistration,
} from "@/lib/services/picnic-service";
import { extractErrorMessage } from "@/lib/services/supabase-helpers";
import { registrationSubmitSchema } from "@/lib/validation";

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rate = checkRateLimit(`register:${ip}`, 20, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: "RATE_LIMITED",
          message_bn: `অনেকগুলো অনুরোধ পাঠানো হয়েছে। অনুগ্রহ করে ${rate.retryAfterSec} সেকেন্ড পর আবার চেষ্টা করুন।`,
        },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => null);
    if (!body) {
      return NextResponse.json(
        {
          error: "INVALID_JSON",
          message_bn: "অনুরোধের তথ্য সঠিক নয়।",
        },
        { status: 400 }
      );
    }

    const parsed = registrationSubmitSchema.safeParse(body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn: firstIssue?.message || "ফর্মের তথ্য সঠিকভাবে পূরণ করুন।",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const eventSummary = await getPublicEventSummary(parsed.data.event_slug);
    if (!eventSummary.event.registration_open) {
      return NextResponse.json(
        {
          error: "REGISTRATION_CLOSED",
          message_bn: "বর্তমানে অনলাইন নিবন্ধন বন্ধ রয়েছে।",
        },
        { status: 403 }
      );
    }

    // Server-side age & fee tier boundary guard (0-3, 4-8, 9+ approved)
    const validCodes = new Set(eventSummary.fee_structures.map((f) => f.code));
    for (const member of parsed.data.members) {
      if (!validCodes.has(member.age_category_code)) {
        return NextResponse.json(
          {
            error: "INVALID_AGE_CATEGORY",
            message_bn: `${member.name}-এর জন্য সঠিক বয়স ক্যাটাগরি নির্বাচন করুন।`,
          },
          { status: 400 }
        );
      }
      const ageRes = resolveAgeCategory(
        member.age,
        eventSummary.fee_structures,
        true
      );
      if (
        !ageRes.matchedTier ||
        ageRes.matchedTier.code !== member.age_category_code
      ) {
        return NextResponse.json(
          {
            error: "AGE_CATEGORY_MISMATCH",
            message_bn: `${member.name}-এর প্রদত্ত বয়স (${member.age} বছর) ও নির্বাচিত ফি ক্যাটাগরি সামঞ্জস্যপূর্ণ নয়।`,
          },
          { status: 400 }
        );
      }
    }

    // Duplicate registration warning check unless user explicitly confirmed
    if (!parsed.data.allow_duplicate_phone) {
      const primaryPhone = parsed.data.members[0].phone;
      const dup = await checkDuplicatePhone(primaryPhone, parsed.data.event_slug);
      if (dup.hasDuplicate) {
        return NextResponse.json(
          {
            error: "DUPLICATE_PHONE_WARNING",
            requires_confirmation: true,
            message_bn:
              "এই মোবাইল নম্বর দিয়ে ইতিপূর্বে একটি নিবন্ধন পাওয়া গেছে। আপনি কি নিশ্চিতভাবে আরেকটি নতুন নিবন্ধন জমা দিতে চান?",
          },
          { status: 409 }
        );
      }
    }

    const result = await submitFamilyRegistration(parsed.data);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof MockStoreError) {
      return NextResponse.json(
        { error: err.code, message_bn: err.message },
        { status: err.status }
      );
    }

    const pgMessage = extractErrorMessage(err);
    if (
      pgMessage.includes("DUPLICATE_TRX_ID") ||
      pgMessage.includes("idx_payments_unique_trx")
    ) {
      return NextResponse.json(
        {
          error: "DUPLICATE_TRX_ID",
          message_bn: "এই ট্রানজেকশন আইডি (TrxID) দিয়ে ইতিপূর্বে একটি পেমেন্ট জমা দেওয়া হয়েছে।",
        },
        { status: 409 }
      );
    }
    if (
      pgMessage.includes("INVENTORY_EXHAUSTED") ||
      pgMessage.includes("SERIAL_POOL_EXHAUSTED")
    ) {
      return NextResponse.json(
        {
          error: "INVENTORY_EXHAUSTED",
          message_bn: "দুঃখিত! নির্ধারিত ৫০০টি টিকিটের কোটা পূর্ণ হয়ে গেছে।",
        },
        { status: 409 }
      );
    }

    console.error("Registration error:", err);
    return NextResponse.json(
      {
        error: "REGISTRATION_FAILED",
        message_bn: "নিবন্ধন সম্পন্ন করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।",
      },
      { status: 500 }
    );
  }
}
