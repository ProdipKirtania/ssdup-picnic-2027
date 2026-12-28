import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const ALLOWED_MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const BUCKET_NAME = "committee-photos";

export async function POST(req: NextRequest) {
  const { errorResponse } = await requireAdminApiAccess({
    anyPermission: ["COMMITTEE_MANAGE", "COMMUNICATION", "SYSTEM_SETTINGS"],
  });
  if (errorResponse) return errorResponse;

  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        {
          error: "FILE_REQUIRED",
          message_bn: "অনুগ্রহ করে একটি প্রোফাইল ছবি ফাইল নির্বাচন করুন।",
        },
        { status: 400 }
      );
    }

    const ext = ALLOWED_MIME_EXT[file.type.toLowerCase()];
    if (!ext) {
      return NextResponse.json(
        {
          error: "INVALID_FILE_TYPE",
          message_bn: "শুধুমাত্র JPG, PNG বা WebP ছবি আপলোড করা যাবে।",
        },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_SIZE_BYTES) {
      return NextResponse.json(
        {
          error: "FILE_TOO_LARGE",
          message_bn: "ছবির সাইজ সর্বোচ্চ ৫ মেগাবাইটের মধ্যে হতে হবে।",
        },
        { status: 400 }
      );
    }

    const filename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const supabase = getSupabaseServerClient();
    if (supabase) {
      // Ensure public bucket exists (ignore error if already exists)
      await supabase.storage
        .createBucket(BUCKET_NAME, { public: true })
        .catch(() => null);

      const storagePath = `members/${filename}`;
      const { error: uploadErr } = await supabase.storage
        .from(BUCKET_NAME)
        .upload(storagePath, buffer, {
          contentType: file.type,
          upsert: false,
        });

      if (uploadErr) {
        throw uploadErr;
      }

      const { data: publicUrlData } = supabase.storage
        .from(BUCKET_NAME)
        .getPublicUrl(storagePath);

      return NextResponse.json(
        { url: publicUrlData.publicUrl, storage: "supabase" },
        { status: 201 }
      );
    }

    // Local Mock Mode fallback: save inside public/uploads/committee
    const uploadDir = path.join(process.cwd(), "public", "uploads", "committee");
    await fs.mkdir(uploadDir, { recursive: true });
    await fs.writeFile(path.join(uploadDir, filename), buffer);

    return NextResponse.json(
      { url: `/api/v1/committee/photos/${filename}`, storage: "local" },
      { status: 201 }
    );
  } catch (err) {
    console.error("Committee photo upload error:", err);
    return NextResponse.json(
      {
        error: "UPLOAD_FAILED",
        message_bn: "প্রোফাইল ছবি আপলোড করতে সমস্যা হয়েছে।",
      },
      { status: 500 }
    );
  }
}
