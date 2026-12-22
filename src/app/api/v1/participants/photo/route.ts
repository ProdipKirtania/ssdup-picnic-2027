import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { isValidBdPhone, normalizeBdPhone } from "@/lib/bengali";
import {
  MockStoreError,
  submitMockParticipantPhoto,
  verifyMockParticipantForPhotoUpload,
} from "@/lib/mock/store";
import {
  PhotoUploadValidationError,
  saveParticipantPhotoFile,
} from "@/lib/participant-photo-storage";
import { checkRateLimit } from "@/lib/rate-limit";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { extractQrTokenFromInput } from "@/lib/ticket-url";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`participant-photo:${ip}`, 15, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "RATE_LIMITED",
        message_bn: `অনেকবার চেষ্টা করা হয়েছে। ${rate.retryAfterSec} সেকেন্ড পর আবার চেষ্টা করুন।`,
      },
      { status: 429 }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const mode = String(formData.get("mode") || "draft").trim();

    if (!(file instanceof File)) {
      return NextResponse.json(
        {
          error: "FILE_REQUIRED",
          message_bn: "অনুগ্রহ করে গ্যালারি থেকে ছবি নির্বাচন করুন অথবা সেলফি তুলুন।",
        },
        { status: 400 }
      );
    }

    if (mode === "draft") {
      const clientRequestId = String(
        formData.get("client_request_id") || ""
      ).trim();
      if (clientRequestId.length < 8) {
        return NextResponse.json(
          {
            error: "INVALID_REQUEST_ID",
            message_bn: "অনুরোধের তথ্য সঠিক নয়।",
          },
          { status: 400 }
        );
      }

      const saved = await saveParticipantPhotoFile(file);
      return NextResponse.json(
        {
          photo_url: saved.url,
          photo_status: "PENDING",
          storage: saved.storage,
        },
        { status: 201 }
      );
    }

    if (mode !== "existing") {
      return NextResponse.json(
        { error: "INVALID_MODE", message_bn: "অবৈধ আপলোড মোড।" },
        { status: 400 }
      );
    }

    const participantId = String(formData.get("participant_id") || "").trim();
    const phoneRaw = String(formData.get("phone") || "").trim();
    const trackingCode = String(formData.get("tracking_code") || "").trim();
    const qrTokenRaw = String(formData.get("qr_token") || "").trim();

    if (!participantId) {
      return NextResponse.json(
        {
          error: "PARTICIPANT_REQUIRED",
          message_bn: "অংশগ্রহণকারীর তথ্য পাওয়া যায়নি।",
        },
        { status: 400 }
      );
    }

    const normalizedPhone = normalizeBdPhone(phoneRaw);
    if (!isValidBdPhone(normalizedPhone)) {
      return NextResponse.json(
        {
          error: "INVALID_PHONE",
          message_bn: "যাচাইয়ের জন্য নিবন্ধিত ১১ ডিজিটের মোবাইল নম্বর লিখুন।",
        },
        { status: 400 }
      );
    }

    if (!trackingCode && !qrTokenRaw) {
      return NextResponse.json(
        {
          error: "VERIFICATION_REQUIRED",
          message_bn: "ট্র্যাকিং কোড অথবা ডিজিটাল টিকিট যাচাই তথ্য প্রয়োজন।",
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseServerClient();
    if (!supabase) {
      // Verify ownership BEFORE writing the uploaded file to disk
      verifyMockParticipantForPhotoUpload({
        participantId,
        phone: normalizedPhone,
        trackingCode,
        qrToken: qrTokenRaw,
      });

      const saved = await saveParticipantPhotoFile(file);
      const result = submitMockParticipantPhoto({
        participantId,
        phone: normalizedPhone,
        trackingCode,
        qrToken: qrTokenRaw,
        photoUrl: saved.url,
      });

      return NextResponse.json(result, { status: 200 });
    }

    // Supabase verification before saving file
    const { data: partRow, error: partErr } = await supabase
      .from("participants")
      .select("id, event_id, family_id, registration_id, name, phone, ticket_serial")
      .eq("id", participantId)
      .single();

    if (partErr || !partRow) {
      return NextResponse.json(
        { error: "NOT_FOUND", message_bn: "অংশগ্রহণকারী পাওয়া যায়নি।" },
        { status: 404 }
      );
    }

    const [{ data: famRow }, { data: regRow }] = await Promise.all([
      supabase
        .from("families")
        .select("tracking_code, primary_phone")
        .eq("id", partRow.family_id)
        .single(),
      supabase
        .from("registrations")
        .select("registration_status")
        .eq("id", partRow.registration_id)
        .single(),
    ]);

    if (
      !famRow ||
      !regRow ||
      regRow.registration_status === "VOID" ||
      regRow.registration_status === "REJECTED"
    ) {
      return NextResponse.json(
        {
          error: "REGISTRATION_INACTIVE",
          message_bn: "বাতিল বা ভয়েডকৃত নিবন্ধনে ছবি জমা দেওয়া যাবে না।",
        },
        { status: 403 }
      );
    }

    const phoneMatches =
      normalizeBdPhone(partRow.phone) === normalizedPhone ||
      normalizeBdPhone(famRow.primary_phone) === normalizedPhone;

    if (!phoneMatches) {
      return NextResponse.json(
        {
          error: "PHONE_MISMATCH",
          message_bn: "প্রদত্ত মোবাইল নম্বরটি এই অংশগ্রহণকারীর নিবন্ধিত নম্বরের সাথে মেলেনি।",
        },
        { status: 403 }
      );
    }

    let ownershipVerified =
      Boolean(trackingCode) &&
      famRow.tracking_code.toUpperCase() === trackingCode.toUpperCase();

    if (!ownershipVerified && qrTokenRaw) {
      const cleanToken = extractQrTokenFromInput(qrTokenRaw);
      if (cleanToken.length >= 16) {
        const tokenHash = crypto
          .createHash("sha256")
          .update(cleanToken)
          .digest("hex");
        const { data: qrRow } = await supabase
          .from("qr_tokens")
          .select("id")
          .eq("participant_id", partRow.id)
          .eq("token_hash", tokenHash)
          .eq("status", "ACTIVE")
          .maybeSingle();
        if (qrRow) ownershipVerified = true;
      }
    }

    if (!ownershipVerified) {
      return NextResponse.json(
        {
          error: "OWNERSHIP_VERIFICATION_FAILED",
          message_bn: "ট্র্যাকিং কোড বা টিকিট লিংক যাচাই করা যায়নি।",
        },
        { status: 403 }
      );
    }

    const saved = await saveParticipantPhotoFile(file);
    const now = new Date().toISOString();
    const { error: updateErr } = await supabase
      .from("participants")
      .update({
        photo_url: saved.url,
        photo_status: "PENDING",
        photo_rejection_reason: "",
        photo_submitted_at: now,
        photo_reviewed_at: null,
        photo_reviewed_by: null,
      })
      .eq("id", partRow.id);

    if (updateErr) throw updateErr;

    await supabase.from("audit_logs").insert({
      event_id: partRow.event_id,
      actor_type: "PARTICIPANT",
      actor_id: partRow.id,
      action: "PARTICIPANT_PHOTO_SUBMITTED",
      entity_type: "participants",
      entity_id: partRow.id,
      details: {
        tracking_code: famRow.tracking_code,
        ticket_serial: partRow.ticket_serial,
      },
    });

    return NextResponse.json(
      {
        participant_id: partRow.id,
        photo_status: "PENDING",
        message_bn:
          "আপনার ছবি সফলভাবে জমা হয়েছে! অ্যাডমিন অনুমোদনের পর ডিজিটাল টিকিটে প্রদর্শিত হবে।",
      },
      { status: 200 }
    );
  } catch (err) {
    if (err instanceof PhotoUploadValidationError || err instanceof MockStoreError) {
      return NextResponse.json(
        { error: err.code, message_bn: err.message },
        { status: err.status }
      );
    }
    console.error("Participant photo submit error:", err);
    return NextResponse.json(
      {
        error: "UPLOAD_FAILED",
        message_bn: "ছবি জমা দিতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।",
      },
      { status: 500 }
    );
  }
}
